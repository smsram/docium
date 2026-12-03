import { NextRequest, NextResponse } from 'next/server';
import { verifyLocalApiRequest } from '@/lib/core/localSecurity';
import {
  createPendingOAuthState,
  createPkcePair,
  getOptionalClientSecret,
  GOOGLE_DRIVE_OAUTH_CONFIG,
  resolveGoogleRedirectUri,
} from '@/lib/integrations/oauthConfig';

export async function GET(req: NextRequest) {
  const secErr = verifyLocalApiRequest(req);
  if (secErr) return secErr;

  const openerOrigin = req.nextUrl.searchParams.get('openerOrigin') || req.nextUrl.origin;
  const redirectUri = resolveGoogleRedirectUri(openerOrigin || req.nextUrl.origin);
  const clientSecret = getOptionalClientSecret('gdrive');

  const authUrl = new URL(GOOGLE_DRIVE_OAUTH_CONFIG.authUri);
  authUrl.searchParams.set('client_id', GOOGLE_DRIVE_OAUTH_CONFIG.clientId);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('scope', GOOGLE_DRIVE_OAUTH_CONFIG.scope);
  authUrl.searchParams.set('include_granted_scopes', 'true');
  authUrl.searchParams.set('prompt', 'consent');

  if (clientSecret) {
    // Full Authorization Code + PKCE + Offline Refresh when optional secret is configured locally
    const { codeVerifier, codeChallenge } = createPkcePair();
    const state = createPendingOAuthState({
      provider: 'gdrive',
      codeVerifier,
      redirectUri,
      openerOrigin,
    });
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('access_type', 'offline');
    authUrl.searchParams.set('code_challenge', codeChallenge);
    authUrl.searchParams.set('code_challenge_method', 'S256');
    authUrl.searchParams.set('state', state);
  } else {
    // Zero-secret browser redirect flow so Google OAuth works safely without exposing client_secret in repo
    const state = createPendingOAuthState({
      provider: 'gdrive',
      redirectUri,
      openerOrigin,
    });
    authUrl.searchParams.set('response_type', 'token');
    authUrl.searchParams.set('state', state);
  }

  return NextResponse.redirect(authUrl.toString());
}
