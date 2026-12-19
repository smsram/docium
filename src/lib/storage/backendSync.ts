/**
 * DOCIUM Client-Side Authoritative Backend Lifecycle & Granular Diff Sync
 *
 * Implements the explicit initialization flow:
 * 1. Connect browser to `/api/workspace/state`.
 * 2. Detect unmigrated legacy IndexedDB data -> perform safe one-time backup +
 *    timestamped merge into canonical SQLite + DPAPI secrets store.
 * 3. Hydrate client Zustand store strictly from the authoritative backend.
 * 4. Enable editing (`backendStatus = 'ready'`).
 * 5. Persist subsequent mutations incrementally per-item / per-conversation /
 *    per-settings diff (never dumping the full Zustand JSON blob), while keeping
 *    multiple tabs & MCP agents in sync via BroadcastChannel + revision checks.
 */

import { idbGet, idbSet } from './indexedDbStorage';
import {
  getDeletedWorkspaceItems,
  recordItemTypeHint,
  recordThemePreference,
  setBackendAuthoritativeActive,
} from './safeStorage';
import { normalizeWorkspaceItems } from '@/lib/itemNormalization';
import { INITIAL_PROVIDER_CONFIGS } from '@/lib/ai/providers';
import { useWorkspaceStore } from '@/lib/store';
import type {
  AiChatMessage,
  AnyWorkspaceItem,
  DocumentItem,
  PdfItem,
  PresentationItem,
  ProviderConfig,
  ProviderId,
  SpreadsheetItem,
  WorkspaceConversation,
} from '@/lib/types';

interface ServerStatePayload {
  revision: number;
  browserMigratedAt: string | null;
  items: {
    documents: DocumentItem[];
    sheets: SpreadsheetItem[];
    slides: PresentationItem[];
    pdfs: PdfItem[];
  };
  deletedIds: Record<string, string>;
  conversations: {
    documentConversations: Record<string, WorkspaceConversation[]>;
    itemConversations: Record<string, AiChatMessage[]>;
    generalConversations: WorkspaceConversation[];
  };
  collections: {
    projects: unknown[];
    sources: unknown[];
    notifications: unknown[];
    documentSources: Record<string, unknown[]>;
    itemSources: Record<string, unknown[]>;
  };
  settings: Record<string, unknown>;
}

const IDB_STORE_KEY = 'docium-workspace-storage-v1';
const TAB_ID =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

let initPromise: Promise<void> | null = null;
let observerStarted = false;
let applyingServerState = false;
let broadcastChannel: BroadcastChannel | null = null;

// Granular diff baselines
let prevItemsById = new Map<string, AnyWorkspaceItem>();
let prevGeneralConvsRef: unknown = null;
let prevDocConvsById = new Map<string, unknown>();
let prevItemConvsById = new Map<string, unknown>();
let prevCollectionsJson: Record<string, string> = {};
let prevSettingsJson = '';

const pendingItemTimers = new Map<string, ReturnType<typeof setTimeout>>();
const pendingItemsToFlush = new Map<string, AnyWorkspaceItem>();

let pendingSettingsTimer: ReturnType<typeof setTimeout> | null = null;
let pendingSettingsPayload: Record<string, unknown> | null = null;
let pendingExplicitClearProviders = new Set<string>();

let pendingCollectionsTimer: ReturnType<typeof setTimeout> | null = null;
let pendingCollectionsPayload: Record<string, unknown> | null = null;

const pendingConvTimers = new Map<string, ReturnType<typeof setTimeout>>();
const pendingConvsToFlush = new Map<
  string,
  { scope: 'doc' | 'item' | 'general'; scopeId: string; conversations: WorkspaceConversation[] }
>();

let writeChain: Promise<unknown> = Promise.resolve();
let activeSettingsSyncCount = 0;
export type SettingsSyncStatus = 'idle' | 'saving' | 'saved' | 'error';
let currentSettingsSyncStatus: SettingsSyncStatus = 'idle';
const syncStatusListeners = new Set<() => void>();

