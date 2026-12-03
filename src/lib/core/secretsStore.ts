/**
 * DOCIUM Encrypted Secrets Store
 *
 * Isolates sensitive API keys, tokens, and integration secrets from ordinary
 * workspace SQLite/JSON storage so they are never exposed in backups, exports,
 * Library search, MCP read tools, or logs.
 *
 * - Windows: Encrypts the JSON payload using Win32 DPAPI (`ProtectedData` with
 *   `DataProtectionScope.CurrentUser`) via built-in .NET Framework PowerShell.
 * - macOS / Linux: Encrypts with AES-256-GCM backed by a local 0600 key file.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import {
  ensureDirExists,
  getSecretsFilePath,
  getSecretsKeyFilePath,
  getStorageRootDir,
} from './storagePaths';

export interface SecretsPayload {
  version: 1;
  providerSecrets: Record<string, string>;
  cloudflare?: {
    apiToken?: string;
    accountId?: string;
  };
  integrationSecrets: Record<string, string>;
}

const DEFAULT_SECRETS: SecretsPayload = {
  version: 1,
  providerSecrets: {},
  integrationSecrets: {},
};

let cachedSecrets: SecretsPayload | null = null;
let cachedPath: string | null = null;
let cachedMtimeMs = 0;

export function isMaskedSecret(value?: string | null): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return trimmed.includes('•••') || trimmed === '__MASKED__';
}

export function maskSecret(secret?: string): string {
  if (!secret || !secret.trim()) return '';
  const clean = secret.trim();
  if (clean.length <= 8) return '••••••••';
  return `${clean.slice(0, 4)}••••••${clean.slice(-4)}`;
}

/**
 * Masks each entry in a comma-separated key/token list individually so UI pair/key counts
 * stay exact (e.g. 26 Cloudflare Account IDs <-> 26 masked tokens).
 */
export function maskCommaSeparatedSecrets(secret?: string): string {
  if (!secret || !secret.trim()) return '';
  const parts = secret
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length <= 1) {
    return maskSecret(parts[0] || secret);
  }
  return parts.map((p) => maskSecret(p)).join(', ');
}

/**
 * Merges incoming secret input (which may mix masked placeholders like `cfut••••••a0ed`
 * with newly added/edited plaintext keys) against the stored plaintext secret list.
 */
export function mergeMaskedSecretsInput(incomingRaw: string, existingRaw: string): string {
  const trimmed = incomingRaw.trim();
  if (!trimmed) return '';
  if (!isMaskedSecret(trimmed)) return trimmed;

  const existingParts = existingRaw
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  if (existingParts.length === 0) {
    // No saved secret exists on disk; ignore masked placeholder rather than overwriting with bullets
    return '';
  }

  const incomingParts = trimmed
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  const maskToReal = new Map<string, string[]>();
  for (const real of existingParts) {
    const m = maskSecret(real);
    const list = maskToReal.get(m) || [];
    list.push(real);
    maskToReal.set(m, list);
  }

  const resolved: string[] = [];
  for (let i = 0; i < incomingParts.length; i++) {
    const part = incomingParts[i];
    if (!isMaskedSecret(part)) {
      resolved.push(part);
      continue;
    }
    const atSamePos = existingParts[i];
    if (atSamePos && (maskSecret(atSamePos) === part || part === '••••••••' || part === '__MASKED__')) {
      resolved.push(atSamePos);
      continue;
    }
    const candidates = maskToReal.get(part);
    if (candidates && candidates.length > 0) {
      resolved.push(candidates.shift()!);
      continue;
    }
    if (atSamePos) {
      resolved.push(atSamePos);
    }
  }

  // If the entire single-slot field was just the old masked placeholder and nothing was edited, keep existingRaw
  if (resolved.length === 0 && incomingParts.length === 1 && isMaskedSecret(incomingParts[0])) {
    return existingRaw;
  }

  return resolved.join(', ');
}

function getOrCreatePosixKey(): Buffer {
  const keyPath = getSecretsKeyFilePath();
  if (fs.existsSync(/*turbopackIgnore: true*/ keyPath)) {
    const raw = fs.readFileSync(/*turbopackIgnore: true*/ keyPath, 'utf8').trim();
    const buf = Buffer.from(raw, 'hex');
    if (buf.length === 32) return buf;
  }
  ensureDirExists(getStorageRootDir());
  const key = crypto.randomBytes(32);
  fs.writeFileSync(/*turbopackIgnore: true*/ keyPath, key.toString('hex'), {
    encoding: 'utf8',
    mode: 0o600,
  });
  return key;
}

