import { NextRequest, NextResponse } from 'next/server';
import { verifyLocalApiRequest } from '@/lib/core/localSecurity';
import { getAuthoritativeState, patchSettings } from '@/lib/core/workspaceCore';
import {
  consumePendingOAuthState,
  getOptionalClientSecret,
  GOOGLE_DRIVE_OAUTH_CONFIG,
  saveStoredIntegrationCredential,
} from '@/lib/integrations/oauthConfig';

function renderResultHtml(ok: boolean, message: string, accountLabel?: string) {
  const safePayload = JSON.stringify({
    type: 'docium-oauth-complete',
    provider: 'gdrive',
    ok,
    message,
    accountLabel: accountLabel || '',
  }).replace(/</g, '\\u003c');

  return new NextResponse(
    `<!doctype html>
<html>
<head><meta charset="utf-8"><title>Docium — Google Drive Authorization</title></head>
<body style="font-family:system-ui,sans-serif;background:#0e1210;color:#f3f4f6;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;">
  <div style="max-width:440px;text-align:center;background:#161b18;border:1px solid #27302a;border-radius:16px;padding:24px;">
    <h2 style="margin:0 0 8px;font-size:18px;">${ok ? 'Google Drive Connected' : 'Google Drive Authorization'}</h2>
    <p id="status-msg" style="margin:0;font-size:13px;color:#9ca3af;">${message.replace(/</g, '&lt;')}</p>
  </div>
  <script>
    try {
      if (window.opener && !window.opener.closed) {
        window.opener.postMessage(${safePayload}, '*');
      }
    } catch {}
    if (${ok ? 'true' : 'false'}) {
      setTimeout(() => { try { window.close(); } catch {} }, 850);
    }
  </script>
</body>
</html>`,
    { status: ok ? 200 : 400, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}

function renderFragmentCaptureHtml() {
  return new NextResponse(
    `<!doctype html>
<html>
<head><meta charset="utf-8"><title>Docium — Completing Google Drive Sign-In</title></head>
<body style="font-family:system-ui,sans-serif;background:#0e1210;color:#f3f4f6;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;">
  <div style="max-width:440px;text-align:center;background:#161b18;border:1px solid #27302a;border-radius:16px;padding:24px;">
    <h2 id="title" style="margin:0 0 8px;font-size:18px;">Connecting Google Drive...</h2>
    <p id="msg" style="margin:0;font-size:13px;color:#9ca3af;">Finalizing read-only authorization cleanly.</p>
  </div>
  <script>
    (async function() {
      const titleEl = document.getElementById('title');
      const msgEl = document.getElementById('msg');
      const rawHash = window.location.hash ? window.location.hash.slice(1) : '';
      const hashParams = new URLSearchParams(rawHash);
      const accessToken = hashParams.get('access_token') || '';
      const expiresIn = Number(hashParams.get('expires_in') || '3600');
      const state = hashParams.get('state') || '';
      const scope = hashParams.get('scope') || '';
      const error = hashParams.get('error') || '';

      // Immediately scrub token from URL history bar
      try { window.history.replaceState(null, '', window.location.pathname); } catch {}

      if (error || !accessToken) {
        titleEl.textContent = 'Authorization Failed';
        msgEl.textContent = error || 'No access token returned by Google.';
        try {
          if (window.opener && !window.opener.closed) {
            window.opener.postMessage({ type: 'docium-oauth-complete', provider: 'gdrive', ok: false, message: msgEl.textContent }, '*');
          }
        } catch {}
        return;
      }

      try {
        const res = await fetch('/api/integrations/google/callback', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ access_token: accessToken, expires_in: expiresIn, state, scope }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error(data.error || 'Failed to save Google Drive token');
        }
        titleEl.textContent = 'Google Drive Connected';
        msgEl.textContent = 'Linked ' + (data.accountLabel || 'Google Drive') + '. You can close this window.';
        try {
          if (window.opener && !window.opener.closed) {
            window.opener.postMessage({ type: 'docium-oauth-complete', provider: 'gdrive', ok: true, accountLabel: data.accountLabel || '' }, '*');
          }
        } catch {}
        setTimeout(() => { try { window.close(); } catch {} }, 850);
      } catch (e) {
        titleEl.textContent = 'Connection Error';
        msgEl.textContent = e && e.message ? e.message : 'Unable to save Google Drive session.';
        try {
          if (window.opener && !window.opener.closed) {
            window.opener.postMessage({ type: 'docium-oauth-complete', provider: 'gdrive', ok: false, message: msgEl.textContent }, '*');
          }
        } catch {}
      }
    })();
  </script>
</body>
</html>`,
    { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}

async function fetchGoogleAccountProfile(accessToken: string): Promise<{ email: string; accountLabel: string }> {
  let email = '';
  let displayName = '';
  try {
    const res = await fetch(
      `${GOOGLE_DRIVE_OAUTH_CONFIG.apiBaseUrl}/about?fields=user(displayName,emailAddress)`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (res.ok) {
      const json = (await res.json()) as { user?: { displayName?: string; emailAddress?: string } };
      email = json.user?.emailAddress || '';
      displayName = json.user?.displayName || '';
    }
  } catch {
    // non-fatal
  }
  return {
    email,
    accountLabel: email || displayName || 'Google Drive',
  };
}

function persistGoogleCredential(params: {
  accessToken: string;
  refreshToken?: string;
  expiresIn?: number;
  scope?: string;
  authMode: 'oauth_code' | 'oauth_token';
  email: string;
  accountLabel: string;
}) {
  const nowIso = new Date().toISOString();
  const expiresAt =
    typeof params.expiresIn === 'number' && params.expiresIn > 0
      ? Date.now() + params.expiresIn * 1000
      : undefined;

  saveStoredIntegrationCredential('gdrive', {
    accessToken: params.accessToken,
    refreshToken: params.refreshToken,
    expiresAt,
    tokenType: 'Bearer',
    scope: params.scope || GOOGLE_DRIVE_OAUTH_CONFIG.scope,
    authMode: params.authMode,
    accountLabel: params.accountLabel,
    email: params.email,
    updatedAt: nowIso,
  });

  const curSettings = (getAuthoritativeState().settings || {}) as Record<string, unknown>;
  const curIntegrations = {
    ...((curSettings.integrations as Record<string, Record<string, unknown>> | undefined) || {}),
  };
  curIntegrations.gdrive = {
    ...(curIntegrations.gdrive || {}),
    connected: true,
    accountLabel: params.accountLabel,
    connectedAt: nowIso,
  };
  patchSettings({ integrations: curIntegrations });
}

export async function GET(req: NextRequest) {
  const secErr = verifyLocalApiRequest(req);
  if (secErr) return secErr;

  const errParam = req.nextUrl.searchParams.get('error');
  if (errParam) {
    return renderResultHtml(
      false,
      req.nextUrl.searchParams.get('error_description') || errParam
    );
  }

  const code = req.nextUrl.searchParams.get('code');
  const state = req.nextUrl.searchParams.get('state') || '';

  // No ?code= parameter means Google returned #access_token=... in URL fragment (zero-secret public flow)
  if (!code) {
    return renderFragmentCaptureHtml();
  }

  const pending = consumePendingOAuthState(state);
  if (!pending || pending.provider !== 'gdrive') {
    return renderResultHtml(false, 'Invalid or expired Google OAuth session state.');
  }

  const clientSecret = getOptionalClientSecret('gdrive');
  if (!clientSecret) {
    return renderResultHtml(false, 'Google Client Secret is not configured for authorization code exchange.');
  }

  try {
    const form = new URLSearchParams({
      code,
      client_id: GOOGLE_DRIVE_OAUTH_CONFIG.clientId,
      client_secret: clientSecret,
      redirect_uri: pending.redirectUri,
      grant_type: 'authorization_code',
    });
    if (pending.codeVerifier) {
      form.set('code_verifier', pending.codeVerifier);
    }

    const tokenRes = await fetch(GOOGLE_DRIVE_OAUTH_CONFIG.tokenUri, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });
    const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      scope?: string;
      error?: string;
      error_description?: string;
    };

    if (!tokenRes.ok || !tokenJson.access_token) {
      return renderResultHtml(
        false,
        tokenJson.error_description || tokenJson.error || 'Failed to exchange Google authorization code.'
      );
    }

    const profile = await fetchGoogleAccountProfile(tokenJson.access_token);
    persistGoogleCredential({
      accessToken: tokenJson.access_token,
      refreshToken: tokenJson.refresh_token,
      expiresIn: tokenJson.expires_in,
      scope: tokenJson.scope,
      authMode: 'oauth_code',
      email: profile.email,
      accountLabel: profile.accountLabel,
    });

    return renderResultHtml(
      true,
      `Linked ${profile.accountLabel} with read-only access. You can close this window.`,
      profile.accountLabel
    );
  } catch (err) {
    return renderResultHtml(false, err instanceof Error ? err.message : 'Google Drive OAuth error');
  }
}

export async function POST(req: NextRequest) {
  const secErr = verifyLocalApiRequest(req);
  if (secErr) return secErr;

  try {
    const body = (await req.json()) as {
      access_token?: string;
      expires_in?: number;
      state?: string;
      scope?: string;
    };

    const accessToken = (body.access_token || '').trim();
    const state = (body.state || '').trim();
    if (!accessToken || !state) {
      return NextResponse.json({ ok: false, error: 'Missing access_token or state' }, { status: 400 });
    }

    const pending = consumePendingOAuthState(state);
    if (!pending || pending.provider !== 'gdrive') {
      return NextResponse.json({ ok: false, error: 'Invalid or expired OAuth state' }, { status: 400 });
    }

    const profile = await fetchGoogleAccountProfile(accessToken);
    persistGoogleCredential({
      accessToken,
      expiresIn: body.expires_in,
      scope: body.scope,
      authMode: 'oauth_token',
      email: profile.email,
      accountLabel: profile.accountLabel,
    });

    return NextResponse.json({
      ok: true,
      accountLabel: profile.accountLabel,
      email: profile.email,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Failed saving Google Drive session' },
      { status: 500 }
    );
  }
}