function setSettingsSyncStatus(status: SettingsSyncStatus) {
  if (currentSettingsSyncStatus === status) return;
  currentSettingsSyncStatus = status;
  syncStatusListeners.forEach((cb) => cb());
}

export function getSettingsSyncStatus(): SettingsSyncStatus {
  return currentSettingsSyncStatus;
}

export function subscribeSettingsSyncStatus(listener: () => void): () => void {
  syncStatusListeners.add(listener);
  return () => {
    syncStatusListeners.delete(listener);
  };
}

export function markProviderSecretCleared(providerId: string) {
  pendingExplicitClearProviders.add(providerId);
}

function hasPendingLocalWrites(): boolean {
  return (
    pendingItemsToFlush.size > 0 ||
    pendingSettingsPayload !== null ||
    pendingCollectionsPayload !== null ||
    pendingConvsToFlush.size > 0 ||
    activeSettingsSyncCount > 0
  );
}

function broadcastRevision(revision: number) {
  try {
    if (broadcastChannel) {
      broadcastChannel.postMessage({ type: 'revision', revision, sender: TAB_ID });
    }
  } catch {
    // Non-fatal
  }
}

async function scrubSecretsFromLegacyBrowserCache(
  idbState: Record<string, unknown> | null,
  redactedProviders?: unknown
) {
  try {
    window.localStorage.removeItem('docium-workspace-storage-v1');
    const bootRaw = window.localStorage.getItem(`${IDB_STORE_KEY}-bootstrap`);
    if (bootRaw) {
      const parsed = JSON.parse(bootRaw) as { state?: Record<string, unknown>; version?: number };
      if (parsed?.state) {
        delete parsed.state.apiKeys;
        delete parsed.state.providers;
        window.localStorage.setItem(`${IDB_STORE_KEY}-bootstrap`, JSON.stringify(parsed));
      }
    }
    if (idbState && typeof idbState === 'object') {
      const cleaned = {
        ...idbState,
        apiKeys: { openai: '', anthropic: '', gemini: '', groq: '', ollamaUrl: 'http://localhost:11434' },
        cloudflareConfig: { accountId: '', apiToken: '', selectedModel: '' },
        providers: redactedProviders || INITIAL_PROVIDER_CONFIGS,
      };
      await idbSet('workspaceData', IDB_STORE_KEY, { state: cleaned, version: 0 });
    }
  } catch {
    // Non-fatal cleanup
  }
}

function captureBaselineFromStore() {
  const s = useWorkspaceStore.getState();
  prevItemsById = new Map();
  for (const it of [...s.documents, ...s.sheets, ...s.slides, ...s.pdfs]) {
    prevItemsById.set(it.id, it);
  }
  prevGeneralConvsRef = s.generalConversations;
  prevDocConvsById = new Map(Object.entries(s.documentConversations || {}));
  prevItemConvsById = new Map(Object.entries(s.itemConversations || {}));
  prevCollectionsJson = {
    projects: JSON.stringify(s.projects || []),
    sources: JSON.stringify(s.sources || []),
    notifications: JSON.stringify(s.notifications || []),
    documentSources: JSON.stringify(s.documentSources || {}),
    itemSources: JSON.stringify(s.itemSources || {}),
  };
  prevSettingsJson = buildSettingsSignature(s as unknown as Record<string, unknown>);
}

const SETTING_KEYS = [
  'theme',
  'userProfile',
  'sidebarCollapsed',
  'outlinePanelOpen',
  'zoomLevel',
  'apiKeys',
  'providers',
  'defaultProvider',
  'tokensUsedTotal',
  'appearanceSettings',
  'generalSettings',
  'integrations',
  'composerDraft',
  'lastSelectedChatId',
  'aiPanelState',
  'embeddingConfig',
  'specializedModels',
  'cloudflareConfig',
  'ollamaInstalledModels',
] as const;

