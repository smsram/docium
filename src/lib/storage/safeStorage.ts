/**
 * DOCIUM Safe Persistence Storage Adapter
 *
 * Provides resilient, quota-immune local storage:
 * 1. IndexedDB is the authoritative store for all documents, conversations, messages, sources, and activity logs.
 * 2. DEFERRED persistence: zustand persist hands us the state OBJECT (not a string), so the expensive
 *    full-state JSON.stringify + localStorage extractions + IndexedDB write are coalesced and run on a
 *    short debounce (and on pagehide/visibilitychange) instead of synchronously on EVERY store update.
 *    This keeps undo/redo/AI updates and general UI interaction lag-free even with multi-MB workspaces.
 * 3. Compact title journal (`docium-workspace-titles-v1`) in localStorage ensures edited titles survive
 *    even immediate server stops / reloads before async IndexedDB transactions complete.
 * 4. LocalStorage stores only lightweight bootstrap state (< 15KB) + title/type backup to avoid QuotaExceededError.
 */

import { PersistStorage, StorageValue } from 'zustand/middleware';
import { idbSet, idbGet, idbDelete } from './indexedDbStorage';

const TITLE_JOURNAL_KEY = 'docium-workspace-titles-v1';
const ITEM_TYPES_KEY = 'docium-workspace-storage-v1-item-types';
const THEME_STORAGE_KEY = 'docium-theme';
/** Quiet-period delay before the deferred persistence flush runs. */
const FLUSH_DELAY_MS = 750;

let lastWrittenItemTypesJson = '';
let lastWrittenTitleJournalJson = '';

/** Synchronously persists a single item's workspace type so refresh skeletons match immediately. */
export function recordItemTypeHint(id: string, type: 'doc' | 'sheet' | 'slide' | 'pdf') {
  if (typeof window === 'undefined' || !id) return;
  try {
    const raw = window.localStorage.getItem(ITEM_TYPES_KEY);
    const map: Record<string, string> = raw ? JSON.parse(raw) : {};
    if (map[id] === type) return;
    map[id] = type;
    window.localStorage.setItem(ITEM_TYPES_KEY, JSON.stringify(map));
  } catch {
    // Non-fatal
  }
}

/** Synchronously persists theme choice so `<head>` script prevents any light-mode flash on refresh. */
export function recordThemePreference(theme: 'light' | 'dark' | 'system') {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Non-fatal
  }
}

interface TitleJournalEntry {
  title: string;
  updatedAt: string;
}

