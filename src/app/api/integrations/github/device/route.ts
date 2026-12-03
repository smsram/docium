import { NextRequest, NextResponse } from 'next/server';
import { verifyLocalApiRequest } from '@/lib/core/localSecurity';
import { getAuthoritativeState, patchSettings } from '@/lib/core/workspaceCore';
import {
  createPendingOAuthState,
  getOptionalClientSecret,
  GITHUB_OAUTH_CONFIG,
  saveStoredIntegrationCredential,
} from '@/lib/integrations/oauthConfig';

export async function POST(req: NextRequest) {
  const secErr = verifyLocalApiRequest(req);
  if (secErr) return secErr;

  try {
    const body = (await req.json()) as {
      action?: 'start' | 'poll';
      deviceCode?: string;
      preferWebOAuth?: boolean;
      openerOrigin?: string;
    };

    const action = body.action || 'start';
    const clientSecret = getOptionalClientSecret('github');

    if (action === 'start') {
      // If user explicitly prefers web OAuth and configured a local client_secret, offer redirect flow
      if (body.preferWebOAuth && clientSecret) {
        const origin = req.nextUrl.origin;
        const redirectUri = `${origin}/api/integrations/github/callback`;
        const state = createPendingOAuthState({
          provider: 'github',
          redirectUri,
          openerOrigin: body.openerOrigin || origin,
        });
        const authUrl = new URL(GITHUB_OAUTH_CONFIG.authorizeUrl);
        authUrl.searchParams.set('client_id', GITHUB_OAUTH_CONFIG.clientId);
        authUrl.searchParams.set('redirect_uri', redirectUri);
        authUrl.searchParams.set('state', state);
        return NextResponse.json({ ok: true, mode: 'oauth', authUrl: authUrl.toString() });
      }

      // Standard zero-secret GitHub App Device Authorization Flow (RFC 8628)
      const params = new URLSearchParams({
        client_id: GITHUB_OAUTH_CONFIG.clientId,
      });
      const res = await fetch(GITHUB_OAUTH_CONFIG.deviceCodeUrl, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'Docium-Workspace',
        },
        body: params.toString(),
      });

      const data = (await res.json().catch(() => ({}))) as {
        device_code?: string;
        user_code?: string;
        verification_uri?: string;
        expires_in?: number;
        interval?: number;
        error?: string;
        error_description?: string;
      };

      if (!res.ok || data.error || !data.device_code || !data.user_code) {
        const errMsg =
          data.error_description ||
          data.error ||
          `GitHub Device Flow request failed (${res.status}). Ensure "Enable Device Flow" is checked in GitHub App ${GITHUB_OAUTH_CONFIG.appId} settings.`;
        return NextResponse.json({ ok: false, error: errMsg }, { status: 400 });
      }

      return NextResponse.json({
        ok: true,
        mode: 'device',
        deviceCode: data.device_code,
        userCode: data.user_code,
        verificationUri: data.verification_uri || GITHUB_OAUTH_CONFIG.verificationUri,
        expiresIn: data.expires_in || 900,
        interval: data.interval || 5,
      });
    }

    // Poll for Device Flow access token
    const deviceCode = (body.deviceCode || '').trim();
    if (!deviceCode) {
      return NextResponse.json({ ok: false, error: 'deviceCode is required' }, { status: 400 });
    }

    const pollParams = new URLSearchParams({
      client_id: GITHUB_OAUTH_CONFIG.clientId,
      device_code: deviceCode,
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
    });
    if (clientSecret) {
      pollParams.set('client_secret', clientSecret);
    }

    const tokenRes = await fetch(GITHUB_OAUTH_CONFIG.accessTokenUrl, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'Docium-Workspace',
      },
      body: pollParams.toString(),
    });

    const tokenData = (await tokenRes.json().catch(() => ({}))) as {
      access_token?: string;
      token_type?: string;
      scope?: string;
      refresh_token?: string;
      expires_in?: number;
      error?: string;
      error_description?: string;
      interval?: number;
    };

    if (tokenData.error === 'authorization_pending') {
      return NextResponse.json({ ok: true, status: 'pending' });
    }
    if (tokenData.error === 'slow_down') {
      return NextResponse.json({
        ok: true,
        status: 'pending',
        interval: tokenData.interval || 10,
      });
    }
    if (tokenData.error || !tokenData.access_token) {
      return NextResponse.json(
        {
          ok: false,
          status: 'error',
          error:
            tokenData.error_description ||
            tokenData.error ||
            'GitHub authorization was cancelled or expired.',
        },
        { status: 400 }
      );
    }

    // Verify authenticated user profile cleanly
    let userLogin = '';
    let userName = '';
    try {
      const uRes = await fetch(`${GITHUB_OAUTH_CONFIG.apiBaseUrl}/user`, {
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${tokenData.access_token}`,
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'Docium-Workspace',
        },
      });
      if (uRes.ok) {
        const u = (await uRes.json()) as { login?: string; name?: string };
        userLogin = u.login || '';
        userName = u.name || '';
      }
    } catch {
      // Non-fatal; fallback label below
    }

    const accountLabel = userLogin ? `@${userLogin}` : userName || 'GitHub Connected';
    const nowIso = new Date().toISOString();
    const expiresAt =
      typeof tokenData.expires_in === 'number' && tokenData.expires_in > 0
        ? Date.now() + tokenData.expires_in * 1000
        : undefined;

    saveStoredIntegrationCredential('github', {
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token,
      expiresAt,
      tokenType: tokenData.token_type || 'bearer',
      scope: tokenData.scope,
      authMode: 'device',
      accountLabel,
      userLogin,
      updatedAt: nowIso,
    });

    const curSettings = (getAuthoritativeState().settings || {}) as Record<string, unknown>;
    const curIntegrations = {
      ...((curSettings.integrations as Record<string, Record<string, unknown>> | undefined) || {}),
    };
    curIntegrations.github = {
      ...(curIntegrations.github || {}),
      connected: true,
      accountLabel,
      connectedAt: nowIso,
    };
    patchSettings({ integrations: curIntegrations });

    return NextResponse.json({
      ok: true,
      status: 'connected',
      accountLabel,
      userLogin,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'GitHub Device Flow error' },
      { status: 500 }
    );
  }
}