function buildSettingsSignature(state: Record<string, unknown>): string {
  const subset: Record<string, unknown> = {};
  for (const k of SETTING_KEYS) {
    subset[k] = state[k];
  }
  return JSON.stringify(subset);
}

function applyServerStateToStore(serverState: ServerStatePayload) {
  applyingServerState = true;
  try {
    const docs = normalizeWorkspaceItems(serverState.items.documents || [], 'doc');
    const sheets = normalizeWorkspaceItems(serverState.items.sheets || [], 'sheet');
    const slides = normalizeWorkspaceItems(serverState.items.slides || [], 'slide');
    const pdfs = normalizeWorkspaceItems(serverState.items.pdfs || [], 'pdf');

    for (const d of docs) recordItemTypeHint(d.id, 'doc');
    for (const sh of sheets) recordItemTypeHint(sh.id, 'sheet');
    for (const sl of slides) recordItemTypeHint(sl.id, 'slide');
    for (const p of pdfs) recordItemTypeHint(p.id, 'pdf');

    const settings = serverState.settings || {};
    const cur = useWorkspaceStore.getState();

    // Merge server provider records cleanly over catalog defaults so new providers remain visible
    let mergedProviders: Record<ProviderId, ProviderConfig> = { ...cur.providers };
    const srvProv = settings.providers;
    if (srvProv && typeof srvProv === 'object' && !Array.isArray(srvProv)) {
      for (const [pid, cfg] of Object.entries(srvProv as Record<string, ProviderConfig>)) {
        const key = pid as ProviderId;
        mergedProviders[key] = {
          ...(mergedProviders[key] || {}),
          ...cfg,
        };
      }
    }

    const themeChoice = (settings.theme as 'light' | 'dark' | 'system' | undefined) || cur.theme;
    recordThemePreference(themeChoice);

    const patch: Record<string, unknown> = {
      documents: docs,
      sheets,
      slides,
      pdfs,
      projects: serverState.collections.projects ?? cur.projects,
      sources: serverState.collections.sources ?? cur.sources,
      notifications: serverState.collections.notifications ?? cur.notifications,
      documentSources: serverState.collections.documentSources ?? cur.documentSources,
      itemSources: serverState.collections.itemSources ?? cur.itemSources,
      documentConversations: serverState.conversations.documentConversations ?? cur.documentConversations,
      itemConversations: serverState.conversations.itemConversations ?? cur.itemConversations,
      generalConversations:
        serverState.conversations.generalConversations &&
        serverState.conversations.generalConversations.length > 0
          ? serverState.conversations.generalConversations
          : cur.generalConversations,
      providers: mergedProviders,
      backendRevision: serverState.revision,
      backendStatus: 'ready',
      backendError: null,
      _hasHydrated: true,
    };

    for (const k of SETTING_KEYS) {
      if (k === 'providers') continue;
      if (k in settings && settings[k] !== undefined) {
        if (k === 'generalSettings' && settings.generalSettings && typeof settings.generalSettings === 'object') {
          patch[k] = {
            ...cur.generalSettings,
            ...(settings.generalSettings as Record<string, unknown>),
          };
        } else {
          patch[k] = settings[k];
        }
      }
    }

    useWorkspaceStore.setState(patch);
    captureBaselineFromStore();
  } finally {
    applyingServerState = false;
  }
}

async function readBrowserIdbState(): Promise<Record<string, unknown> | null> {
  try {
    const idbData = await idbGet<unknown>('workspaceData', IDB_STORE_KEY);
    if (idbData && typeof idbData === 'object' && 'state' in idbData) {
      return (idbData as { state: Record<string, unknown> }).state;
    }
    if (typeof idbData === 'string' && idbData.trim()) {
      const parsed = JSON.parse(idbData) as { state?: Record<string, unknown> };
      return parsed?.state || null;
    }
    const lsRaw = window.localStorage.getItem(IDB_STORE_KEY);
    if (lsRaw) {
      const parsed = JSON.parse(lsRaw) as { state?: Record<string, unknown> };
      return parsed?.state || null;
    }
  } catch {
    // Non-fatal
  }
  return null;
}

