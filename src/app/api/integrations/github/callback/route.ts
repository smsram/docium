import { NextRequest, NextResponse } from 'next/server';
import { verifyLocalApiRequest } from '@/lib/core/localSecurity';
import { getAuthoritativeState, patchSettings } from '@/lib/core/workspaceCore';
import {
  consumePendingOAuthState,
  getOptionalClientSecret,
  GITHUB_OAUTH_CONFIG,
  saveStoredIntegrationCredential,
} from '@/lib/integrations/oauthConfig';

function renderCallbackHtml(ok: boolean, message: string, accountLabel?: string) {
  const safePayload = JSON.stringify({
    type: 'docium-oauth-complete',
    provider: 'github',
    ok,
    message,
    accountLabel: accountLabel || '',
  }).replace(/</g, '\\u003c');

  return new NextResponse(
    `<!doctype html>
<html>
<head><meta charset="utf-8"><title>Docium — GitHub Authorization</title></head>
<body style="font-family:system-ui,sans-serif;background:#0e1210;color:#f3f4f6;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;">
  <div style="max-width:420px;text-align:center;background:#161b18;border:1px solid #27302a;border-radius:16px;padding:24px;">
    <h2 style="margin:0 0 8px;font-size:18px;">${ok ? 'GitHub Connected' : 'Authorization Failed'}</h2>
    <p style="margin:0;font-size:13px;color:#9ca3af;">${message.replace(/</g, '&lt;')}</p>
  </div>
  <script>
    try {
      if (window.opener && !window.opener.closed) {
        window.opener.postMessage(${safePayload}, '*');
      }
    } catch {}
    if (${ok ? 'true' : 'false'}) {
      setTimeout(() => { try { window.close(); } catch {} }, 900);
    }
  </script>
</body>
</html>`,
    { status: ok ? 200 : 400, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}

export async function GET(req: NextRequest) {
  const secErr = verifyLocalApiRequest(req);
  if (secErr) return secErr;

  const code = req.nextUrl.searchParams.get('code') || '';
  const state = req.nextUrl.searchParams.get('state') || '';
  const oauthErr = req.nextUrl.searchParams.get('error_description') || req.nextUrl.searchParams.get('error');

  if (oauthErr) {
    return renderCallbackHtml(false, oauthErr);
  }

  const pending = consumePendingOAuthState(state);
  if (!pending || pending.provider !== 'github' || !code) {
    return renderCallbackHtml(false, 'Invalid or expired GitHub OAuth session state.');
  }

  const clientSecret = getOptionalClientSecret('github');
  if (!clientSecret) {
    return renderCallbackHtml(false, 'GitHub Client Secret is not configured for Web OAuth callback.');
  }

  try {
    const tokenRes = await fetch(GITHUB_OAUTH_CONFIG.accessTokenUrl, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'Docium-Workspace',
      },
      body: new URLSearchParams({
        client_id: GITHUB_OAUTH_CONFIG.clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: pending.redirectUri,
      }).toString(),
    });
    const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      token_type?: string;
      scope?: string;
      error?: string;
      error_description?: string;
    };

    if (!tokenJson.access_token) {
      return renderCallbackHtml(false, tokenJson.error_description || tokenJson.error || 'Token exchange failed');
    }

    let userLogin = '';
    try {
      const uRes = await fetch(`${GITHUB_OAUTH_CONFIG.apiBaseUrl}/user`, {
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${tokenJson.access_token}`,
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'Docium-Workspace',
        },
      });
      if (uRes.ok) {
        const u = (await uRes.json()) as { login?: string };
        userLogin = u.login || '';
      }
    } catch {}

    const accountLabel = userLogin ? `@${userLogin}` : 'GitHub Connected';
    const nowIso = new Date().toISOString();
    saveStoredIntegrationCredential('github', {
      accessToken: tokenJson.access_token,
      refreshToken: tokenJson.refresh_token,
      expiresAt: tokenJson.expires_in ? Date.now() + tokenJson.expires_in * 1000 : undefined,
      tokenType: tokenJson.token_type || 'bearer',
      scope: tokenJson.scope,
      authMode: 'oauth_code',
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

    return renderCallbackHtml(true, `Linked ${accountLabel}. You can close this window.`, accountLabel);
  } catch (err) {
    return renderCallbackHtml(false, err instanceof Error ? err.message : 'GitHub OAuth error');
  }
}
