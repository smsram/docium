/**
 * DOCIUM Canonical Core Storage API
 *
 * Single authoritative local backend shared identically across:
 * - Next.js Browser UI routes (/api/workspace/state)
 * - Stdio MCP Server (src/mcp/docium-mcp-server.ts)
 * - CLI Tools (src/cli/docium-cli.ts)
 *
 * All structured state lives in transactional SQLite WAL storage; binary assets
 * live under `<storageRoot>/assets/`; sensitive API keys & integration secrets
 * live strictly in DPAPI/encrypted `secretsStore` (never in workspace JSON/DB).
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AnyWorkspaceItem,
  DocumentItem,
  PdfItem,
  PresentationItem,
  ProviderConfig,
  SpreadsheetItem,
  WorkspaceConversation,
} from '@/lib/types';
import {
  bumpRevision,
  getCurrentRevision,
  getDb,
  withTransaction,
  type SqliteDatabaseLike,
} from './sqliteDb';
import {
  getRedactedSecretsSummary,
  isMaskedSecret,
  maskCommaSeparatedSecrets,
  maskSecret,
  setCloudflareSecret,
  setIntegrationSecretsBatch,
  setProviderSecretsBatch,
  type RedactedSecretsSummary,
} from './secretsStore';
import {
  ensureDirExists,
  getAssetsDir,
  getBackupsDir,
  getLegacyWorkspaceFilePath,
  getWorkspaceDir,
} from './storagePaths';

export interface WorkspaceItemsCollection {
  documents: DocumentItem[];
  sheets: SpreadsheetItem[];
  slides: PresentationItem[];
  pdfs: PdfItem[];
}

export interface CoreWorkspaceSnapshot extends WorkspaceItemsCollection {
  version: number;
  revision: number;
  updatedAt: string;
  deletedIds: Record<string, string>;
}

export interface AuthoritativeWorkspaceState {
  revision: number;
  browserMigratedAt: string | null;
  items: WorkspaceItemsCollection;
  deletedIds: Record<string, string>;
  conversations: {
    documentConversations: Record<string, WorkspaceConversation[]>;
    itemConversations: Record<string, WorkspaceConversation[]>;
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
  secretsSummary: RedactedSecretsSummary;
}

function toMs(iso?: string): number {
  if (!iso) return 0;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : 0;
}

function parseJsonSafe<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/**
 * Strips raw secrets from provider, integration, and cloudflare settings objects
 * before writing them to SQLite, while optionally persisting any newly supplied
 * plaintext secrets into the encrypted secrets store.
 */
export function sanitizeSettingsAndPersistSecrets(
  incomingSettings: Record<string, unknown>,
  persistSecrets = true
): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  const providerUpdates: Record<string, string> = {};
  const integrationUpdates: Record<string, string> = {};

  for (const [k, v] of Object.entries(incomingSettings)) {
    if (k === 'apiKeys') {
      if (persistSecrets && v && typeof v === 'object') {
        for (const [pid, keyVal] of Object.entries(v as Record<string, string>)) {
          if (typeof keyVal === 'string' && keyVal.trim()) {
            providerUpdates[pid] = keyVal.trim();
          }
        }
      }
      // Never write raw apiKeys map into SQLite settings
      continue;
    }

    if (k === 'providers' && v && typeof v === 'object') {
      if (Array.isArray(v)) {
        clean.providers = (v as ProviderConfig[]).map((p) => {
          if (persistSecrets && p.apiKey && p.apiKey.trim()) {
            providerUpdates[p.id] = p.apiKey.trim();
          }
          return { ...p, apiKey: '' };
        });
      } else {
        const mapped: Record<string, ProviderConfig> = {};
        for (const [pid, cfg] of Object.entries(v as Record<string, ProviderConfig>)) {
          if (!cfg || typeof cfg !== 'object') continue;
          if (persistSecrets && cfg.apiKey && cfg.apiKey.trim()) {
            providerUpdates[pid] = cfg.apiKey.trim();
          }
          mapped[pid] = { ...cfg, apiKey: '' };
        }
        clean.providers = mapped;
      }
      continue;
    }

    if (k === 'cloudflareConfig' && v && typeof v === 'object') {
      const cf = v as { apiToken?: string; accountId?: string; selectedModel?: string };
      if (persistSecrets && (cf.apiToken || cf.accountId !== undefined)) {
        setCloudflareSecret({
          apiToken: cf.apiToken && cf.apiToken.trim() ? cf.apiToken : undefined,
          accountId: cf.accountId,
        });
      }
      clean.cloudflareConfig = {
        accountId: cf.accountId || '',
        apiToken: '',
        selectedModel: cf.selectedModel || '',
      };
      continue;
    }

    if (k === 'integrations' && v && typeof v === 'object') {
      const safeIntegrations: Record<string, unknown> = {};
      for (const [intId, entry] of Object.entries(v as Record<string, Record<string, unknown>>)) {
        if (!entry || typeof entry !== 'object') continue;
        const secretVal = typeof entry.workspaceUrl === 'string' ? entry.workspaceUrl : '';
        if (persistSecrets && secretVal.trim()) {
          integrationUpdates[intId] = secretVal.trim();
        }
        safeIntegrations[intId] = { ...entry, workspaceUrl: undefined };
      }
      clean.integrations = safeIntegrations;
      continue;
    }

    clean[k] = v;
  }

  if (persistSecrets) {
    if (Object.keys(providerUpdates).length > 0) setProviderSecretsBatch(providerUpdates);
    if (Object.keys(integrationUpdates).length > 0) setIntegrationSecretsBatch(integrationUpdates);
  }

  return clean;
}