function browserHasDataToMigrate(bs: Record<string, unknown> | null): boolean {
  if (!bs) return false;
  const itemKeys = ['documents', 'sheets', 'slides', 'pdfs'] as const;
  for (const k of itemKeys) {
    if (Array.isArray(bs[k]) && (bs[k] as unknown[]).length > 0) return true;
  }
  if (Array.isArray(bs.generalConversations) && bs.generalConversations.length > 0) return true;
  if (bs.documentConversations && Object.keys(bs.documentConversations as object).length > 0) return true;
  const prov = bs.providers as Record<string, ProviderConfig> | undefined;
  if (prov && Object.values(prov).some((p) => Boolean(p?.apiKey?.trim()))) return true;
  return false;
}

async function postWorkspaceOp(
  payload: Record<string, unknown>,
  keepalive = false
): Promise<number | null> {
  const exec = async (): Promise<number | null> => {
    const isSettings = payload.action === 'save_settings';
    if (isSettings) {
      activeSettingsSyncCount++;
      setSettingsSyncStatus('saving');
    }
    try {
      const res = await fetch('/api/workspace/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive,
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        if (isSettings) setSettingsSyncStatus('error');
        return null;
      }
      const json = (await res.json()) as { ok?: boolean; revision?: number };
      if (typeof json.revision === 'number') {
        const curRev = useWorkspaceStore.getState().backendRevision;
        if (json.revision > curRev) {
          useWorkspaceStore.setState({ backendRevision: json.revision });
        }
        broadcastRevision(json.revision);
        if (isSettings) setSettingsSyncStatus('saved');
        return json.revision;
      }
      if (isSettings) setSettingsSyncStatus('saved');
    } catch {
      if (isSettings) setSettingsSyncStatus('error');
    } finally {
      if (isSettings) {
        activeSettingsSyncCount = Math.max(0, activeSettingsSyncCount - 1);
      }
    }
    return null;
  };

  // For keepalive during unload/pagehide, dispatch immediately without awaiting prior queue
  if (keepalive) {
    return exec();
  }

  const next = writeChain.then(exec, exec);
  writeChain = next.catch(() => null);
  return next;
}

export async function flushWorkspaceSyncNow(keepalive = false): Promise<void> {
  if (typeof window === 'undefined') return;
  const ops: Promise<unknown>[] = [];

  for (const [id, timer] of pendingItemTimers.entries()) {
    clearTimeout(timer);
    pendingItemTimers.delete(id);
  }
  for (const [id, item] of pendingItemsToFlush.entries()) {
    pendingItemsToFlush.delete(id);
    ops.push(postWorkspaceOp({ action: 'upsert_item', item }, keepalive));
  }

  if (pendingConvTimers.size > 0) {
    for (const [k, t] of pendingConvTimers.entries()) {
      clearTimeout(t);
      pendingConvTimers.delete(k);
    }
  }
  for (const [k, entry] of pendingConvsToFlush.entries()) {
    pendingConvsToFlush.delete(k);
    ops.push(
      postWorkspaceOp(
        {
          action: 'save_conversations',
          scope: entry.scope,
          scopeId: entry.scopeId,
          conversations: entry.conversations,
        },
        keepalive
      )
    );
  }

  if (pendingCollectionsTimer) {
    clearTimeout(pendingCollectionsTimer);
    pendingCollectionsTimer = null;
  }
  if (pendingCollectionsPayload) {
    const colPayload = pendingCollectionsPayload;
    pendingCollectionsPayload = null;
    ops.push(postWorkspaceOp({ action: 'save_collections', collections: colPayload }, keepalive));
  }

  if (pendingSettingsTimer) {
    clearTimeout(pendingSettingsTimer);
    pendingSettingsTimer = null;
  }
  if (pendingSettingsPayload) {
    const settingsPayload = pendingSettingsPayload;
    pendingSettingsPayload = null;
    const clearProviders = Array.from(pendingExplicitClearProviders);
    pendingExplicitClearProviders.clear();
    ops.push(
      postWorkspaceOp(
        {
          action: 'save_settings',
          settings: settingsPayload,
          ...(clearProviders.length > 0 ? { secrets: { clearProviders } } : {}),
        },
        keepalive
      )
    );
  }

  if (!keepalive) {
    await Promise.allSettled(ops);
    await writeChain;
  }
}

