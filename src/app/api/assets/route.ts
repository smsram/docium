import { NextRequest, NextResponse } from 'next/server';
import { verifyLocalApiRequest } from '@/lib/core/localSecurity';
import { saveBinaryAsset } from '@/lib/core/workspaceCore';

export async function POST(req: NextRequest) {
  const secErr = verifyLocalApiRequest(req);
  if (secErr) return secErr;

  try {
    const contentType = req.headers.get('content-type') || '';
    if (contentType.includes('multipart/form-data')) {
      const form = await req.formData();
      const file = form.get('file');
      if (!file || !(file instanceof Blob)) {
        return NextResponse.json({ ok: false, error: 'Missing file field' }, { status: 400 });
      }
      const bytes = Buffer.from(await file.arrayBuffer());
      const saved = saveBinaryAsset(bytes, file.type || 'application/octet-stream');
      return NextResponse.json({ ok: true, ...saved });
    }

    const body = (await req.json()) as { dataUri?: string; base64?: string; mime?: string };
    if (typeof body.dataUri === 'string') {
      const m = body.dataUri.match(/^data:([^;]+);base64,([\s\S]+)$/);
      if (!m) {
        return NextResponse.json({ ok: false, error: 'Invalid dataUri' }, { status: 400 });
      }
      const saved = saveBinaryAsset(Buffer.from(m[2], 'base64'), m[1]);
      return NextResponse.json({ ok: true, ...saved });
    }
    if (typeof body.base64 === 'string') {
      const saved = saveBinaryAsset(Buffer.from(body.base64, 'base64'), body.mime || 'application/octet-stream');
      return NextResponse.json({ ok: true, ...saved });
    }
    return NextResponse.json({ ok: false, error: 'Unsupported payload' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Asset upload failed' },
      { status: 500 }
    );
  }
}