function mirrorLegacyItemsJson(snapshot: CoreWorkspaceSnapshot): void {
  try {
    const dir = ensureDirExists(getWorkspaceDir());
    const legacyPath = path.join(/*turbopackIgnore: true*/ dir, 'items.json');
    const tmpPath = `${legacyPath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(/*turbopackIgnore: true*/ tmpPath, JSON.stringify(snapshot, null, 2), 'utf8');
    fs.renameSync(/*turbopackIgnore: true*/ tmpPath, /*turbopackIgnore: true*/ legacyPath);
  } catch {
    // Non-fatal compatibility mirror
  }
}

const LARGE_DATA_URI_RE = /data:image\/([a-zA-Z0-9+.-]+);base64,([A-Za-z0-9+/=]{2048,})/g;

function saveBinaryAssetWithDb(
  db: SqliteDatabaseLike,
  bytes: Buffer,
  mime = 'application/octet-stream',
  memo?: Map<string, string>
): {
  id: string;
  ext: string;
  size: number;
  url: string;
} {
  const extMap: Record<string, string> = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
    'image/avif': 'avif',
    'image/gif': 'gif',
    'image/svg+xml': 'svg',
    'application/pdf': 'pdf',
  };
  const ext = extMap[mime.toLowerCase()] || 'bin';
  const digest = crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 16);
  const id = `asset-${digest}`;
  const url = `/api/assets/${id}`;
  if (memo?.has(digest)) {
    return { id, ext, size: bytes.byteLength, url };
  }

  const assetsDir = ensureDirExists(getAssetsDir());
  const filePath = path.join(/*turbopackIgnore: true*/ assetsDir, `${id}.${ext}`);
  if (!fs.existsSync(/*turbopackIgnore: true*/ filePath)) {
    const tmp = `${filePath}.${process.pid}.tmp`;
    fs.writeFileSync(/*turbopackIgnore: true*/ tmp, bytes);
    fs.renameSync(/*turbopackIgnore: true*/ tmp, /*turbopackIgnore: true*/ filePath);
  }

  db.prepare(
    `INSERT OR IGNORE INTO assets (id, mime, ext, size, created_at) VALUES (?, ?, ?, ?, ?)`
  ).run(id, mime, ext, bytes.byteLength, new Date().toISOString());

  memo?.set(digest, url);
  return { id, ext, size: bytes.byteLength, url };
}

function externalizeStringDataUris(
  db: SqliteDatabaseLike,
  str: string,
  memo: Map<string, string>
): string {
  if (!str || !str.includes('data:image/') || str.length < 2200) return str;
  return str.replace(LARGE_DATA_URI_RE, (_full, subType: string, b64: string) => {
    try {
      const mime = `image/${subType.toLowerCase()}`;
      const saved = saveBinaryAssetWithDb(db, Buffer.from(b64, 'base64'), mime, memo);
      return saved.url;
    } catch {
      return _full;
    }
  });
}

function externalizeValueBlobs<T>(
  db: SqliteDatabaseLike,
  value: T,
  memo = new Map<string, string>()
): T {
  if (typeof value === 'string') {
    return externalizeStringDataUris(db, value, memo) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((v) => externalizeValueBlobs(db, v, memo)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = externalizeValueBlobs(db, v, memo);
    }
    return out as T;
  }
  return value;
}

function ensureExistingItemsExternalized(): void {
  const db = getDb();
  const v1Flag = db.prepare(`SELECT value FROM meta WHERE key = 'assets_externalized_v1'`).get();
  const v2Flag = db.prepare(`SELECT value FROM meta WHERE key = 'assets_externalized_v2'`).get();
  if (v1Flag && v2Flag) return;

  const memo = new Map<string, string>();
  let compactedAny = false;

  if (!v1Flag) {
    const ids = db.prepare(`SELECT id FROM items`).all().map((r) => String(r.id));
    withTransaction((tx) => {
      const selectStmt = tx.prepare(`SELECT data FROM items WHERE id = ?`);
      const updateStmt = tx.prepare(`UPDATE items SET data = ? WHERE id = ?`);
      for (const id of ids) {
        const row = selectStmt.get(id);
        if (!row || typeof row.data !== 'string' || !row.data.includes('data:image/')) continue;
        if (row.data.length < 4096) continue;
        const parsed = parseJsonSafe<AnyWorkspaceItem | null>(row.data, null);
        if (!parsed) continue;
        const extItem = externalizeValueBlobs(tx, parsed, memo);
        const nextJson = JSON.stringify(extItem);
        if (nextJson.length < row.data.length) {
          updateStmt.run(nextJson, id);
          compactedAny = true;
        }
      }
      tx.prepare(`INSERT OR REPLACE INTO meta (key, value) VALUES ('assets_externalized_v1', '1')`).run();
    });
  }

  if (!v2Flag) {
    const convIds = db.prepare(`SELECT id FROM conversations`).all().map((r) => String(r.id));
    const colKeys = db.prepare(`SELECT key FROM collections`).all().map((r) => String(r.key));
    withTransaction((tx) => {
      const selectConv = tx.prepare(`SELECT data FROM conversations WHERE id = ?`);
      const updateConv = tx.prepare(`UPDATE conversations SET data = ? WHERE id = ?`);
      for (const cid of convIds) {
        const row = selectConv.get(cid);
        if (!row || typeof row.data !== 'string' || !row.data.includes('data:image/')) continue;
        if (row.data.length < 4096) continue;
        const parsed = parseJsonSafe<unknown>(row.data, null);
        if (!parsed) continue;
        const extConv = externalizeValueBlobs(tx, parsed, memo);
        const nextJson = JSON.stringify(extConv);
        if (nextJson.length < row.data.length) {
          updateConv.run(nextJson, cid);
          compactedAny = true;
        }
      }

      const selectCol = tx.prepare(`SELECT data FROM collections WHERE key = ?`);
      const updateCol = tx.prepare(`UPDATE collections SET data = ? WHERE key = ?`);
      for (const ckey of colKeys) {
        const row = selectCol.get(ckey);
        if (!row || typeof row.data !== 'string' || !row.data.includes('data:image/')) continue;
        if (row.data.length < 4096) continue;
        const parsed = parseJsonSafe<unknown>(row.data, null);
        if (!parsed) continue;
        const extCol = externalizeValueBlobs(tx, parsed, memo);
        const nextJson = JSON.stringify(extCol);
        if (nextJson.length < row.data.length) {
          updateCol.run(nextJson, ckey);
          compactedAny = true;
        }
      }

      tx.prepare(`INSERT OR REPLACE INTO meta (key, value) VALUES ('assets_externalized_v2', '1')`).run();
    });
  }

  if (compactedAny) {
    try {
      db.exec('PRAGMA wal_checkpoint(TRUNCATE); VACUUM;');
    } catch {
      // Non-fatal if locked concurrently
    }
  }
}

export function getDiskWorkspaceSnapshot(): CoreWorkspaceSnapshot {
  ensureExistingItemsExternalized();
  const db = getDb();
  const revision = getCurrentRevision(db);
  const rows = db
    .prepare(`SELECT id, type, updated_at, data FROM items ORDER BY updated_at DESC`)
    .all();
  const tombstoneRows = db.prepare(`SELECT id, deleted_at FROM tombstones`).all();

  const documents: DocumentItem[] = [];
  const sheets: SpreadsheetItem[] = [];
  const slides: PresentationItem[] = [];
  const pdfs: PdfItem[] = [];

  for (const row of rows) {
    const item = parseJsonSafe<AnyWorkspaceItem | null>(row.data, null);
    if (!item) continue;
    if (item.type === 'doc') documents.push(item as DocumentItem);
    else if (item.type === 'sheet') sheets.push(item as SpreadsheetItem);
    else if (item.type === 'slide') slides.push(item as PresentationItem);
    else if (item.type === 'pdf') pdfs.push(item as PdfItem);
  }

  const deletedIds: Record<string, string> = {};
  for (const t of tombstoneRows) {
    if (typeof t.id === 'string' && typeof t.deleted_at === 'string') {
      deletedIds[t.id] = t.deleted_at;
    }
  }

  const latestTs =
    rows[0] && typeof rows[0].updated_at === 'string'
      ? rows[0].updated_at
      : new Date(0).toISOString();

  return {
    version: 1,
    revision,
    updatedAt: latestTs,
    deletedIds,
    documents,
    sheets,
    slides,
    pdfs,
  };
}

export function getItemById(id: string): AnyWorkspaceItem | null {
  const db = getDb();
  const row = db.prepare(`SELECT data FROM items WHERE id = ?`).get(id);
  if (!row) return null;
  return parseJsonSafe<AnyWorkspaceItem | null>(row.data, null);
}

export function listItems(filter?: {
  type?: 'all' | 'doc' | 'sheet' | 'slide' | 'pdf';
  includeTrashed?: boolean;
}): AnyWorkspaceItem[] {
  const db = getDb();
  const t = filter?.type;
  const rows =
    t && t !== 'all'
      ? db.prepare(`SELECT data FROM items WHERE type = ? ORDER BY updated_at DESC`).all(t)
      : db.prepare(`SELECT data FROM items ORDER BY updated_at DESC`).all();

  const out: AnyWorkspaceItem[] = [];
  for (const r of rows) {
    const item = parseJsonSafe<AnyWorkspaceItem | null>(r.data, null);
    if (!item) continue;
    if (!filter?.includeTrashed && item.trashed) continue;
    out.push(item);
  }
  return out;
}

export function upsertItemOnly(item: AnyWorkspaceItem): {
  revision: number;
  item: AnyWorkspaceItem;
} {
  const nowItem = {
    ...item,
    updatedAt: item.updatedAt || new Date().toISOString(),
  } as AnyWorkspaceItem;

  let storedItem = nowItem;
  const revision = withTransaction((db) => {
    const rev = bumpRevision(db);
    storedItem = externalizeValueBlobs(db, nowItem);
    db.prepare(`DELETE FROM tombstones WHERE id = ?`).run(storedItem.id);
    db.prepare(
      `INSERT OR REPLACE INTO items (id, type, title, updated_at, trashed, revision, data) VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      storedItem.id,
      storedItem.type,
      String(storedItem.title || 'Untitled'),
      String(storedItem.updatedAt),
      storedItem.trashed ? 1 : 0,
      rev,
      JSON.stringify(storedItem)
    );
    return rev;
  });

  return { revision, item: storedItem };
}

