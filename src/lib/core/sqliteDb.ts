import fs from 'node:fs';
import path from 'node:path';
import {
  ensureDirExists,
  getBackupsDir,
  getLegacyWorkspaceFilePath,
  getSqliteDbPath,
  getStorageRootDir,
} from './storagePaths';

export interface SqliteStatementLike {
  run: (...params: unknown[]) => { changes?: number | bigint; lastInsertRowid?: number | bigint };
  get: (...params: unknown[]) => Record<string, unknown> | undefined;
  all: (...params: unknown[]) => Record<string, unknown>[];
}

export interface SqliteDatabaseLike {
  exec: (sql: string) => void;
  prepare: (sql: string) => SqliteStatementLike;
  close: () => void;
}

type SqliteModule = {
  DatabaseSync: new (path: string) => SqliteDatabaseLike;
};

const DB_CACHE_KEY = '__dociumSqliteDbInstance__';
const DB_PATH_CACHE_KEY = '__dociumSqliteDbPath__';

function sleepSync(ms: number): void {
  if (ms <= 0) return;
  try {
    const sab = new SharedArrayBuffer(4);
    const view = new Int32Array(sab);
    Atomics.wait(view, 0, 0, ms);
  } catch {
    const until = Date.now() + ms;
    while (Date.now() < until) {
      // fallback busy-wait only if Atomics.wait is restricted
    }
  }
}

function isTransientLockError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('database is locked') ||
    msg.includes('database table is locked') ||
    msg.includes('sqlite_busy') ||
    msg.includes('ebusy') ||
    msg.includes('resource busy')
  );
}

function isCorruptionError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('sqlite_corrupt') ||
    msg.includes('sqlite_notadb') ||
    msg.includes('file is not a database') ||
    msg.includes('database disk image is malformed')
  );
}

function loadNodeSqlite(): SqliteModule {
  const proc = process as unknown as {
    getBuiltinModule?: (id: string) => SqliteModule | undefined;
    versions?: { node?: string };
  };
  if (typeof proc.getBuiltinModule === 'function') {
    const mod = proc.getBuiltinModule('node:sqlite');
    if (mod?.DatabaseSync) return mod;
  }
  try {
    const req = Function('return require')() as (id: string) => SqliteModule;
    const mod = req('node:sqlite');
    if (mod?.DatabaseSync) return mod;
  } catch {
    // Throw clear version-specific diagnostic below
  }
  const nodeVer = proc.versions?.node || 'unknown';
  throw new Error(
    `Built-in node:sqlite module is unavailable in Node.js v${nodeVer}. Docium requires Node.js >= 22.13.0.`
  );
}

