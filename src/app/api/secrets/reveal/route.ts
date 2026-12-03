import { NextRequest, NextResponse } from 'next/server';
import { verifyLocalApiRequest } from '@/lib/core/localSecurity';
import {
  getCloudflareSecret,
  getIntegrationSecret,
  getProviderSecret,
  getRedactedSecretsSummary,
  setCloudflareSecret,
  setIntegrationSecretsBatch,
  setProviderSecret,
  setProviderSecretsBatch,
} from '@/lib/core/secretsStore';

export async function POST(req: NextRequest) {
  const secErr = verifyLocalApiRequest(req);
  if (secErr) return secErr;

  try {
    const body = (await req.json()) as {
      action?: 'reveal' | 'save' | 'clear';
      providerId?: string;
      integrationId?: string;
      apiKey?: string;
      accountId?: string;
      secret?: string;
    };

    const action = body.action || 'reveal';

    if (action === 'clear') {
      if (body.providerId) {
        if (body.providerId === 'cloudflare') {
          setCloudflareSecret({ apiToken: '', accountId: body.accountId ?? '' }, true);
        } else {
          setProviderSecretsBatch({}, [body.providerId]);
        }
      }
      if (body.integrationId) {
        setIntegrationSecretsBatch({}, [body.integrationId]);
      }
      return NextResponse.json({ ok: true, secretsSummary: getRedactedSecretsSummary() });
    }

    if (action === 'save') {
      if (body.providerId) {
        if (body.providerId === 'cloudflare') {
          setCloudflareSecret(
            {
              apiToken: body.apiKey,
              accountId: body.accountId,
            },
            body.apiKey === ''
          );
        } else if (typeof body.apiKey === 'string') {
          setProviderSecret(body.providerId, body.apiKey);
        }
      }
      if (body.integrationId && typeof body.secret === 'string') {
        if (!body.secret.trim()) {
          setIntegrationSecretsBatch({}, [body.integrationId]);
        } else {
          setIntegrationSecretsBatch({ [body.integrationId]: body.secret });
        }
      }
      return NextResponse.json({ ok: true, secretsSummary: getRedactedSecretsSummary() });
    }

    // Default: reveal saved local secret on explicit user click
    if (body.providerId) {
      let apiKey = getProviderSecret(body.providerId);
      let accountId = '';
      if (body.providerId === 'cloudflare' || body.providerId === 'cloudflare-flux') {
        const cf = getCloudflareSecret();
        if (body.providerId === 'cloudflare' && !apiKey && cf.apiToken) {
          apiKey = cf.apiToken;
        }
        accountId = cf.accountId || '';
      }
      return NextResponse.json({ ok: true, apiKey, accountId });
    }

    if (body.integrationId) {
      return NextResponse.json({
        ok: true,
        secret: getIntegrationSecret(body.integrationId),
      });
    }

    return NextResponse.json({ ok: false, error: 'providerId or integrationId is required' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Secrets operation failed' },
      { status: 500 }
    );
  }
}

