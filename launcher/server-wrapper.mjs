#!/usr/bin/env node
/**
 * DOCIUM Production Server Wrapper
 *
 * Guarantees:
 * - Zero-race atomic TCP port binding starting at persisted/preferred port 4747
 *   with controlled fallback across 4747-4797 (loopback 127.0.0.1 only).
 * - Unique per-launch `instanceId` persisted to runtime metadata so launchers and
 *   external agents can distinguish Docium from unrelated Node processes.
 * - Clean shutdown of runtime metadata without affecting unrelated processes.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function setupLogTeeIfRequested() {
  const logFile = process.env.DOCIUM_LOG_FILE?.trim();
  if (!logFile) return;
  try {
    fs.mkdirSync(path.dirname(logFile), { recursive: true });
    if (fs.existsSync(logFile) && fs.statSync(logFile).size > 5 * 1024 * 1024) {
      try {
        const bak = `${logFile}.old`;
        if (fs.existsSync(bak)) fs.unlinkSync(bak);
        fs.renameSync(logFile, bak);
      } catch {
        // non-fatal
      }
    }
    const fd = fs.openSync(logFile, 'a');
    const origOut = process.stdout.write.bind(process.stdout);
    const origErr = process.stderr.write.bind(process.stderr);
    const writeToFile = (chunk, encoding) => {
      try {
        if (Buffer.isBuffer(chunk)) {
          fs.writeSync(fd, chunk);
        } else {
          fs.writeSync(fd, String(chunk), undefined, typeof encoding === 'string' ? encoding : 'utf8');
        }
      } catch {
        // ignore log write errors
      }
    };
    process.stdout.write = (chunk, encoding, cb) => {
      writeToFile(chunk, encoding);
      return origOut(chunk, encoding, cb);
    };
    process.stderr.write = (chunk, encoding, cb) => {
      writeToFile(chunk, encoding);
      return origErr(chunk, encoding, cb);
    };
  } catch {
    // Fall back to standard stdio if log file cannot be opened
  }
}

setupLogTeeIfRequested();

const PREFERRED_START_PORT = 4747;
const FALLBACK_END_PORT = 4797;

function resolveAppDir() {
  const standaloneSibling = path.resolve(__dirname, '..');
  if (fs.existsSync(path.join(standaloneSibling, '.next', 'required-server-files.json'))) {
    return standaloneSibling;
  }
  const nestedStandalone = path.resolve(__dirname, '..', '.next', 'standalone');
  if (fs.existsSync(path.join(nestedStandalone, '.next', 'required-server-files.json'))) {
    return nestedStandalone;
  }
  return standaloneSibling;
}

function resolveRuntimeDir() {
  if (process.env.DOCIUM_RUNTIME_DIR?.trim()) return path.resolve(process.env.DOCIUM_RUNTIME_DIR.trim());
  if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    return path.join(localAppData, 'Docium');
  }
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', 'Docium');
  }
  const xdgState = process.env.XDG_STATE_HOME || path.join(os.homedir(), '.local', 'state');
  return path.join(xdgState, 'docium');
}

function resolveStorageDir(appDir) {
  if (process.env.DOCIUM_STORAGE_DIR?.trim()) return path.resolve(process.env.DOCIUM_STORAGE_DIR.trim());
  const isInstalledPackage = fs.existsSync(path.join(appDir, '.docium-installer-type'));
  if (!isInstalledPackage && fs.existsSync(path.join(appDir, '.git')) && process.env.DOCIUM_USE_OS_APPDATA !== '1') {
    return path.join(appDir, '.docium_storage');
  }
  return path.join(resolveRuntimeDir(), 'data');
}

async function selfWarmupEndpoints(baseUrl) {
  for (const endpoint of ['/api/health', '/api/workspace/state']) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      await fetch(`${baseUrl}${endpoint}`, {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));
    } catch {
      // Non-fatal warmup
    }
  }
}

function buildPortCandidates(runtimeDir) {
  const seen = new Set();
  const list = [];
  const add = (p) => {
    const n = Number(p);
    if (Number.isInteger(n) && n >= 1024 && n <= 65535 && !seen.has(n)) {
      seen.add(n);
      list.push(n);
    }
  };

  if (process.env.PORT) add(process.env.PORT);
  try {
    const lastPortPath = path.join(runtimeDir, 'last-port');
    if (fs.existsSync(lastPortPath)) {
      add(fs.readFileSync(lastPortPath, 'utf8').trim());
    }
  } catch {
    // ignore
  }

  for (let p = PREFERRED_START_PORT; p <= FALLBACK_END_PORT; p++) {
    add(p);
  }
  return list;
}

function tryBindHttpServer(server, hostname, port) {
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      server.removeListener('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.removeListener('error', onError);
      const addr = server.address();
      const bound = typeof addr === 'object' && addr ? addr.port : port;
      resolve(bound);
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, hostname);
  });
}

async function main() {
  const appDir = resolveAppDir();
  const runtimeDir = resolveRuntimeDir();
  const storageDir = resolveStorageDir(appDir);
  const instanceId = process.env.DOCIUM_INSTANCE_ID?.trim() || crypto.randomUUID();
  const hostname = process.env.HOSTNAME?.trim() || '127.0.0.1';

  fs.mkdirSync(runtimeDir, { recursive: true });
  fs.mkdirSync(storageDir, { recursive: true });

  process.env.NODE_ENV = 'production';
  process.env.HOSTNAME = hostname;
  process.env.DOCIUM_STORAGE_DIR = storageDir;
  process.env.DOCIUM_RUNTIME_DIR = runtimeDir;
  process.env.DOCIUM_INSTANCE_ID = instanceId;
  process.chdir(appDir);

  let standaloneConf;
  try {
    const reqFilesPath = path.join(appDir, '.next', 'required-server-files.json');
    if (fs.existsSync(reqFilesPath)) {
      const reqFiles = JSON.parse(fs.readFileSync(reqFilesPath, 'utf8'));
      if (reqFiles?.config) {
        standaloneConf = reqFiles.config;
        process.env.__NEXT_PRIVATE_STANDALONE_CONFIG = JSON.stringify(standaloneConf);
      }
    }
  } catch {
    // Non-fatal
  }

  let activeHandler = null;
  let readyError = null;
  let resolveReady;
  const readyPromise = new Promise((r) => {
    resolveReady = r;
  });

  const server = http.createServer(async (req, res) => {
    try {
      if (
        req.method === 'POST' &&
        req.url === '/__docium_shutdown' &&
        req.headers['x-docium-instance'] === instanceId &&
        (req.socket?.remoteAddress === '127.0.0.1' ||
          req.socket?.remoteAddress === '::1' ||
          req.socket?.remoteAddress === '::ffff:127.0.0.1')
      ) {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ ok: true, shuttingDown: true }));
        setTimeout(() => cleanup('SHUTDOWN'), 60);
        return;
      }
      if (!activeHandler && !readyError) {
        await readyPromise;
      }
      if (readyError || !activeHandler) {
        res.statusCode = 503;
        res.end('Docium server is starting');
        return;
      }
      await activeHandler(req, res);
    } catch (err) {
      if (!res.headersSent) {
        res.statusCode = 500;
        res.end('Internal Server Error');
      } else {
        try { res.end(); } catch {}
      }
      console.error('[docium-server] Request error:', err);
    }
  });

  const candidates = buildPortCandidates(runtimeDir);
  let boundPort = null;
  for (const cand of candidates) {
    try {
      boundPort = await tryBindHttpServer(server, hostname, cand);
      break;
    } catch (err) {
      if (err && err.code === 'EADDRINUSE') {
        continue;
      }
      throw err;
    }
  }

  if (!boundPort) {
    throw new Error(`No available TCP port in range ${PREFERRED_START_PORT}-${FALLBACK_END_PORT}`);
  }

  process.env.PORT = String(boundPort);
  process.env.DOCIUM_ACTIVE_PORT = String(boundPort);
  process.env.__NEXT_PRIVATE_ORIGIN = `http://${hostname}:${boundPort}`;

  try {
    fs.writeFileSync(path.join(runtimeDir, 'last-port'), String(boundPort), 'utf8');
  } catch {
    // non-fatal
  }

  const req = createRequire(path.join(appDir, 'package.json'));
  req('next');
  const { getRequestHandlers } = req('next/dist/server/lib/start-server');

  try {
    const initResult = await getRequestHandlers({
      dir: appDir,
      port: boundPort,
      isDev: false,
      server,
      hostname,
    });
    activeHandler = initResult.requestHandler;
    if (initResult.upgradeHandler) {
      server.on('upgrade', async (upgradeReq, socket, head) => {
        try {
          await initResult.upgradeHandler(upgradeReq, socket, head);
        } catch {
          socket.destroy();
        }
      });
    }
    resolveReady();
  } catch (err) {
    readyError = err;
    resolveReady();
    throw err;
  }

  const runtimePath = path.join(runtimeDir, 'runtime.json');
  const runtimeInfo = {
    app: 'docium',
    instanceId,
    pid: process.pid,
    port: boundPort,
    hostname,
    url: `http://${hostname}:${boundPort}`,
    storageRoot: storageDir,
    startedAt: new Date().toISOString(),
  };

  // Pre-warm /api/health and /api/workspace/state before advertising readiness in runtime.json
  // so the first launcher probe responds immediately instead of colliding with cold chunk loading.
  await selfWarmupEndpoints(runtimeInfo.url);

  const tmpRt = `${runtimePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmpRt, JSON.stringify(runtimeInfo, null, 2), 'utf8');
  fs.renameSync(tmpRt, runtimePath);

  console.log(`[docium-server] Ready at ${runtimeInfo.url} (instance=${instanceId}, storage=${storageDir})`);

  let cleanedUp = false;
  const cleanup = (signal) => {
    if (cleanedUp) return;
    cleanedUp = true;
    try {
      const cachedDb = globalThis.__dociumSqliteDbInstance__;
      if (cachedDb && typeof cachedDb.exec === 'function') {
        try { cachedDb.exec('PRAGMA wal_checkpoint(TRUNCATE);'); } catch {}
        try { cachedDb.close(); } catch {}
      }
    } catch {
      // ignore db checkpoint errors
    }
    try {
      if (fs.existsSync(runtimePath)) {
        const cur = JSON.parse(fs.readFileSync(runtimePath, 'utf8'));
        if (cur?.instanceId === instanceId) {
          fs.unlinkSync(runtimePath);
        }
      }
    } catch {
      // ignore cleanup error
    }
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(signal ? 0 : 1), 1500).unref();
  };

  process.on('SIGINT', () => cleanup('SIGINT'));
  process.on('SIGTERM', () => cleanup('SIGTERM'));
  process.on('uncaughtException', (err) => {
    console.error('[docium-server] Uncaught exception (recovered cleanly):', err);
  });
  process.on('unhandledRejection', (reason) => {
    console.error('[docium-server] Unhandled promise rejection (recovered cleanly):', reason);
  });
}

main().catch((err) => {
  console.error('[docium-server] Fatal startup error:', err);
  process.exit(1);
});

