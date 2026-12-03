import { NextRequest, NextResponse } from 'next/server';
import { readBinaryAsset } from '@/lib/core/workspaceCore';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ assetId: string }> }
) {
  const { assetId } = await context.params;
  const asset = readBinaryAsset(assetId);
  if (!asset) {
    return NextResponse.json({ error: 'Asset not found' }, { status: 404 });
  }
  return new NextResponse(new Uint8Array(asset.bytes), {
    status: 200,
    headers: {
      'Content-Type': asset.mime,
      'Content-Length': String(asset.bytes.byteLength),
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}