export function upsertItem(
  item: AnyWorkspaceItem
): { revision: number; item: AnyWorkspaceItem; snapshot: CoreWorkspaceSnapshot } {
  const res = upsertItemOnly(item);
  const snapshot = getDiskWorkspaceSnapshot();
  return { revision: res.revision, item: res.item, snapshot };
}

export function deleteItem(id: string, permanent = false): CoreWorkspaceSnapshot {
  const now = new Date().toISOString();
  withTransaction((db) => {
    bumpRevision(db);
    if (permanent) {
      db.prepare(`DELETE FROM items WHERE id = ?`).run(id);
      db.prepare(`INSERT OR REPLACE INTO tombstones (id, deleted_at) VALUES (?, ?)`).run(id, now);
    } else {
      const row = db.prepare(`SELECT data FROM items WHERE id = ?`).get(id);
      if (row) {
        const existing = parseJsonSafe<AnyWorkspaceItem | null>(row.data, null);
        if (existing) {
          const updated = { ...existing, trashed: true, updatedAt: now };
          const rev = getCurrentRevision(db);
          db.prepare(
            `UPDATE items SET trashed = 1, updated_at = ?, revision = ?, data = ? WHERE id = ?`
          ).run(now, rev, JSON.stringify(updated), id);
        }
      }
    }
  });

  return getDiskWorkspaceSnapshot();
}