function dpapiProtectWindows(plaintextUtf8: string): string {
  const b64 = Buffer.from(plaintextUtf8, 'utf8').toString('base64');
  const script = [
    'Add-Type -AssemblyName System.Security;',
    '$in = [Convert]::FromBase64String($env:DOCIUM_SEC_TMP);',
    '$out = [System.Security.Cryptography.ProtectedData]::Protect($in, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser);',
    '[Convert]::ToBase64String($out)',
  ].join(' ');
  const out = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
    env: { ...process.env, DOCIUM_SEC_TMP: b64 },
    encoding: 'utf8',
    windowsHide: true,
    timeout: 8000,
  });
  return out.trim();
}

function dpapiUnprotectWindows(cipherB64: string): string {
  const script = [
    'Add-Type -AssemblyName System.Security;',
    '$in = [Convert]::FromBase64String($env:DOCIUM_SEC_TMP);',
    '$out = [System.Security.Cryptography.ProtectedData]::Unprotect($in, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser);',
    '[System.Text.Encoding]::UTF8.GetString($out)',
  ].join(' ');
  const out = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
    env: { ...process.env, DOCIUM_SEC_TMP: cipherB64.trim() },
    encoding: 'utf8',
    windowsHide: true,
    timeout: 8000,
  });
  return out;
}