function flushAllPendingItems(keepalive = false) {
  void flushWorkspaceSyncNow(keepalive);
}

function startGranularObserver() {
  if (observerStarted || typeof window === 'undefined') return;
  observerStarted = true;

  if (typeof BroadcastChannel !== 'undefined') {
    broadcastChannel = new BroadcastChannel('docium-workspace-sync');
    broadcastChannel.onmessage = (ev: MessageEvent<{ type?: string; revision?: number; sender?: string }>) => {
      if (ev.data?.sender === TAB_ID) return;
      if (ev.data?.type === 'revision' && typeof ev.data.revision === 'number') {
        const curRev = useWorkspaceStore.getState().backendRevision;
        if (ev.data.revision > curRev) {
          void syncIfServerRevisionAhead();
        }
      }
    };
  }

  window.addEventListener('pagehide', () => flushAllPendingItems(true));
  window.addEventListener('beforeunload', () => flushAllPendingItems(true));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushAllPendingItems(true);
    }
  });

  useWorkspaceStore.subscribe((state) => {
    if (applyingServerState || state.backendStatus !== 'ready') return;

    // 1. Differential Item Sync (only changed/created items, never entire workspace!)
    const currentItems = new Map<string, AnyWorkspaceItem>();
    for (const it of [...state.documents, ...state.sheets, ...state.slides, ...state.pdfs]) {
      if (!it?.id) continue;
      currentItems.set(it.id, it);
      const prev = prevItemsById.get(it.id);
      if (prev !== it) {
        prevItemsById.set(it.id, it);
        pendingItemsToFlush.set(it.id, it);
        const existingTimer = pendingItemTimers.get(it.id);
        if (existingTimer) clearTimeout(existingTimer);
        pendingItemTimers.set(
          it.id,
          setTimeout(() => {
            pendingItemTimers.delete(it.id);
            const itemToWrite = pendingItemsToFlush.get(it.id);
            pendingItemsToFlush.delete(it.id);
            if (itemToWrite) {
              void postWorkspaceOp({ action: 'upsert_item', item: itemToWrite });
            }
          }, 320)
        );
      }
    }

    for (const oldId of Array.from(prevItemsById.keys())) {
      if (!currentItems.has(oldId)) {
        prevItemsById.delete(oldId);
        const existingTimer = pendingItemTimers.get(oldId);
        if (existingTimer) {
          clearTimeout(existingTimer);
          pendingItemTimers.delete(oldId);
        }
        pendingItemsToFlush.delete(oldId);
        void postWorkspaceOp({ action: 'delete_item', id: oldId, permanent: true });
      }
    }

    // 2. Differential Conversations Sync (debounced per scope, handles deletions safely)
    const scheduleConvWrite = (
      scope: 'doc' | 'item' | 'general',
      scopeId: string,
      conversations: WorkspaceConversation[]
    ) => {
      const key = `${scope}:${scopeId}`;
      pendingConvsToFlush.set(key, { scope, scopeId, conversations });
      const existing = pendingConvTimers.get(key);
      if (existing) clearTimeout(existing);
      pendingConvTimers.set(
        key,
        setTimeout(() => {
          pendingConvTimers.delete(key);
          const entry = pendingConvsToFlush.get(key);
          pendingConvsToFlush.delete(key);
          if (entry) {
            void postWorkspaceOp({
              action: 'save_conversations',
              scope: entry.scope,
              scopeId: entry.scopeId,
              conversations: entry.conversations,
            });
          }
        }, 250)
      );
    };

    if (state.generalConversations !== prevGeneralConvsRef) {
      prevGeneralConvsRef = state.generalConversations;
      scheduleConvWrite('general', 'general', state.generalConversations || []);
    }

    const curDocConvs = state.documentConversations || {};
    for (const [docId, list] of Object.entries(curDocConvs)) {
      if (prevDocConvsById.get(docId) !== list) {
        prevDocConvsById.set(docId, list);
        scheduleConvWrite('doc', docId, list || []);
      }
    }
    for (const oldDocId of Array.from(prevDocConvsById.keys())) {
      if (!(oldDocId in curDocConvs)) {
        prevDocConvsById.delete(oldDocId);
        scheduleConvWrite('doc', oldDocId, []);
      }
    }

    const curItemConvs = state.itemConversations || {};
    for (const [itemId, list] of Object.entries(curItemConvs)) {
      if (prevItemConvsById.get(itemId) !== list) {
        prevItemConvsById.set(itemId, list);
        scheduleConvWrite('item', itemId, (list || []) as unknown as WorkspaceConversation[]);
      }
    }
    for (const oldItemId of Array.from(prevItemConvsById.keys())) {
      if (!(oldItemId in curItemConvs)) {
        prevItemConvsById.delete(oldItemId);
        scheduleConvWrite('item', oldItemId, []);
      }
    }

    // 3. Collections Diff (debounced)
    const colCandidates = {
      projects: state.projects || [],
      sources: state.sources || [],
      notifications: state.notifications || [],
      documentSources: state.documentSources || {},
      itemSources: state.itemSources || {},
    };
    const changedCols: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(colCandidates)) {
      const json = JSON.stringify(val);
      if (json !== prevCollectionsJson[k]) {
        prevCollectionsJson[k] = json;
        changedCols[k] = val;
      }
    }
    if (Object.keys(changedCols).length > 0) {
      pendingCollectionsPayload = { ...(pendingCollectionsPayload || {}), ...changedCols };
      if (pendingCollectionsTimer) clearTimeout(pendingCollectionsTimer);
      pendingCollectionsTimer = setTimeout(() => {
        pendingCollectionsTimer = null;
        const payload = pendingCollectionsPayload;
        pendingCollectionsPayload = null;
        if (payload) {
          void postWorkspaceOp({ action: 'save_collections', collections: payload });
        }
      }, 240);
    }

    // 4. Settings & Encrypted Secrets Diff (debounced + keepalive flushed on page unload)
    const nextSettingsJson = buildSettingsSignature(state as unknown as Record<string, unknown>);
    if (nextSettingsJson !== prevSettingsJson) {
      prevSettingsJson = nextSettingsJson;
      const settingsPayload: Record<string, unknown> = {};
      for (const k of SETTING_KEYS) {
        settingsPayload[k] = (state as unknown as Record<string, unknown>)[k];
      }
      pendingSettingsPayload = settingsPayload;
      setSettingsSyncStatus('saving');
      if (pendingSettingsTimer) clearTimeout(pendingSettingsTimer);
      pendingSettingsTimer = setTimeout(() => {
        pendingSettingsTimer = null;
        const payload = pendingSettingsPayload;
        pendingSettingsPayload = null;
        const clearProviders = Array.from(pendingExplicitClearProviders);
        pendingExplicitClearProviders.clear();
        if (payload) {
          void postWorkspaceOp({
            action: 'save_settings',
            settings: payload,
            ...(clearProviders.length > 0 ? { secrets: { clearProviders } } : {}),
          });
        }
      }, 240);
    }
  });
}