export function mergeExternalSnapshot(incoming: Partial<CoreWorkspaceSnapshot>): CoreWorkspaceSnapshot {
  withTransaction((db) => {
    const rev = bumpRevision(db);
    const curTombRows = db.prepare(`SELECT id, deleted_at FROM tombstones`).all();
    const deletedIds: Record<string, string> = {};
    for (const r of curTombRows) {
      if (typeof r.id === 'string' && typeof r.deleted_at === 'string') {
        deletedIds[r.id] = r.deleted_at;
      }
    }

    if (incoming.deletedIds) {
      const tombStmt = db.prepare(`INSERT OR REPLACE INTO tombstones (id, deleted_at) VALUES (?, ?)`);
      for (const [id, ts] of Object.entries(incoming.deletedIds)) {
        if (toMs(ts) > toMs(deletedIds[id])) {
          deletedIds[id] = ts;
          tombStmt.run(id, ts);
          // Delete item if tombstone is newer than stored item
          const curItem = db.prepare(`SELECT updated_at FROM items WHERE id = ?`).get(id);
          if (curItem && toMs(ts) > toMs(String(curItem.updated_at || ''))) {
            db.prepare(`DELETE FROM items WHERE id = ?`).run(id);
          }
        }
      }
    }

    const candidates: AnyWorkspaceItem[] = [
      ...(Array.isArray(incoming.documents) ? incoming.documents : []),
      ...(Array.isArray(incoming.sheets) ? incoming.sheets : []),
      ...(Array.isArray(incoming.slides) ? incoming.slides : []),
      ...(Array.isArray(incoming.pdfs) ? incoming.pdfs : []),
    ];

    const upsertStmt = db.prepare(
      `INSERT OR REPLACE INTO items (id, type, title, updated_at, trashed, revision, data) VALUES (?, ?, ?, ?, ?, ?, ?)`
    );

    const memo = new Map<string, string>();
    for (const cand of candidates) {
      if (!cand?.id || !cand?.type) continue;
      const candMs = toMs(cand.updatedAt);
      const delMs = toMs(deletedIds[cand.id]);
      if (delMs > candMs) continue;

      const curRow = db.prepare(`SELECT updated_at FROM items WHERE id = ?`).get(cand.id);
      const curMs = curRow ? toMs(String(curRow.updated_at || '')) : -1;
      if (!curRow || candMs > curMs) {
        const compactCand = externalizeValueBlobs(db, cand, memo);
        upsertStmt.run(
          compactCand.id,
          compactCand.type,
          String(compactCand.title || 'Untitled'),
          compactCand.updatedAt || new Date().toISOString(),
          compactCand.trashed ? 1 : 0,
          rev,
          JSON.stringify(compactCand)
        );
      }
    }
  });

  return getDiskWorkspaceSnapshot();
}

