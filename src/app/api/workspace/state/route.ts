import { NextRequest, NextResponse } from 'next/server';
import { verifyLocalApiRequest } from '@/lib/core/localSecurity';
import {
  deleteItem,
  getAuthoritativeState,
  migrateFromBrowserState,
  patchSettings,
  saveCollections,
  saveConversations,
  upsertItemOnly,
} from '@/lib/core/workspaceCore';
import { getCurrentRevision } from '@/lib/core/sqliteDb';
import type { AnyWorkspaceItem, WorkspaceConversation } from '@/lib/types';

export async function GET(req: NextRequest) {
  const secErr = verifyLocalApiRequest(req);
  if (secErr) return secErr;

  try {
    const checkRev = req.nextUrl.searchParams.get('checkRevision');
    if (checkRev !== null) {
      return NextResponse.json({
        ok: true,
        revision: getCurrentRevision(),
      });
    }
    const state = getAuthoritativeState();
    return NextResponse.json({ ok: true, state });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Failed reading canonical workspace state' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const secErr = verifyLocalApiRequest(req);
  if (secErr) return secErr;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const action = typeof body?.action === 'string' ? body.action : '';

    if (action === 'upsert_item' && body.item && typeof body.item === 'object') {
      const res = upsertItemOnly(body.item as AnyWorkspaceItem);
      return NextResponse.json({ ok: true, revision: res.revision });
    }

    if (action === 'delete_item' && typeof body.id === 'string') {
      const snap = deleteItem(body.id, Boolean(body.permanent));
      return NextResponse.json({ ok: true, revision: snap.revision });
    }

    if (action === 'save_conversations') {
      const scope = body.scope as 'doc' | 'item' | 'general';
      const scopeId = typeof body.scopeId === 'string' ? body.scopeId : 'general';
      const conversations = Array.isArray(body.conversations)
        ? (body.conversations as WorkspaceConversation[])
        : [];
      if (!scope || !['doc', 'item', 'general'].includes(scope)) {
        return NextResponse.json({ ok: false, error: 'Invalid conversation scope' }, { status: 400 });
      }
      const revision = saveConversations(scope, scopeId, conversations);
      return NextResponse.json({ ok: true, revision });
    }

    if (action === 'save_collections' && body.collections && typeof body.collections === 'object') {
      const revision = saveCollections(body.collections as Record<string, unknown>);
      return NextResponse.json({ ok: true, revision });
    }

    if (action === 'save_settings') {
      const settings =
        body.settings && typeof body.settings === 'object'
          ? (body.settings as Record<string, unknown>)
          : {};
      const explicitSecrets =
        body.secrets && typeof body.secrets === 'object'
          ? (body.secrets as {
              providerKeys?: Record<string, string>;
              clearProviders?: string[];
              cloudflare?: { apiToken?: string; accountId?: string };
              integrations?: Record<string, string>;
              clearIntegrations?: string[];
            })
          : undefined;
      const result = patchSettings(settings, explicitSecrets);
      return NextResponse.json({
        ok: true,
        revision: result.revision,
        secretsSummary: result.secretsSummary,
      });
    }

    if (action === 'migrate_from_browser') {
      const browserState =
        body.browserState && typeof body.browserState === 'object'
          ? (body.browserState as Record<string, unknown>)
          : {};
      const deletedIds =
        body.deletedIds && typeof body.deletedIds === 'object'
          ? (body.deletedIds as Record<string, string>)
          : undefined;
      const authoritative = migrateFromBrowserState({ browserState, deletedIds });
      return NextResponse.json({ ok: true, state: authoritative });
    }

    return NextResponse.json({ ok: false, error: `Unsupported workspace action: ${action}` }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Workspace state mutation failed' },
      { status: 500 }
    );
  }
}