function encryptPayload(payload: SecretsPayload): string {
  const json = JSON.stringify(payload);
  if (process.platform === 'win32') {
    try {
      const protectedB64 = dpapiProtectWindows(json);
      return JSON.stringify({ scheme: 'win32-dpapi-v1', data: protectedB64 }, null, 2);
    } catch {
      // Fall back to machine-local AES-GCM if DPAPI call fails (e.g., restricted container)
    }
  }
  const key = getOrCreatePosixKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(json, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return JSON.stringify(
    {
      scheme: 'aes-256-gcm-v1',
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      data: encrypted.toString('base64'),
    },
    null,
    2
  );
}

function decryptEnvelope(raw: string): SecretsPayload | null {
  try {
    const parsed = JSON.parse(raw) as {
      scheme?: string;
      iv?: string;
      tag?: string;
      data?: string;
    };
    if (!parsed || !parsed.data) return null;

    let plaintext = '';
    if (parsed.scheme === 'win32-dpapi-v1' && process.platform === 'win32') {
      plaintext = dpapiUnprotectWindows(parsed.data);
    } else if (parsed.scheme === 'aes-256-gcm-v1' && parsed.iv && parsed.tag) {
      const key = getOrCreatePosixKey();
      const decipher = crypto.createDecipheriv(
        'aes-256-gcm',
        key,
        Buffer.from(parsed.iv, 'base64')
      );
      decipher.setAuthTag(Buffer.from(parsed.tag, 'base64'));
      const decrypted = Buffer.concat([
        decipher.update(Buffer.from(parsed.data, 'base64')),
        decipher.final(),
      ]);
      plaintext = decrypted.toString('utf8');
    } else {
      return null;
    }

    const obj = JSON.parse(plaintext) as Partial<SecretsPayload>;
    return {
      version: 1,
      providerSecrets: obj.providerSecrets && typeof obj.providerSecrets === 'object' ? { ...obj.providerSecrets } : {},
      cloudflare: obj.cloudflare ? { ...obj.cloudflare } : undefined,
      integrationSecrets:
        obj.integrationSecrets && typeof obj.integrationSecrets === 'object' ? { ...obj.integrationSecrets } : {},
    };
  } catch {
    return null;
  }
}

function loadSecrets(): SecretsPayload {
  const secPath = getSecretsFilePath();
  try {
    if (!fs.existsSync(/*turbopackIgnore: true*/ secPath)) {
      cachedSecrets = { ...DEFAULT_SECRETS, providerSecrets: {}, integrationSecrets: {} };
      cachedPath = secPath;
      cachedMtimeMs = 0;
      return cachedSecrets;
    }
    const stat = fs.statSync(/*turbopackIgnore: true*/ secPath);
    if (cachedSecrets && cachedPath === secPath && stat.mtimeMs === cachedMtimeMs) {
      return cachedSecrets;
    }
    const raw = fs.readFileSync(/*turbopackIgnore: true*/ secPath, 'utf8');
    const decrypted = decryptEnvelope(raw);
    cachedSecrets = decrypted || { ...DEFAULT_SECRETS, providerSecrets: {}, integrationSecrets: {} };
    cachedPath = secPath;
    cachedMtimeMs = stat.mtimeMs;
    return cachedSecrets;
  } catch {
    if (cachedSecrets && cachedPath === secPath) {
      return cachedSecrets;
    }
    cachedSecrets = { ...DEFAULT_SECRETS, providerSecrets: {}, integrationSecrets: {} };
    cachedPath = secPath;
    cachedMtimeMs = 0;
    return cachedSecrets;
  }
}

function saveSecrets(next: SecretsPayload): void {
  const secPath = getSecretsFilePath();
  ensureDirExists(getStorageRootDir());
  const tmpPath = `${secPath}.${process.pid}.${crypto.randomUUID()}.tmp`;
  const payload = encryptPayload(next);
  try {
    fs.writeFileSync(/*turbopackIgnore: true*/ tmpPath, payload, {
      encoding: 'utf8',
      mode: 0o600,
    });
    try {
      fs.renameSync(/*turbopackIgnore: true*/ tmpPath, /*turbopackIgnore: true*/ secPath);
    } catch {
      // Windows AV/file-watcher transient lock fallback
      fs.copyFileSync(/*turbopackIgnore: true*/ tmpPath, /*turbopackIgnore: true*/ secPath);
      try {
        fs.unlinkSync(/*turbopackIgnore: true*/ tmpPath);
      } catch {
        // non-fatal
      }
    }
    cachedSecrets = next;
    cachedPath = secPath;
    try {
      cachedMtimeMs = fs.statSync(/*turbopackIgnore: true*/ secPath).mtimeMs;
    } catch {
      cachedMtimeMs = Date.now();
    }
  } catch (err) {
    try {
      if (fs.existsSync(/*turbopackIgnore: true*/ tmpPath)) {
        fs.unlinkSync(/*turbopackIgnore: true*/ tmpPath);
      }
    } catch {
      // ignore cleanup error
    }
    throw err;
  }
}

export function invalidateSecretsCache(): void {
  cachedSecrets = null;
  cachedPath = null;
  cachedMtimeMs = 0;
}

export function getProviderSecret(providerId: string): string {
  const s = loadSecrets();
  return s.providerSecrets[providerId] || '';
}

export function setProviderSecret(providerId: string, apiKey: string): void {
  const s = loadSecrets();
  const existing = s.providerSecrets[providerId] || '';
  const merged = isMaskedSecret(apiKey)
    ? mergeMaskedSecretsInput(apiKey, existing)
    : apiKey.trim();
  if (isMaskedSecret(apiKey) && !merged) return;

  const next: SecretsPayload = {
    ...s,
    providerSecrets: { ...s.providerSecrets },
  };
  if (merged) {
    next.providerSecrets[providerId] = merged;
  } else {
    delete next.providerSecrets[providerId];
  }
  saveSecrets(next);
}

export function setProviderSecretsBatch(
  updates: Record<string, string | null | undefined>,
  explicitDeletes: string[] = []
): void {
  const s = loadSecrets();
  let changed = false;
  const nextProviderSecrets = { ...s.providerSecrets };
  const nextCloudflare = s.cloudflare ? { ...s.cloudflare } : undefined;
  let cfChanged = false;

  for (const [id, val] of Object.entries(updates)) {
    if (val === undefined || val === null) continue;
    const existing = nextProviderSecrets[id] || '';
    const rawTrimmed = typeof val === 'string' ? val.trim() : '';
    if (!rawTrimmed) {
      if (explicitDeletes.includes(id) && id in nextProviderSecrets) {
        delete nextProviderSecrets[id];
        changed = true;
      }
      continue;
    }
    const resolved = isMaskedSecret(rawTrimmed)
      ? mergeMaskedSecretsInput(rawTrimmed, existing)
      : rawTrimmed;
    if (!resolved) continue;

    if (nextProviderSecrets[id] !== resolved) {
      nextProviderSecrets[id] = resolved;
      changed = true;
    }
    if (id === 'cloudflare' && (!nextCloudflare || nextCloudflare.apiToken !== resolved)) {
      if (nextCloudflare) nextCloudflare.apiToken = resolved;
      else {
        cfChanged = true;
      }
      cfChanged = true;
    }
  }

  for (const delId of explicitDeletes) {
    if (delId in nextProviderSecrets) {
      delete nextProviderSecrets[delId];
      changed = true;
    }
    if (delId === 'cloudflare' && nextCloudflare?.apiToken) {
      nextCloudflare.apiToken = undefined;
      cfChanged = true;
    }
  }

  if (changed || cfChanged) {
    saveSecrets({
      ...s,
      providerSecrets: nextProviderSecrets,
      cloudflare: cfChanged
        ? {
            apiToken: nextCloudflare?.apiToken || nextProviderSecrets.cloudflare || undefined,
            accountId: nextCloudflare?.accountId,
          }
        : s.cloudflare,
    });
  }
}

export function getCloudflareSecret(): { apiToken?: string; accountId?: string } {
  const s = loadSecrets();
  return s.cloudflare ? { ...s.cloudflare } : {};
}

export function setCloudflareSecret(cfg: { apiToken?: string; accountId?: string }, allowClearToken = false): void {
  const s = loadSecrets();
  const prev = s.cloudflare || {};
  const existingTok = prev.apiToken || s.providerSecrets.cloudflare || '';

  let nextToken = prev.apiToken;
  if (cfg.apiToken !== undefined) {
    const trimmed = cfg.apiToken.trim();
    if (!trimmed) {
      if (allowClearToken) nextToken = undefined;
    } else if (isMaskedSecret(trimmed)) {
      const merged = mergeMaskedSecretsInput(trimmed, existingTok);
      if (merged) nextToken = merged;
    } else {
      nextToken = trimmed;
    }
  }

  const nextAccount =
    cfg.accountId !== undefined ? cfg.accountId.trim() : prev.accountId;

  const nextProviderSecrets = { ...s.providerSecrets };
  let providerChanged = false;
  if (nextToken && nextProviderSecrets.cloudflare !== nextToken) {
    nextProviderSecrets.cloudflare = nextToken;
    providerChanged = true;
  } else if (allowClearToken && !nextToken && 'cloudflare' in nextProviderSecrets) {
    delete nextProviderSecrets.cloudflare;
    providerChanged = true;
  }

  if (nextToken === prev.apiToken && nextAccount === prev.accountId && !providerChanged) {
    return;
  }

  saveSecrets({
    ...s,
    providerSecrets: nextProviderSecrets,
    cloudflare: {
      apiToken: nextToken || undefined,
      accountId: nextAccount || undefined,
    },
  });
}

export function getIntegrationSecret(id: string): string {
  const s = loadSecrets();
  return s.integrationSecrets[id] || '';
}

export function setIntegrationSecretsBatch(
  updates: Record<string, string | null | undefined>,
  explicitDeletes: string[] = []
): void {
  const s = loadSecrets();
  let changed = false;
  const nextIntegrations = { ...s.integrationSecrets };
  for (const [id, val] of Object.entries(updates)) {
    if (val === undefined || val === null) continue;
    const trimmed = typeof val === 'string' ? val.trim() : '';
    if (!trimmed) {
      if (explicitDeletes.includes(id) && id in nextIntegrations) {
        delete nextIntegrations[id];
        changed = true;
      }
      continue;
    }
    const existing = nextIntegrations[id] || '';
    const resolved = isMaskedSecret(trimmed)
      ? mergeMaskedSecretsInput(trimmed, existing)
      : trimmed;
    if (!resolved) continue;
    if (nextIntegrations[id] !== resolved) {
      nextIntegrations[id] = resolved;
      changed = true;
    }
  }
  for (const delId of explicitDeletes) {
    if (delId in nextIntegrations) {
      delete nextIntegrations[delId];
      changed = true;
    }
  }
  if (changed) {
    saveSecrets({ ...s, integrationSecrets: nextIntegrations });
  }
}

export interface RedactedSecretsSummary {
  providerHasKey: Record<string, boolean>;
  providerMasked: Record<string, string>;
  cloudflareHasToken: boolean;
  cloudflareTokenMasked: string;
  cloudflareAccountId: string;
  integrationHasSecret: Record<string, boolean>;
  integrationMasked: Record<string, string>;
}

export function getRedactedSecretsSummary(): RedactedSecretsSummary {
  const s = loadSecrets();
  const providerHasKey: Record<string, boolean> = {};
  const providerMasked: Record<string, string> = {};
  for (const [id, val] of Object.entries(s.providerSecrets)) {
    if (val && val.trim()) {
      providerHasKey[id] = true;
      providerMasked[id] = maskCommaSeparatedSecrets(val);
    }
  }

  const integrationHasSecret: Record<string, boolean> = {};
  const integrationMasked: Record<string, string> = {};
  for (const [id, val] of Object.entries(s.integrationSecrets)) {
    if (val && val.trim()) {
      integrationHasSecret[id] = true;
      integrationMasked[id] = maskCommaSeparatedSecrets(val);
    }
  }

  const cfToken = s.cloudflare?.apiToken || s.providerSecrets.cloudflare || '';
  if (cfToken.trim() && !providerHasKey.cloudflare) {
    providerHasKey.cloudflare = true;
    providerMasked.cloudflare = maskCommaSeparatedSecrets(cfToken);
  }
  return {
    providerHasKey,
    providerMasked,
    cloudflareHasToken: Boolean(cfToken.trim()),
    cloudflareTokenMasked: maskCommaSeparatedSecrets(cfToken),
    cloudflareAccountId: s.cloudflare?.accountId || '',
    integrationHasSecret,
    integrationMasked,
  };
}