export function replaceAllDiskItems(snapshot: Partial<CoreWorkspaceSnapshot>): CoreWorkspaceSnapshot {
  withTransaction((db) => {
    const rev = bumpRevision(db);
    db.prepare(`DELETE FROM items`).run();
    db.prepare(`DELETE FROM tombstones`).run();

    const tombStmt = db.prepare(`INSERT OR REPLACE INTO tombstones (id, deleted_at) VALUES (?, ?)`);
    for (const [id, ts] of Object.entries(snapshot.deletedIds || {})) {
      if (id && ts) tombStmt.run(id, ts);
    }

    const all: AnyWorkspaceItem[] = [
      ...(Array.isArray(snapshot.documents) ? snapshot.documents : []),
      ...(Array.isArray(snapshot.sheets) ? snapshot.sheets : []),
      ...(Array.isArray(snapshot.slides) ? snapshot.slides : []),
      ...(Array.isArray(snapshot.pdfs) ? snapshot.pdfs : []),
    ];
    const upsertStmt = db.prepare(
      `INSERT OR REPLACE INTO items (id, type, title, updated_at, trashed, revision, data) VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    for (const it of all) {
      if (!it?.id || !it?.type) continue;
      upsertStmt.run(
        it.id,
        it.type,
        String(it.title || 'Untitled'),
        it.updatedAt || new Date().toISOString(),
        it.trashed ? 1 : 0,
        rev,
        JSON.stringify(it)
      );
    }
  });

  return getDiskWorkspaceSnapshot();
}

export function saveConversations(
  scope: 'doc' | 'item' | 'general',
  scopeId: string,
  conversations: WorkspaceConversation[]
): number {
  return withTransaction((db) => {
    const rev = bumpRevision(db);
    const memo = new Map<string, string>();
    db.prepare(`DELETE FROM conversations WHERE scope = ? AND scope_id = ?`).run(scope, scopeId);
    const stmt = db.prepare(
      `INSERT OR REPLACE INTO conversations (id, scope, scope_id, updated_at, data) VALUES (?, ?, ?, ?, ?)`
    );
    for (let i = 0; i < conversations.length; i++) {
      const conv = conversations[i];
      if (!conv || typeof conv !== 'object') continue;
      const itemId = typeof conv.id === 'string' && conv.id ? conv.id : `entry-${i}`;
      const rowPk = `${scope}:${scopeId}:${itemId}`;
      const extConv = externalizeValueBlobs(db, conv, memo);
      stmt.run(
        rowPk,
        scope,
        scopeId,
        conv.updatedAt || new Date().toISOString(),
        JSON.stringify(extConv)
      );
    }
    return rev;
  });
}

export function saveCollections(updates: Record<string, unknown>): number {
  const now = new Date().toISOString();
  return withTransaction((db) => {
    const rev = bumpRevision(db);
    const memo = new Map<string, string>();
    const stmt = db.prepare(
      `INSERT OR REPLACE INTO collections (key, updated_at, data) VALUES (?, ?, ?)`
    );
    for (const [k, v] of Object.entries(updates)) {
      if (v === undefined) continue;
      const extCol = externalizeValueBlobs(db, v, memo);
      stmt.run(k, now, JSON.stringify(extCol));
    }
    return rev;
  });
}

export function patchSettings(
  incomingSettings: Record<string, unknown>,
  explicitSecrets?: {
    providerKeys?: Record<string, string>;
    clearProviders?: string[];
    cloudflare?: { apiToken?: string; accountId?: string };
    integrations?: Record<string, string>;
    clearIntegrations?: string[];
  }
): { revision: number; secretsSummary: RedactedSecretsSummary } {
  const sanitized = sanitizeSettingsAndPersistSecrets(incomingSettings, true);
  if (explicitSecrets?.providerKeys || explicitSecrets?.clearProviders?.length) {
    setProviderSecretsBatch(
      explicitSecrets.providerKeys || {},
      explicitSecrets.clearProviders || []
    );
  }
  if (explicitSecrets?.cloudflare) {
    setCloudflareSecret(
      explicitSecrets.cloudflare,
      Boolean(explicitSecrets.clearProviders?.includes('cloudflare'))
    );
  }
  if (explicitSecrets?.integrations || explicitSecrets?.clearIntegrations?.length) {
    setIntegrationSecretsBatch(
      explicitSecrets.integrations || {},
      explicitSecrets.clearIntegrations || []
    );
  }

  const now = new Date().toISOString();
  const revision = withTransaction((db) => {
    const rev = bumpRevision(db);
    const stmt = db.prepare(
      `INSERT OR REPLACE INTO settings (key, updated_at, data) VALUES (?, ?, ?)`
    );
    for (const [k, v] of Object.entries(sanitized)) {
      if (v === undefined) continue;
      stmt.run(k, now, JSON.stringify(v));
    }
    return rev;
  });

  return {
    revision,
    secretsSummary: getRedactedSecretsSummary(),
  };
}

export function getAuthoritativeState(): AuthoritativeWorkspaceState {
  const db = getDb();
  const itemsSnapshot = getDiskWorkspaceSnapshot();

  const migratedRow = db.prepare(`SELECT value FROM meta WHERE key = 'browser_migrated_at'`).get();
  const browserMigratedAt = typeof migratedRow?.value === 'string' ? migratedRow.value : null;

  const convRows = db.prepare(`SELECT scope, scope_id, data FROM conversations ORDER BY updated_at DESC`).all();
  const documentConversations: Record<string, WorkspaceConversation[]> = {};
  const itemConversations: Record<string, WorkspaceConversation[]> = {};
  const generalConversations: WorkspaceConversation[] = [];

  for (const r of convRows) {
    const conv = parseJsonSafe<WorkspaceConversation | null>(r.data, null);
    if (!conv) continue;
    if (r.scope === 'general') {
      generalConversations.push(conv);
    } else if (r.scope === 'doc') {
      const sid = String(r.scope_id || '');
      if (!documentConversations[sid]) documentConversations[sid] = [];
      documentConversations[sid].push(conv);
    } else if (r.scope === 'item') {
      const sid = String(r.scope_id || '');
      if (!itemConversations[sid]) itemConversations[sid] = [];
      itemConversations[sid].push(conv);
    }
  }

  const colRows = db.prepare(`SELECT key, data FROM collections`).all();
  const collectionsMap: Record<string, unknown> = {};
  for (const r of colRows) {
    if (typeof r.key === 'string') {
      collectionsMap[r.key] = parseJsonSafe(r.data, undefined);
    }
  }

  const settingRows = db.prepare(`SELECT key, data FROM settings`).all();
  const settings: Record<string, unknown> = {};
  for (const r of settingRows) {
    if (typeof r.key === 'string') {
      settings[r.key] = parseJsonSafe(r.data, undefined);
    }
  }

  const secretsSummary = getRedactedSecretsSummary();

  // Inject masked indicators (never raw secrets!) into providers/integrations metadata
  if (Array.isArray(settings.providers)) {
    settings.providers = (settings.providers as ProviderConfig[]).map((p) => ({
      ...p,
      apiKey: secretsSummary.providerHasKey[p.id]
        ? secretsSummary.providerMasked[p.id] || maskCommaSeparatedSecrets('stored')
        : '',
    }));
  } else if (settings.providers && typeof settings.providers === 'object') {
    const outProviders: Record<string, ProviderConfig> = {};
    for (const [pid, cfg] of Object.entries(settings.providers as Record<string, ProviderConfig>)) {
      if (!cfg || typeof cfg !== 'object') continue;
      const hasSecret = Boolean(secretsSummary.providerHasKey[pid]);
      outProviders[pid] = {
        ...cfg,
        ...(hasSecret && cfg.isAdded === undefined ? { isAdded: true } : {}),
        apiKey: hasSecret
          ? secretsSummary.providerMasked[pid] || maskSecret('stored')
          : '',
      };
    }
    settings.providers = outProviders;
  }

  if (settings.integrations && typeof settings.integrations === 'object') {
    const outInt: Record<string, Record<string, unknown>> = {};
    for (const [id, entry] of Object.entries(settings.integrations as Record<string, Record<string, unknown>>)) {
      if (!entry || typeof entry !== 'object') continue;
      outInt[id] = {
        ...entry,
        workspaceUrl: secretsSummary.integrationHasSecret[id]
          ? secretsSummary.integrationMasked[id] || maskSecret('stored')
          : undefined,
      };
    }
    settings.integrations = outInt;
  }

  if (settings.cloudflareConfig && typeof settings.cloudflareConfig === 'object') {
    const cf = settings.cloudflareConfig as Record<string, unknown>;
    settings.cloudflareConfig = {
      ...cf,
      accountId: secretsSummary.cloudflareAccountId || cf.accountId || '',
      apiToken: secretsSummary.cloudflareHasToken
        ? secretsSummary.cloudflareTokenMasked || maskSecret('stored')
        : '',
    };
  } else if (secretsSummary.cloudflareHasToken || secretsSummary.cloudflareAccountId) {
    settings.cloudflareConfig = {
      accountId: secretsSummary.cloudflareAccountId || '',
      apiToken: secretsSummary.cloudflareHasToken
        ? secretsSummary.cloudflareTokenMasked || maskSecret('stored')
        : '',
      selectedModel: '',
    };
  }

  settings.apiKeys = {
    openai: secretsSummary.providerMasked.openai || '',
    anthropic: secretsSummary.providerMasked.anthropic || '',
    gemini: secretsSummary.providerMasked.gemini || '',
    groq: secretsSummary.providerMasked.groq || '',
    ollamaUrl: typeof (settings.apiKeys as Record<string, unknown> | undefined)?.ollamaUrl === 'string'
      ? (settings.apiKeys as Record<string, string>).ollamaUrl
      : 'http://localhost:11434',
  };

  return {
    revision: itemsSnapshot.revision,
    browserMigratedAt,
    items: {
      documents: itemsSnapshot.documents,
      sheets: itemsSnapshot.sheets,
      slides: itemsSnapshot.slides,
      pdfs: itemsSnapshot.pdfs,
    },
    deletedIds: itemsSnapshot.deletedIds,
    conversations: {
      documentConversations,
      itemConversations,
      generalConversations,
    },
    collections: {
      projects: Array.isArray(collectionsMap.projects) ? collectionsMap.projects : [],
      sources: Array.isArray(collectionsMap.sources) ? collectionsMap.sources : [],
      notifications: Array.isArray(collectionsMap.notifications) ? collectionsMap.notifications : [],
      documentSources:
        collectionsMap.documentSources && typeof collectionsMap.documentSources === 'object'
          ? (collectionsMap.documentSources as Record<string, unknown[]>)
          : {},
      itemSources:
        collectionsMap.itemSources && typeof collectionsMap.itemSources === 'object'
          ? (collectionsMap.itemSources as Record<string, unknown[]>)
          : {},
    },
    settings,
    secretsSummary,
  };
}

/**
 * Safely migrates legacy browser IndexedDB state once, writing backups first
 * and merging items by timestamp + tombstones so newer server data is never overwritten.
 */
export function migrateFromBrowserState(params: {
  browserState: Record<string, unknown>;
  deletedIds?: Record<string, string>;
}): AuthoritativeWorkspaceState {
  const backupsDir = ensureDirExists(getBackupsDir());
  const currentServer = getAuthoritativeState();
  const ts = Date.now();

  try {
    fs.writeFileSync(
      /*turbopackIgnore: true*/ path.join(backupsDir, `pre-migration-server-${ts}.bak.json`),
      JSON.stringify({ revision: currentServer.revision, items: currentServer.items, deletedIds: currentServer.deletedIds }),
      'utf8'
    );
    const legacyPath = getLegacyWorkspaceFilePath();
    if (fs.existsSync(/*turbopackIgnore: true*/ legacyPath)) {
      fs.copyFileSync(
        /*turbopackIgnore: true*/ legacyPath,
        /*turbopackIgnore: true*/ path.join(backupsDir, `pre-migration-items-${ts}.bak.json`)
      );
    }
  } catch (err) {
    console.warn('[DOCIUM Core] Pre-migration backup warning:', err);
  }

  const bs = params.browserState || {};
  mergeExternalSnapshot({
    deletedIds: params.deletedIds,
    documents: Array.isArray(bs.documents) ? (bs.documents as DocumentItem[]) : [],
    sheets: Array.isArray(bs.sheets) ? (bs.sheets as SpreadsheetItem[]) : [],
    slides: Array.isArray(bs.slides) ? (bs.slides as PresentationItem[]) : [],
    pdfs: Array.isArray(bs.pdfs) ? (bs.pdfs as PdfItem[]) : [],
  });

  // Merge conversations cleanly without overwriting newer server threads
  withTransaction((db) => {
    const stmt = db.prepare(
      `INSERT OR REPLACE INTO conversations (id, scope, scope_id, updated_at, data) VALUES (?, ?, ?, ?, ?)`
    );

    const mergeConv = (scope: 'doc' | 'item' | 'general', scopeId: string, conv: WorkspaceConversation) => {
      if (!conv?.id) return;
      const existing = db.prepare(`SELECT updated_at FROM conversations WHERE id = ?`).get(conv.id);
      const existingMs = existing ? toMs(String(existing.updated_at || '')) : -1;
      const incomingMs = toMs(conv.updatedAt);
      if (!existing || incomingMs > existingMs) {
        stmt.run(conv.id, scope, scopeId, conv.updatedAt || new Date().toISOString(), JSON.stringify(conv));
      }
    };

    if (Array.isArray(bs.generalConversations)) {
      for (const c of bs.generalConversations as WorkspaceConversation[]) {
        mergeConv('general', 'general', c);
      }
    }
    if (bs.documentConversations && typeof bs.documentConversations === 'object') {
      for (const [docId, list] of Object.entries(bs.documentConversations as Record<string, WorkspaceConversation[]>)) {
        if (!Array.isArray(list)) continue;
        for (const c of list) mergeConv('doc', docId, c);
      }
    }
    if (bs.itemConversations && typeof bs.itemConversations === 'object') {
      for (const [itemId, list] of Object.entries(bs.itemConversations as Record<string, WorkspaceConversation[]>)) {
        if (!Array.isArray(list)) continue;
        for (const c of list) mergeConv('item', itemId, c);
      }
    }

    // Populate collections if server collections are currently empty
    const colKeys = ['projects', 'sources', 'notifications', 'documentSources', 'itemSources'] as const;
    for (const k of colKeys) {
      const val = bs[k];
      if (val === undefined) continue;
      const existing = db.prepare(`SELECT data FROM collections WHERE key = ?`).get(k);
      const hasExistingData =
        existing &&
        typeof existing.data === 'string' &&
        existing.data !== '[]' &&
        existing.data !== '{}';
      if (!hasExistingData) {
        db.prepare(`INSERT OR REPLACE INTO collections (key, updated_at, data) VALUES (?, ?, ?)`).run(
          k,
          new Date().toISOString(),
          JSON.stringify(val)
        );
      }
    }

    db.prepare(`INSERT OR REPLACE INTO meta (key, value) VALUES ('browser_migrated_at', ?)`).run(
      new Date().toISOString()
    );
    bumpRevision(db);
  });

  // Extract settings & secrets (secrets go into DPAPI store, never SQLite!)
  const settingKeys = [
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
  ];
  const incomingSettings: Record<string, unknown> = {};
  for (const k of settingKeys) {
    if (k in bs && bs[k] !== undefined) incomingSettings[k] = bs[k];
  }
  const cleanSettings = sanitizeSettingsAndPersistSecrets(incomingSettings, true);
  withTransaction((db) => {
    const now = new Date().toISOString();
    const stmt = db.prepare(`INSERT OR IGNORE INTO settings (key, updated_at, data) VALUES (?, ?, ?)`);
    for (const [k, v] of Object.entries(cleanSettings)) {
      if (v === undefined) continue;
      stmt.run(k, now, JSON.stringify(v));
    }
  });

  return getAuthoritativeState();
}

export function saveBinaryAsset(bytes: Buffer, mime = 'application/octet-stream'): {
  id: string;
  ext: string;
  size: number;
  url: string;
} {
  return withTransaction((db) => saveBinaryAssetWithDb(db, bytes, mime));
}

export function readBinaryAsset(assetId: string): {
  bytes: Buffer;
  mime: string;
  ext: string;
} | null {
  if (!/^[a-zA-Z0-9_-]+$/.test(assetId)) return null;
  const db = getDb();
  const row = db.prepare(`SELECT mime, ext FROM assets WHERE id = ?`).get(assetId);
  if (!row) return null;
  const mime = String(row.mime || 'application/octet-stream');
  const ext = String(row.ext || 'bin');
  const filePath = path.join(/*turbopackIgnore: true*/ getAssetsDir(), `${assetId}.${ext}`);
  if (!fs.existsSync(/*turbopackIgnore: true*/ filePath)) return null;
  return {
    bytes: fs.readFileSync(/*turbopackIgnore: true*/ filePath),
    mime,
    ext,
  };
}

export function createFullBackupFile(): string {
  const backupsDir = ensureDirExists(getBackupsDir());
  const state = getAuthoritativeState();
  const outPath = path.join(/*turbopackIgnore: true*/ backupsDir, `docium-backup-${Date.now()}.json`);
  // secretsSummary is already redacted (never contains raw API keys)
  fs.writeFileSync(/*turbopackIgnore: true*/ outPath, JSON.stringify(state, null, 2), 'utf8');
  return outPath;
}
