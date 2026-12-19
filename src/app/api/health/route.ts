import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { connection, NextRequest, NextResponse } from 'next/server';
import { getCurrentRevision } from '@/lib/core/sqliteDb';
import { getStorageRootDir } from '@/lib/core/storagePaths';

const INSTANCE_KEY = '__dociumServerInstanceId__';
const STARTED_AT_KEY = '__dociumServerStartedAt__';
let cachedAppVersion: string | null = null;

function getAppVersion(): string {
  if (cachedAppVersion) return cachedAppVersion;
  try {
    const pkgPath = path.join(process.cwd(), 'package.json');
    if (fs.existsSync(pkgPath)) {
      const parsed = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version?: unknown };
      if (typeof parsed.version === 'string' && parsed.version.trim()) {
        cachedAppVersion = parsed.version.trim();
        return cachedAppVersion;
      }
    }
  } catch {
    // fallback below
  }
  cachedAppVersion = '0.1.0';
  return cachedAppVersion;
}

function getInstanceIdentity(): { instanceId: string; startedAt: string } {
  const g = globalThis as unknown as Record<string, string | undefined>;
  if (!g[INSTANCE_KEY]) {
    g[INSTANCE_KEY] = process.env.DOCIUM_INSTANCE_ID?.trim() || crypto.randomUUID();
  }
  if (!g[STARTED_AT_KEY]) {
    g[STARTED_AT_KEY] = new Date().toISOString();
  }
  return {
    instanceId: g[INSTANCE_KEY]!,
    startedAt: g[STARTED_AT_KEY]!,
  };
}

export async function GET(req: NextRequest) {
  await connection();
  const reqHost = req.headers.get('host') || '';
  const { instanceId, startedAt } = getInstanceIdentity();
  try {
    const revision = getCurrentRevision();
    return NextResponse.json({
      ok: true,
      app: 'docium',
      version: getAppVersion(),
      instanceId,
      pid: process.pid,
      port: Number(process.env.DOCIUM_ACTIVE_PORT || process.env.PORT || 3000),
      host: reqHost,
      startedAt,
      storageRoot: getStorageRootDir(),
      storageOk: true,
      revision,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        app: 'docium',
        version: getAppVersion(),
        instanceId,
        pid: process.pid,
        port: Number(process.env.DOCIUM_ACTIVE_PORT || process.env.PORT || 3000),
        host: reqHost,
        startedAt,
        storageRoot: getStorageRootDir(),
        storageOk: false,
        error: err instanceof Error ? err.message : 'Health check failed',
      },
      { status: 500 }
    );
  }
}

