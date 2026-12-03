import { NextRequest, NextResponse } from 'next/server';
import { verifyLocalApiRequest } from '@/lib/core/localSecurity';
import {
  deleteDiskItem,
  findDiskItemById,
  mergeDiskSnapshots,
  readDiskWorkspace,
  upsertDiskItem,
  writeDiskWorkspace,
} from '@/lib/storage/workspaceDiskStore';

export async function GET(req: NextRequest) {
  const secErr = verifyLocalApiRequest(req);
  if (secErr) return secErr;

  try {
    const id = req.nextUrl.searchParams.get('id');
    if (id) {
      const item = findDiskItemById(id);
      if (!item) {
        return NextResponse.json({ error: 'Item not found' }, { status: 404 });
      }
      return NextResponse.json({ item });
    }
    const snapshot = readDiskWorkspace();
    return NextResponse.json(snapshot);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed reading workspace' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const secErr = verifyLocalApiRequest(req);
  if (secErr) return secErr;

  try {
    const body = await req.json();
    const action = body?.action as string | undefined;

    if (action === 'upsert_item' && body.item) {
      const next = upsertDiskItem(body.item);
      return NextResponse.json({ ok: true, updatedAt: next.updatedAt });
    }

    if (action === 'delete_item' && typeof body.id === 'string') {
      const next = deleteDiskItem(body.id, Boolean(body.permanent));
      return NextResponse.json({ ok: true, updatedAt: next.updatedAt });
    }

    // Background browser sync: replace disk snapshot or merge safely
    if (action === 'sync_from_browser') {
      const current = readDiskWorkspace();
      const merged = mergeDiskSnapshots(current, {
        deletedIds: body.deletedIds,
        documents: body.documents,
        sheets: body.sheets,
        slides: body.slides,
        pdfs: body.pdfs,
      });
      const saved = writeDiskWorkspace(merged);
      return NextResponse.json(saved);
    }

    // Direct snapshot replace (used sparingly)
    const saved = writeDiskWorkspace({
      version: 1,
      updatedAt: new Date().toISOString(),
      deletedIds: body.deletedIds || {},
      documents: Array.isArray(body.documents) ? body.documents : [],
      sheets: Array.isArray(body.sheets) ? body.sheets : [],
      slides: Array.isArray(body.slides) ? body.slides : [],
      pdfs: Array.isArray(body.pdfs) ? body.pdfs : [],
    });
    return NextResponse.json(saved);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed syncing workspace' },
      { status: 500 }
    );
  }
}