function readTitleJournal(): Record<string, TitleJournalEntry> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(TITLE_JOURNAL_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeTitleJournal(state: Record<string, unknown>) {
  if (typeof window === 'undefined') return;
  try {
    const journal: Record<string, TitleJournalEntry> = { ...readTitleJournal() };
    const collections = ['documents', 'sheets', 'slides', 'pdfs'] as const;
    for (const key of collections) {
      const list = state[key];
      if (!Array.isArray(list)) continue;
      for (const item of list) {
        if (!item || typeof item !== 'object') continue;
        const rec = item as Record<string, unknown>;
        const id = typeof rec.id === 'string' ? rec.id : '';
        const title = typeof rec.title === 'string' ? rec.title : '';
        const updatedAt = typeof rec.updatedAt === 'string' ? rec.updatedAt : new Date().toISOString();
        if (!id || !title.trim()) continue;
        const existing = journal[id];
        if (!existing || Date.parse(updatedAt) >= Date.parse(existing.updatedAt || '0')) {
          journal[id] = { title: title.trim(), updatedAt };
        }
      }
    }
    const nextJson = JSON.stringify(journal);
    if (nextJson !== lastWrittenTitleJournalJson) {
      lastWrittenTitleJournalJson = nextJson;
      window.localStorage.setItem(TITLE_JOURNAL_KEY, nextJson);
    }
  } catch {
    // Non-fatal if localStorage unavailable
  }
}

const DELETED_IDS_KEY = 'docium-workspace-deleted-v1';
let lastSyncedWorkspaceSignature = '';

export function recordDeletedWorkspaceItem(id: string) {
  if (typeof window === 'undefined' || !id) return;
  try {
    const raw = window.localStorage.getItem(DELETED_IDS_KEY);
    const map: Record<string, string> = raw ? JSON.parse(raw) : {};
    map[id] = new Date().toISOString();
    const entries = Object.entries(map);
    if (entries.length > 200) {
      entries.sort((a, b) => Date.parse(b[1]) - Date.parse(a[1]));
      window.localStorage.setItem(DELETED_IDS_KEY, JSON.stringify(Object.fromEntries(entries.slice(0, 200))));
    } else {
      window.localStorage.setItem(DELETED_IDS_KEY, JSON.stringify(map));
    }
  } catch {
    // non-fatal
  }
}

export function getDeletedWorkspaceItems(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(DELETED_IDS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function buildWorkspaceItemsSignature(state: Record<string, unknown>, deletedIds: Record<string, string>): string {
  const parts: string[] = [];
  for (const key of ['documents', 'sheets', 'slides', 'pdfs'] as const) {
    const list = state[key];
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      const rec = item as Record<string, unknown>;
      if (rec?.id) {
        parts.push(`${key}:${rec.id}:${rec.updatedAt || ''}:${rec.trashed ? 1 : 0}`);
      }
    }
  }
  const delKeys = Object.keys(deletedIds);
  if (delKeys.length > 0) parts.push(`del:${delKeys.length}:${deletedIds[delKeys[delKeys.length - 1]] || ''}`);
  return parts.join('|');
}

function syncWorkspaceToDiskBackground(state: Record<string, unknown>) {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
  const deletedIds = getDeletedWorkspaceItems();
  const sig = buildWorkspaceItemsSignature(state, deletedIds);
  if (sig === lastSyncedWorkspaceSignature) return;
  lastSyncedWorkspaceSignature = sig;

  void fetch('/api/mcp/workspace', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    keepalive: true,
    body: JSON.stringify({
      action: 'sync_from_browser',
      deletedIds,
      documents: Array.isArray(state.documents) ? state.documents : [],
      sheets: Array.isArray(state.sheets) ? state.sheets : [],
      slides: Array.isArray(state.slides) ? state.slides : [],
      pdfs: Array.isArray(state.pdfs) ? state.pdfs : [],
    }),
  }).catch(() => {
    // Non-fatal if server is offline or restarting
  });
}

/** Reconciles backup titles from the synchronous journal into the freshly loaded state (object mutation, no re-stringify). */
function applyTitleJournal(state: Record<string, unknown> | undefined) {
  try {
    if (!state || typeof state !== 'object') return;
    const journal = readTitleJournal();
    if (Object.keys(journal).length === 0) return;

    const collections = ['documents', 'sheets', 'slides', 'pdfs'] as const;
    for (const key of collections) {
      const list = state[key];
      if (!Array.isArray(list)) continue;
      for (const item of list) {
        if (!item || typeof item !== 'object') continue;
        const rec = item as Record<string, unknown>;
        const id = typeof rec.id === 'string' ? rec.id : '';
        const backup = id ? journal[id] : undefined;
        if (!backup || !backup.title?.trim()) continue;

        const curTitle = typeof rec.title === 'string' ? rec.title.trim() : '';
        const curTime = Date.parse(String(rec.updatedAt || '0')) || 0;
        const backupTime = Date.parse(backup.updatedAt || '0') || 0;
        const curIsGeneric = !curTitle || /^Untitled\b/i.test(curTitle);
        const backupIsGeneric = /^Untitled\b/i.test(backup.title);

        if ((curIsGeneric && !backupIsGeneric) || (backupTime > curTime && backup.title !== curTitle)) {
          rec.title = backup.title;
        }
      }
    }
  } catch {
    // Non-fatal
  }
}

/**
 * Deferred object-based persistence storage.
 *
 * zustand persist calls `setItem(name, { state, version })` with the live (partialized)
 * state OBJECT on every store update. Because store updates are immutable, the snapshot
 * reference stays valid — so we can safely hold it and defer the expensive work
 * (JSON.stringify of the entire state + localStorage extractions + IndexedDB write),
 * coalescing bursts of updates into a single flush after a short quiet period.
 */
export function createDeferredWorkspaceStorage<S>(): PersistStorage<S, Promise<void>> {
  let latestPending: { name: string; value: StorageValue<S> } | null = null;
  let flushTimer: ReturnType<typeof setTimeout> | null = null;
  let flushPromise: Promise<void> | null = null;
  let lifecycleHooked = false;

  const persistSnapshot = async (name: string, value: StorageValue<S>) => {
    if (typeof window === 'undefined') return;
    const state = value.state as unknown as Record<string, unknown> | undefined;

    // 1. Authoritative write to IndexedDB (structured object — offloads cloning from main thread, zero JSON.stringify freeze)
    try {
      await idbSet('workspaceData', name, value);
    } catch (idbErr) {
      console.warn('[DOCIUM Storage] Error writing authoritative state to IndexedDB:', idbErr);
    }

    // 2. Lightweight synchronous extractions to localStorage (< 20KB)
    try {
      if (state) {
        writeTitleJournal(state);

        // Tiny id → workspace-type index so pages can render a type-specific
        // loading skeleton synchronously on refresh, before the async
        // IndexedDB hydration completes.
        const itemTypes: Record<string, string> = {};
        const typeCollections = [
          ['documents', 'doc'],
          ['sheets', 'sheet'],
          ['slides', 'slide'],
          ['pdfs', 'pdf'],
        ] as const;
        for (const [key, type] of typeCollections) {
          const list = state[key];
          if (!Array.isArray(list)) continue;
          for (const it of list) {
            const rec = it as Record<string, unknown>;
            if (rec && typeof rec.id === 'string' && rec.id) itemTypes[rec.id] = type;
          }
        }
        const itemTypesJson = JSON.stringify(itemTypes);
        if (itemTypesJson !== lastWrittenItemTypesJson) {
          lastWrittenItemTypesJson = itemTypesJson;
          window.localStorage.setItem(`${name}-item-types`, itemTypesJson);
        }
        if (typeof state.theme === 'string') {
          window.localStorage.setItem(THEME_STORAGE_KEY, state.theme);
        }

        const bootstrapState = {
          theme: state.theme,
          sidebarCollapsed: state.sidebarCollapsed,
          userProfile: state.userProfile,
          defaultProvider: state.defaultProvider,
          apiKeys: state.apiKeys,
          providers: state.providers,
          lastSelectedChatId: state.lastSelectedChatId,
          tokensUsedTotal: state.tokensUsedTotal,
          appearanceSettings: state.appearanceSettings,
        };
        window.localStorage.setItem(
          `${name}-bootstrap`,
          JSON.stringify({ state: bootstrapState, version: value.version })
        );

        // 3. Fire-and-forget disk workspace mirror (only when item metadata/timestamps changed)
        syncWorkspaceToDiskBackground(state);
      }
    } catch (err: unknown) {
      const error = err as { name?: string; code?: number };
      const isQuota =
        error?.name === 'QuotaExceededError' ||
        error?.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
        error?.code === 22 ||
        error?.code === 1014;

      if (isQuota) {
        console.warn(
          '[DOCIUM Storage] localStorage quota reached. Safely bypassed — authoritative data is preserved in IndexedDB.'
        );
      } else {
        console.warn('[DOCIUM Storage] localStorage setItem error:', err);
      }
    }
  };

  const drainWrites = async () => {
    while (latestPending) {
      const batch = latestPending;
      latestPending = null;
      await persistSnapshot(batch.name, batch.value);
    }
  };

  const triggerFlush = () => {
    if (!flushPromise && latestPending) {
      flushPromise = drainWrites()
        .catch((e) => console.warn('[DOCIUM Storage] Deferred flush error:', e))
        .finally(() => {
          flushPromise = null;
          if (latestPending) triggerFlush();
        });
    }
  };

  const scheduleFlush = () => {
    if (flushTimer) return;
    flushTimer = setTimeout(() => {
      flushTimer = null;
      const w = typeof window !== 'undefined' ? (window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void }) : undefined;
      if (w?.requestIdleCallback) {
        w.requestIdleCallback(() => triggerFlush(), { timeout: 1200 });
      } else {
        triggerFlush();
      }
    }, FLUSH_DELAY_MS);
  };

  const ensureLifecycleHooks = () => {
    if (lifecycleHooked || typeof window === 'undefined') return;
    lifecycleHooked = true;
    const flushNow = () => {
      if (flushTimer) {
        clearTimeout(flushTimer);
        flushTimer = null;
      }
      if (latestPending) triggerFlush();
    };
    window.addEventListener('pagehide', flushNow);
    window.addEventListener('beforeunload', flushNow);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flushNow();
    });
  };

  return {
    getItem: async (name: string): Promise<StorageValue<S> | null> => {
      if (typeof window === 'undefined') return null;

      let raw: string | StorageValue<S> | null = null;
      try {
        // 1. IndexedDB is authoritative store (supports both structured object and legacy JSON string)
        const idbData = await idbGet<string | StorageValue<S>>('workspaceData', name);
        if (idbData && typeof idbData === 'object' && 'state' in idbData) {
          raw = idbData;
        } else if (idbData && typeof idbData === 'string' && idbData.trim().length > 0) {
          raw = idbData;
        }

        // 2. Fall back to legacy localStorage if IndexedDB is empty (first migration)
        if (!raw) {
          const legacyData = window.localStorage.getItem(name);
          if (legacyData && legacyData.trim().length > 0) {
            console.log('[DOCIUM Storage] Migrating legacy localStorage data to authoritative IndexedDB...');
            raw = legacyData;
            try {
              await idbSet('workspaceData', name, raw);
            } catch (mErr) {
              console.warn('[DOCIUM Storage] Migration write error:', mErr);
            }
          }
        }
      } catch (err) {
        console.warn('[DOCIUM Storage] Error in getItem:', err);
        raw = window.localStorage.getItem(name);
      }

      if (!raw) return null;
      try {
        const parsed =
          typeof raw === 'string'
            ? raw.trim()
              ? (JSON.parse(raw) as StorageValue<S>)
              : null
            : raw;
        if (!parsed || typeof parsed !== 'object' || !('state' in parsed)) return null;
        applyTitleJournal(parsed.state as unknown as Record<string, unknown>);
        return parsed;
      } catch {
        return null;
      }
    },

    setItem: async (name: string, value: StorageValue<S>): Promise<void> => {
      if (typeof window === 'undefined') return;
      ensureLifecycleHooks();

      // Coalesce: keep only the latest snapshot; the expensive work happens on
      // the debounced flush (or on pagehide/visibilitychange), never inline with
      // the store update that triggered it.
      latestPending = { name, value };
      scheduleFlush();
    },

    removeItem: async (name: string): Promise<void> => {
      if (typeof window === 'undefined') return;
      if (flushTimer) {
        clearTimeout(flushTimer);
        flushTimer = null;
      }
      latestPending = null;
      try {
        await idbDelete('workspaceData', name);
      } catch (e) {
        console.warn('[DOCIUM Storage] Error deleting from IndexedDB:', e);
      }
      try {
        window.localStorage.removeItem(name);
        window.localStorage.removeItem(`${name}-bootstrap`);
        window.localStorage.removeItem(`${name}-item-types`);
        window.localStorage.removeItem(TITLE_JOURNAL_KEY);
      } catch (err) {
        console.warn('[DOCIUM Storage] localStorage removeItem error:', err);
      }
    },
  };
}
