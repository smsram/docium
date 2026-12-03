import { NextRequest, NextResponse } from 'next/server';
import { validateUrl } from '@/lib/ai/security/ssrfGuard';
import { sniffImageMimeFromBuffer } from '@/lib/ai/tools/imageGenTools';

export async function GET(req: NextRequest) {
  const rawUrl = req.nextUrl.searchParams.get('url')?.trim() || '';
  const validation = validateUrl(rawUrl);
  if (!validation.valid || !validation.sanitizedUrl) {
    return NextResponse.json(
      { error: validation.reason || 'Invalid or blocked image URL' },
      { status: 400 }
    );
  }

  try {
    const targetOrigin = new URL(validation.sanitizedUrl).origin;
    const baseHeaders: Record<string, string> = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Accept: 'image/avif,image/webp,image/apng,image/png,image/jpeg,image/svg+xml,image/*,*/*;q=0.8',
      'Sec-Fetch-Dest': 'image',
      'Sec-Fetch-Mode': 'no-cors',
    };

    let res = await fetch(validation.sanitizedUrl, {
      method: 'GET',
      redirect: 'follow',
      headers: {
        ...baseHeaders,
        Referer: `${targetOrigin}/`,
      },
      signal: AbortSignal.timeout(12_000),
    });

    if (res.status === 401 || res.status === 403) {
      res = await fetch(validation.sanitizedUrl, {
        method: 'GET',
        redirect: 'follow',
        headers: baseHeaders,
        signal: AbortSignal.timeout(12_000),
      });
    }

    if (!res.ok) {
      return NextResponse.json({ error: `Upstream returned HTTP ${res.status}` }, { status: 502 });
    }

    const redirectedValidation = validateUrl(res.url);
    if (!redirectedValidation.valid) {
      return NextResponse.json({ error: 'Blocked redirect target' }, { status: 403 });
    }

    const headerCt = (res.headers.get('content-type') || '').toLowerCase();
    if (headerCt.includes('text/html') || headerCt.includes('application/json')) {
      return NextResponse.json({ error: 'URL did not return an image' }, { status: 415 });
    }

    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0 || buf.length > 8 * 1024 * 1024) {
      return NextResponse.json({ error: 'Invalid image payload size' }, { status: 415 });
    }

    const sniffed = sniffImageMimeFromBuffer(buf, headerCt);
    if (!sniffed) {
      return NextResponse.json({ error: 'Invalid image binary' }, { status: 415 });
    }

    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        'Content-Type': sniffed,
        'Content-Length': String(buf.byteLength),
        'Cache-Control': 'public, max-age=86400',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to proxy remote image' },
      { status: 502 }
    );
  }
}

