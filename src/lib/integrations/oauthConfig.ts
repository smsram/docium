/**
 * Integration OAuth Public Configurations & Safe Server Token Helpers
 *
 * SECURITY RULE:
 * Never hardcode or commit client secrets (e.g. GOCSPX-..., GitHub client_secret,
 * private keys, or personal tokens) in source code. Only public identifiers
 * (`clientId`, `appId`, public endpoints, and localhost callback URIs) live here.
 * Any user tokens or optional client secrets are stored strictly at runtime in the
 * OS-encrypted Docium secrets store (`DPAPI` / `AES-256-GCM`) or local env vars.
 */

import crypto from 'node:crypto';
import {
  getIntegrationSecret,
  setIntegrationSecretsBatch,
} from '@/lib/core/secretsStore';

export const GITHUB_OAUTH_CONFIG = {
  id: 'github' as const,
  name: 'GitHub',
  appId: '6039795',
  clientId: process.env.GITHUB_CLIENT_ID?.trim() || 'Iv23liAY4OhUYgVAXOYF',
  deviceCodeUrl: 'https://github.com/login/device/code',
  accessTokenUrl: 'https://github.com/login/oauth/access_token',
  authorizeUrl: 'https://github.com/login/oauth/authorize',
  verificationUri: 'https://github.com/login/device',
  apiBaseUrl: 'https://api.github.com',
  permissionsSummary: 'Contents: Read-only, Metadata: Read-only',
};

export const GOOGLE_DRIVE_OAUTH_CONFIG = {
  id: 'gdrive' as const,
  name: 'Google Drive',
  projectId: 'docium-516611-d6',
  clientId:
    process.env.GOOGLE_CLIENT_ID?.trim() ||
    '1092403105647-5dmjvjepa3rqr5s0ap1td89cn8vj0bsp.apps.googleusercontent.com',
  authUri: 'https://accounts.google.com/o/oauth2/auth',
  tokenUri: 'https://oauth2.googleapis.com/token',
  redirectUri:
    process.env.GOOGLE_REDIRECT_URI?.trim() ||
    'http://localhost:4747/api/integrations/google/callback',
  redirectUris: [
    'http://localhost:4747/api/integrations/google/callback',
    'http://localhost:3000/api/integrations/google/callback',
  ],
  javascriptOrigin: 'http://localhost:4747',
  javascriptOrigins: ['http://localhost:4747', 'http://localhost:3000'],
  scope: 'https://www.googleapis.com/auth/drive.readonly',
  apiBaseUrl: 'https://www.googleapis.com/drive/v3',
  permissionsSummary: 'Google Drive: Read-only (drive.readonly)',
};

/**
 * Selects the authorized Google callback URI matching the active local Docium port
 * (`localhost:4747` for desktop/standalone or `localhost:3000` for dev), falling back
 * to `GOOGLE_REDIRECT_URI` env override or the primary `localhost:4747` callback.
 */
export function resolveGoogleRedirectUri(requestOrigin?: string): string {
  const envRedirect = process.env.GOOGLE_REDIRECT_URI?.trim();
  if (envRedirect) return envRedirect;

  if (requestOrigin) {
    try {
      const parsed = new URL(requestOrigin);
      if (parsed.port === '3000') {
        return GOOGLE_DRIVE_OAUTH_CONFIG.redirectUris[1];
      }
      if (parsed.port === '4747') {
        return GOOGLE_DRIVE_OAUTH_CONFIG.redirectUris[0];
      }
    } catch {
      // Ignore malformed origin header/param and use default callback
    }
  }

  return GOOGLE_DRIVE_OAUTH_CONFIG.redirectUri;
}

export interface StoredIntegrationCredential {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  tokenType?: string;
  scope?: string;
  authMode?: 'device' | 'oauth_code' | 'oauth_token' | 'pat';
  accountLabel?: string;
  userLogin?: string;
  email?: string;
  defaultRepo?: string;
  targetFolder?: string;
  updatedAt?: string;
}

export function parseStoredIntegrationCredential(raw: string): StoredIntegrationCredential | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as Partial<StoredIntegrationCredential>;
      if (parsed && typeof parsed.accessToken === 'string' && parsed.accessToken.trim()) {
        return {
          ...parsed,
          accessToken: parsed.accessToken.trim(),
        };
      }
    } catch {
      // Fall through to legacy raw token string handling
    }
  }
  return {
    accessToken: trimmed,
    authMode: 'pat',
  };
}

export function saveStoredIntegrationCredential(
  integrationId: 'github' | 'gdrive',
  cred: StoredIntegrationCredential
): void {
  setIntegrationSecretsBatch({
    [integrationId]: JSON.stringify({
      ...cred,
      updatedAt: cred.updatedAt || new Date().toISOString(),
    }),
  });
}

export function clearStoredIntegrationCredential(integrationId: 'github' | 'gdrive'): void {
  setIntegrationSecretsBatch({}, [integrationId]);
}

export function getOptionalClientSecret(provider: 'github' | 'gdrive'): string {
  if (provider === 'github') {
    const envVal = process.env.GITHUB_CLIENT_SECRET?.trim();
    if (envVal) return envVal;
    return getIntegrationSecret('github_client_secret').trim();
  }
  const envVal = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (envVal) return envVal;
  return getIntegrationSecret('gdrive_client_secret').trim();
}

export interface PendingOAuthStateEntry {
  provider: 'github' | 'gdrive';
  codeVerifier?: string;
  redirectUri: string;
  openerOrigin?: string;
  createdAt: number;
}

const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const GLOBAL_OAUTH_KEY = '__dociumPendingOAuthStates';

function getPendingStateStore(): Map<string, PendingOAuthStateEntry> {
  const g = globalThis as Record<string, unknown>;
  if (!(g[GLOBAL_OAUTH_KEY] instanceof Map)) {
    g[GLOBAL_OAUTH_KEY] = new Map<string, PendingOAuthStateEntry>();
  }
  return g[GLOBAL_OAUTH_KEY] as Map<string, PendingOAuthStateEntry>;
}

export function createPendingOAuthState(
  entry: Omit<PendingOAuthStateEntry, 'createdAt'>
): string {
  const store = getPendingStateStore();
  const now = Date.now();
  for (const [k, v] of store.entries()) {
    if (now - v.createdAt > OAUTH_STATE_TTL_MS) {
      store.delete(k);
    }
  }
  const state = crypto.randomBytes(24).toString('base64url');
  store.set(state, { ...entry, createdAt: now });
  return state;
}

export function consumePendingOAuthState(state: string): PendingOAuthStateEntry | null {
  if (!state) return null;
  const store = getPendingStateStore();
  const entry = store.get(state);
  if (!entry) return null;
  store.delete(state);
  if (Date.now() - entry.createdAt > OAUTH_STATE_TTL_MS) {
    return null;
  }
  return entry;
}

export function createPkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto
    .createHash('sha256')
    .update(codeVerifier)
    .digest('base64url');
  return { codeVerifier, codeChallenge };
}
