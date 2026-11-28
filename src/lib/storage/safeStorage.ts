/**
 * DOCIUM Safe Persistence Storage Adapter
 *
 * Provides resilient, quota-immune local storage:
 * 1. IndexedDB is the authoritative store for all documents, conversations, messages, sources, and activity logs.
 * 2. Coalesced flush queue eliminates multi-MB write storms during rapid typing and flushes on pagehide/visibilitychange.
 * 3. Synchronous compact title journal (`docium-workspace-titles-v1`) in localStorage ensures edited titles survive
 *    even immediate server stops / reloads before async IndexedDB transactions complete.
 * 4. LocalStorage stores only lightweight bootstrap state (< 15KB) + title backup to avoid QuotaExceededError.
 */

import { StateStorage } from 'zustand/middleware';
import { idbSet, idbGet, idbDelete } from './indexedDbStorage';

const TITLE_JOURNAL_KEY = 'docium-workspace-titles-v1';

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
    window.localStorage.setItem(TITLE_JOURNAL_KEY, JSON.stringify(journal));
  } catch {
    // Non-fatal if localStorage unavailable
  }
}

function reconcileTitlesIntoRawJson(rawJson: string): string {
  try {
    const journal = readTitleJournal();
    if (Object.keys(journal).length === 0) return rawJson;
    const parsed = JSON.parse(rawJson);
    const state = parsed?.state;
    if (!state || typeof state !== 'object') return rawJson;

    let changed = false;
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
          changed = true;
        }
      }
    }
    return changed ? JSON.stringify(parsed) : rawJson;
  } catch {
    return rawJson;
  }
}

export function createSafeWorkspaceStorage(): StateStorage {
  let latestPending: { name: string; value: string } | null = null;
  let flushPromise: Promise<void> | null = null;
  let lifecycleHooked = false;

  const drainWrites = async () => {
    while (latestPending) {
      const batch = latestPending;
      latestPending = null;
      try {
        await idbSet('workspaceData', batch.name, batch.value);
      } catch (idbErr) {
        console.warn('[DOCIUM Storage] Error writing authoritative state to IndexedDB:', idbErr);
      }
    }
  };

  const triggerFlush = () => {
    if (!flushPromise && latestPending) {
      flushPromise = drainWrites().finally(() => {
        flushPromise = null;
        if (latestPending) triggerFlush();
      });
    }
  };

  const ensureLifecycleHooks = () => {
    if (lifecycleHooked || typeof window === 'undefined') return;
    lifecycleHooked = true;
    const flushNow = () => {
      if (latestPending) triggerFlush();
    };
    window.addEventListener('pagehide', flushNow);
    window.addEventListener('beforeunload', flushNow);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flushNow();
    });
  };

  return {
    getItem: async (name: string): Promise<string | null> => {
      if (typeof window === 'undefined') return null;

      try {
        // 1. IndexedDB is authoritative store
        const idbData = await idbGet<string>('workspaceData', name);
        if (idbData && typeof idbData === 'string' && idbData.trim().length > 0) {
          return reconcileTitlesIntoRawJson(idbData);
        }

        // 2. Fall back to legacy localStorage if IndexedDB is empty (first migration)
        const legacyData = window.localStorage.getItem(name);
        if (legacyData && legacyData.trim().length > 0) {
          console.log('[DOCIUM Storage] Migrating legacy localStorage data to authoritative IndexedDB...');
          const reconciled = reconcileTitlesIntoRawJson(legacyData);
          try {
            await idbSet('workspaceData', name, reconciled);
          } catch (mErr) {
            console.warn('[DOCIUM Storage] Migration write error:', mErr);
          }
          return reconciled;
        }

        return null;
      } catch (err) {
        console.warn('[DOCIUM Storage] Error in getItem:', err);
        const fallback = window.localStorage.getItem(name);
        return fallback ? reconcileTitlesIntoRawJson(fallback) : null;
      }
    },

    setItem: async (name: string, value: string): Promise<void> => {
      if (typeof window === 'undefined') return;
      ensureLifecycleHooks();

      // 1. Coalesce IndexedDB writes (stores only latest snapshot, eliminating multi-MB write storms)
      latestPending = { name, value };
      triggerFlush();

      // 2. Extract lightweight bootstrap + synchronous title backup to localStorage (< 20KB)
      try {
        const parsed = JSON.parse(value);
        if (parsed && parsed.state) {
          writeTitleJournal(parsed.state);

          const bootstrapState = {
            theme: parsed.state.theme,
            sidebarCollapsed: parsed.state.sidebarCollapsed,
            userProfile: parsed.state.userProfile,
            defaultProvider: parsed.state.defaultProvider,
            apiKeys: parsed.state.apiKeys,
            providers: parsed.state.providers,
            lastSelectedChatId: parsed.state.lastSelectedChatId,
            tokensUsedTotal: parsed.state.tokensUsedTotal,
            appearanceSettings: parsed.state.appearanceSettings,
          };

          const bootstrapPayload = {
            state: bootstrapState,
            version: parsed.version,
          };

          window.localStorage.setItem(`${name}-bootstrap`, JSON.stringify(bootstrapPayload));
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
    },

    removeItem: async (name: string): Promise<void> => {
      if (typeof window === 'undefined') return;
      latestPending = null;
      try {
        await idbDelete('workspaceData', name);
      } catch (e) {
        console.warn('[DOCIUM Storage] Error deleting from IndexedDB:', e);
      }
      try {
        window.localStorage.removeItem(name);
        window.localStorage.removeItem(`${name}-bootstrap`);
        window.localStorage.removeItem(TITLE_JOURNAL_KEY);
      } catch (err) {
        console.warn('[DOCIUM Storage] localStorage removeItem error:', err);
      }
    },
  };
}