function initSchema(db: SqliteDatabaseLike): void {
  // Always configure busy_timeout BEFORE switching journal modes or running DDL
  db.exec('PRAGMA busy_timeout = 8000;');
  try {
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA synchronous = NORMAL;');
  } catch {
    // Fallback cleanly for filesystems/AV-synced folders that block WAL/shm mmap sidecars
    try {
      db.exec('PRAGMA journal_mode = TRUNCATE;');
    } catch {
      try {
        db.exec('PRAGMA journal_mode = DELETE;');
      } catch {
        // Proceed with default journal mode
      }
    }
  }

  db.exec(`

    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS items (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      trashed INTEGER NOT NULL DEFAULT 0,
      revision INTEGER NOT NULL DEFAULT 1,
      data TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_items_type_updated ON items(type, updated_at DESC);

    CREATE TABLE IF NOT EXISTS tombstones (
      id TEXT PRIMARY KEY,
      deleted_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      scope TEXT NOT NULL,
      scope_id TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      data TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_conv_scope ON conversations(scope, scope_id);

    CREATE TABLE IF NOT EXISTS collections (
      key TEXT PRIMARY KEY,
      updated_at TEXT NOT NULL,
      data TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      updated_at TEXT NOT NULL,
      data TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS assets (
      id TEXT PRIMARY KEY,
      mime TEXT NOT NULL,
      ext TEXT NOT NULL,
      size INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  db.prepare(`INSERT OR IGNORE INTO meta (key, value) VALUES ('schema_version', '1')`).run();
  db.prepare(`INSERT OR IGNORE INTO meta (key, value) VALUES ('revision', '1')`).run();
  try {
    db.exec('PRAGMA wal_checkpoint(PASSIVE);');
  } catch {
    // Non-fatal WAL checkpoint on open
  }
}

function importLegacyItemsJsonIfNeeded(db: SqliteDatabaseLike): void {
  const migrated = db.prepare(`SELECT value FROM meta WHERE key = 'legacy_items_imported'`).get();
  if (migrated) return;

  const countRow = db.prepare(`SELECT COUNT(*) AS cnt FROM items`).get();
  const existingCount = Number(countRow?.cnt || 0);
  const legacyPath = getLegacyWorkspaceFilePath();

  if (existingCount > 0 || !fs.existsSync(/*turbopackIgnore: true*/ legacyPath)) {
    db.prepare(`INSERT OR REPLACE INTO meta (key, value) VALUES ('legacy_items_imported', '1')`).run();
    return;
  }

  try {
    const raw = fs.readFileSync(/*turbopackIgnore: true*/ legacyPath, 'utf8');
    if (!raw.trim()) {
      db.prepare(`INSERT OR REPLACE INTO meta (key, value) VALUES ('legacy_items_imported', '1')`).run();
      return;
    }

    const parsed = JSON.parse(raw) as {
      deletedIds?: Record<string, string>;
      documents?: Array<Record<string, unknown>>;
      sheets?: Array<Record<string, unknown>>;
      slides?: Array<Record<string, unknown>>;
      pdfs?: Array<Record<string, unknown>>;
    };

    const allItems = [
      ...(Array.isArray(parsed.documents) ? parsed.documents : []),
      ...(Array.isArray(parsed.sheets) ? parsed.sheets : []),
      ...(Array.isArray(parsed.slides) ? parsed.slides : []),
      ...(Array.isArray(parsed.pdfs) ? parsed.pdfs : []),
    ];

    if (allItems.length > 0 || Object.keys(parsed.deletedIds || {}).length > 0) {
      const backupsDir = ensureDirExists(getBackupsDir());
      fs.copyFileSync(
        /*turbopackIgnore: true*/ legacyPath,
        /*turbopackIgnore: true*/ path.join(backupsDir, `legacy-items-${Date.now()}.bak.json`)
      );

      db.exec('BEGIN IMMEDIATE');
      try {
        const upsertItemStmt = db.prepare(
          `INSERT OR REPLACE INTO items (id, type, title, updated_at, trashed, revision, data) VALUES (?, ?, ?, ?, ?, ?, ?)`
        );
        for (const it of allItems) {
          if (!it || typeof it.id !== 'string' || typeof it.type !== 'string') continue;
          upsertItemStmt.run(
            it.id,
            it.type,
            String(it.title || 'Untitled'),
            String(it.updatedAt || new Date().toISOString()),
            it.trashed ? 1 : 0,
            1,
            JSON.stringify(it)
          );
        }

        const tombstoneStmt = db.prepare(
          `INSERT OR REPLACE INTO tombstones (id, deleted_at) VALUES (?, ?)`
        );
        for (const [id, ts] of Object.entries(parsed.deletedIds || {})) {
          if (id && ts) tombstoneStmt.run(id, ts);
        }
        db.prepare(`INSERT OR REPLACE INTO meta (key, value) VALUES ('legacy_items_imported', '1')`).run();
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    } else {
      db.prepare(`INSERT OR REPLACE INTO meta (key, value) VALUES ('legacy_items_imported', '1')`).run();
    }
  } catch (err) {
    console.warn('[DOCIUM SQLite] Legacy items.json import warning:', err);
  }
}

function quarantineCorruptDbFiles(targetPath: string): void {
  try {
    const backupDir = ensureDirExists(path.join(/*turbopackIgnore: true*/ getBackupsDir(), `corrupt-db-${Date.now()}`));
    for (const suffix of ['', '-wal', '-shm', '-journal']) {
      const candidate = `${targetPath}${suffix}`;
      if (fs.existsSync(/*turbopackIgnore: true*/ candidate)) {
        const dest = path.join(/*turbopackIgnore: true*/ backupDir, path.basename(candidate));
        try {
          fs.renameSync(/*turbopackIgnore: true*/ candidate, /*turbopackIgnore: true*/ dest);
        } catch {
          try {
            fs.copyFileSync(/*turbopackIgnore: true*/ candidate, /*turbopackIgnore: true*/ dest);
            fs.unlinkSync(/*turbopackIgnore: true*/ candidate);
          } catch {
            // ignore
          }
        }
      }
    }
  } catch {
    // ignore quarantine errors
  }
}

export function getDb(): SqliteDatabaseLike {
  const targetPath = getSqliteDbPath();
  const g = globalThis as unknown as Record<string, unknown>;
  const existingDb = g[DB_CACHE_KEY] as SqliteDatabaseLike | undefined;
  const existingPath = g[DB_PATH_CACHE_KEY] as string | undefined;

  if (existingDb && existingPath === targetPath && fs.existsSync(/*turbopackIgnore: true*/ targetPath)) {
    return existingDb;
  }

  if (existingDb) {
    try {
      existingDb.close();
    } catch {
      // ignore close errors
    }
  }

  ensureDirExists(getStorageRootDir());
  const { DatabaseSync } = loadNodeSqlite();

  let lastErr: unknown = null;
  let corruptQuarantined = false;
  for (let attempt = 0; attempt < 6; attempt++) {
    let db: SqliteDatabaseLike | null = null;
    try {
      db = new DatabaseSync(targetPath);
      initSchema(db);
      importLegacyItemsJsonIfNeeded(db);
      g[DB_CACHE_KEY] = db;
      g[DB_PATH_CACHE_KEY] = targetPath;
      return db;
    } catch (err) {
      lastErr = err;
      if (db) {
        try {
          db.close();
        } catch {
          // ignore
        }
      }
      if (!corruptQuarantined && isCorruptionError(err)) {
        corruptQuarantined = true;
        console.warn('[DOCIUM SQLite] Corrupt database/WAL detected; quarantining and reinitializing cleanly:', err);
        quarantineCorruptDbFiles(targetPath);
        continue;
      }
      if (isTransientLockError(err) && attempt < 5) {
        sleepSync(120 * (attempt + 1));
        continue;
      }
      throw err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr || 'Unable to initialize SQLite database'));
}

export function closeDbForTests(): void {
  const g = globalThis as unknown as Record<string, unknown>;
  const existingDb = g[DB_CACHE_KEY] as SqliteDatabaseLike | undefined;
  if (existingDb) {
    try {
      existingDb.close();
    } catch {
      // ignore
    }
  }
  delete g[DB_CACHE_KEY];
  delete g[DB_PATH_CACHE_KEY];
}

export function withTransaction<T>(fn: (db: SqliteDatabaseLike) => T): T {
  const db = getDb();
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn(db);
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback error
    }
    throw err;
  }
}

export function getCurrentRevision(db = getDb()): number {
  const row = db.prepare(`SELECT value FROM meta WHERE key = 'revision'`).get();
  return Number(row?.value || 1) || 1;
}

export function bumpRevision(db: SqliteDatabaseLike): number {
  const next = getCurrentRevision(db) + 1;
  db.prepare(`INSERT OR REPLACE INTO meta (key, value) VALUES ('revision', ?)`).run(String(next));
  return next;
}