/**
 * Explicit startup storage lifecycle:
 * Backend SQLite -> Check & safely migrate unmigrated browser IndexedDB -> Apply to store -> Enable editing
 */
export async function initializeAuthoritativeWorkspace(): Promise<void> {
  if (typeof window === 'undefined') return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      useWorkspaceStore.setState({ backendStatus: 'initializing', backendError: null });
      let res: Response | null = null;
      let lastFetchErr: unknown = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          res = await fetch('/api/workspace/state', { cache: 'no-store' });
          if (res.ok || res.status < 500 || attempt === 2) break;
        } catch (fetchErr) {
          lastFetchErr = fetchErr;
          if (attempt === 2) break;
        }
        await new Promise((r) => setTimeout(r, 450 * (attempt + 1)));
      }

      if (!res) {
        throw (lastFetchErr instanceof Error ? lastFetchErr : new Error('Unable to reach Docium local backend service.'));
      }

      let data: { ok?: boolean; state?: ServerStatePayload; error?: string } | null = null;
      try {
        data = (await res.json()) as { ok?: boolean; state?: ServerStatePayload; error?: string };
      } catch {
        data = null;
      }

      if (!res.ok) {
        const detail = data?.error ? `: ${data.error}` : '';
        throw new Error(`Backend storage unavailable (HTTP ${res.status})${detail}`);
      }

      if (!data?.ok || !data?.state) {
        throw new Error(data?.error || 'Malformed canonical storage response');
      }

      let authoritative = data.state;
      const browserState = await readBrowserIdbState();

      // Safe one-time migration from legacy IndexedDB to canonical SQLite + DPAPI
      const serverIsEmpty =
        authoritative.items.documents.length === 0 &&
        authoritative.items.sheets.length === 0 &&
        authoritative.items.slides.length === 0;
      const needsMigration =
        (!authoritative.browserMigratedAt || serverIsEmpty) && browserHasDataToMigrate(browserState);

      if (needsMigration && browserState) {
        useWorkspaceStore.setState({ backendStatus: 'migrating' });
        const migRes = await fetch('/api/workspace/state', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'migrate_from_browser',
            browserState,
            deletedIds: getDeletedWorkspaceItems(),
          }),
        });
        if (migRes.ok) {
          const migJson = (await migRes.json()) as { ok?: boolean; state?: ServerStatePayload };
          if (migJson.ok && migJson.state) {
            authoritative = migJson.state;
            await scrubSecretsFromLegacyBrowserCache(browserState, authoritative.settings?.providers);
          }
        }
      } else if (browserState) {
        // Ensure plaintext API keys are scrubbed from legacy IndexedDB even if already migrated
        await scrubSecretsFromLegacyBrowserCache(browserState, authoritative.settings?.providers);
      }

      setBackendAuthoritativeActive(true);
      applyServerStateToStore(authoritative);
      startGranularObserver();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to initialize local Docium backend storage';
      useWorkspaceStore.setState({
        backendStatus: 'error',
        backendError: msg,
      });
      initPromise = null;
    }
  })();

  return initPromise;
}

export async function syncIfServerRevisionAhead(): Promise<void> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
  const st = useWorkspaceStore.getState();
  if (st.backendStatus !== 'ready') return;
  if (hasPendingLocalWrites()) {
    await flushWorkspaceSyncNow(false);
    return;
  }

  try {
    const revRes = await fetch('/api/workspace/state?checkRevision=1', { cache: 'no-store' });
    if (!revRes.ok) return;
    const revJson = (await revRes.json()) as { ok?: boolean; revision?: number };
    if (!revJson.ok || typeof revJson.revision !== 'number') return;

    if (revJson.revision > useWorkspaceStore.getState().backendRevision) {
      const fullRes = await fetch('/api/workspace/state', { cache: 'no-store' });
      if (!fullRes.ok) return;
      const fullJson = (await fullRes.json()) as { ok?: boolean; state?: ServerStatePayload };
      if (fullJson.ok && fullJson.state) {
        applyServerStateToStore(fullJson.state);
      }
    }
  } catch {
    // Non-fatal
  }
}
