import { NextRequest, NextResponse } from 'next/server';
import { verifyLocalApiRequest } from '@/lib/core/localSecurity';
import {
  getIntegrationSecret,
  setIntegrationSecretsBatch,
} from '@/lib/core/secretsStore';
import { getAuthoritativeState, patchSettings } from '@/lib/core/workspaceCore';
import {
  clearStoredIntegrationCredential,
  getOptionalClientSecret,
  GITHUB_OAUTH_CONFIG,
  GOOGLE_DRIVE_OAUTH_CONFIG,
  parseStoredIntegrationCredential,
  resolveGoogleRedirectUri,
  saveStoredIntegrationCredential,
} from '@/lib/integrations/oauthConfig';

function isTokenExpired(expiresAt?: number): boolean {
  if (!expiresAt) return false;
  return Date.now() > expiresAt - 30_000;
}

export async function GET(req: NextRequest) {
  const secErr = verifyLocalApiRequest(req);
  if (secErr) return secErr;

  const state = getAuthoritativeState();
  const settingsIntegrations =
    (state.settings?.integrations as Record<string, Record<string, unknown>> | undefined) || {};

  const buildStatus = (id: 'github' | 'gdrive') => {
    const meta = settingsIntegrations[id] || {};
    const cred = parseStoredIntegrationCredential(getIntegrationSecret(id));
    const hasSecret = Boolean(cred?.accessToken);
    const expired = Boolean(cred?.expiresAt && isTokenExpired(cred.expiresAt) && !cred.refreshToken);
    return {
      connected: Boolean(meta.connected && hasSecret),
      hasToken: hasSecret,
      expired,
      accountLabel: (cred?.accountLabel || (meta.accountLabel as string) || '') as string,
      connectedAt: (meta.connectedAt as string) || cred?.updatedAt || undefined,
      authMode: cred?.authMode || undefined,
      expiresAt: cred?.expiresAt || undefined,
      hasCustomClientSecret: Boolean(getOptionalClientSecret(id)),
    };
  };

  return NextResponse.json({
    ok: true,
    integrations: {
      github: {
        ...buildStatus('github'),
        appId: GITHUB_OAUTH_CONFIG.appId,
        clientId: GITHUB_OAUTH_CONFIG.clientId,
        permissions: GITHUB_OAUTH_CONFIG.permissionsSummary,
      },
      gdrive: {
        ...buildStatus('gdrive'),
        clientId: GOOGLE_DRIVE_OAUTH_CONFIG.clientId,
        redirectUri: resolveGoogleRedirectUri(req.nextUrl.origin),
        redirectUris: GOOGLE_DRIVE_OAUTH_CONFIG.redirectUris,
        permissions: GOOGLE_DRIVE_OAUTH_CONFIG.permissionsSummary,
      },
    },
  });
}

export async function POST(req: NextRequest) {
  const secErr = verifyLocalApiRequest(req);
  if (secErr) return secErr;

  try {
    const body = (await req.json()) as {
      action?: 'save_pat' | 'save_client_secret' | 'disconnect' | 'update_meta';
      integrationId?: 'github' | 'gdrive';
      token?: string;
      clientSecret?: string;
      accountLabel?: string;
    };

    const id = body.integrationId;
    if (id !== 'github' && id !== 'gdrive') {
      return NextResponse.json({ ok: false, error: 'Unsupported integrationId' }, { status: 400 });
    }

    const currentSettings = (getAuthoritativeState().settings || {}) as Record<string, unknown>;
    const currentIntegrations = {
      ...((currentSettings.integrations as Record<string, Record<string, unknown>> | undefined) || {}),
    };

    if (body.action === 'disconnect') {
      clearStoredIntegrationCredential(id);
      delete currentIntegrations[id];
      patchSettings({ integrations: currentIntegrations }, { clearIntegrations: [id] });
      return NextResponse.json({ ok: true, connected: false });
    }

    if (body.action === 'save_client_secret') {
      const secretKey = id === 'github' ? 'github_client_secret' : 'gdrive_client_secret';
      const val = (body.clientSecret || '').trim();
      if (!val) {
        setIntegrationSecretsBatch({}, [secretKey]);
      } else {
        setIntegrationSecretsBatch({ [secretKey]: val });
      }
      return NextResponse.json({ ok: true, hasCustomClientSecret: Boolean(val) });
    }

    if (body.action === 'update_meta') {
      const existingCred = parseStoredIntegrationCredential(getIntegrationSecret(id));
      const nextLabel = (body.accountLabel || '').trim() || existingCred?.accountLabel || '';
      if (existingCred) {
        saveStoredIntegrationCredential(id, {
          ...existingCred,
          accountLabel: nextLabel || existingCred.accountLabel,
        });
      }
      if (currentIntegrations[id]) {
        currentIntegrations[id] = {
          ...currentIntegrations[id],
          accountLabel: nextLabel || currentIntegrations[id].accountLabel,
        };
        patchSettings({ integrations: currentIntegrations });
      }
      return NextResponse.json({ ok: true, accountLabel: nextLabel });
    }

    // Default: save manually pasted token / PAT & verify it with the provider
    const token = (body.token || '').trim();
    if (!token) {
      return NextResponse.json({ ok: false, error: 'Access token is required' }, { status: 400 });
    }

    let verifiedLabel = (body.accountLabel || '').trim();
    let userLogin = '';
    let email = '';

    if (id === 'github') {
      const ghRes = await fetch(`${GITHUB_OAUTH_CONFIG.apiBaseUrl}/user`, {
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${token}`,
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'Docium-Workspace',
        },
      });
      if (!ghRes.ok) {
        const msg = await ghRes.text().catch(() => ghRes.statusText);
        return NextResponse.json(
          { ok: false, error: `GitHub token verification failed (${ghRes.status}): ${msg.slice(0, 180)}` },
          { status: 400 }
        );
      }
      const userJson = (await ghRes.json()) as { login?: string; name?: string };
      userLogin = userJson.login || '';
      if (!verifiedLabel) {
        verifiedLabel = userLogin ? `@${userLogin}` : userJson.name || 'GitHub Account';
      }
    } else {
      const gdRes = await fetch(
        `${GOOGLE_DRIVE_OAUTH_CONFIG.apiBaseUrl}/about?fields=user(displayName,emailAddress)`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      if (!gdRes.ok) {
        const msg = await gdRes.text().catch(() => gdRes.statusText);
        return NextResponse.json(
          { ok: false, error: `Google Drive token verification failed (${gdRes.status}): ${msg.slice(0, 180)}` },
          { status: 400 }
        );
      }
      const aboutJson = (await gdRes.json()) as { user?: { displayName?: string; emailAddress?: string } };
      email = aboutJson.user?.emailAddress || '';
      if (!verifiedLabel) {
        verifiedLabel = email || aboutJson.user?.displayName || 'Google Drive';
      }
    }

    const nowIso = new Date().toISOString();
    saveStoredIntegrationCredential(id, {
      accessToken: token,
      authMode: 'pat',
      accountLabel: verifiedLabel,
      ...(userLogin ? { userLogin } : {}),
      ...(email ? { email } : {}),
      updatedAt: nowIso,
    });

    currentIntegrations[id] = {
      connected: true,
      accountLabel: verifiedLabel,
      connectedAt: nowIso,
    };
    patchSettings({ integrations: currentIntegrations });

    return NextResponse.json({
      ok: true,
      connected: true,
      accountLabel: verifiedLabel,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Integration update failed' },
      { status: 500 }
    );
  }
}
