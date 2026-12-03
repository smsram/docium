import { NextRequest, NextResponse } from 'next/server';

const ALLOWED_LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

function extractHostname(hostOrUrl: string): string {
  try {
    if (hostOrUrl.includes('://')) {
      return new URL(hostOrUrl).hostname.toLowerCase();
    }
    const parsed = new URL(`http://${hostOrUrl}`);
    return parsed.hostname.toLowerCase();
  } catch {
    return '';
  }
}

/**
 * Validates that API calls originate strictly from the local loopback host
 * and (for browser-initiated state mutations) from the same local origin,
 * preventing cross-site CSRF from malicious external websites.
 */
export function verifyLocalApiRequest(req: NextRequest): NextResponse | null {
  const hostHeader = req.headers.get('host') || req.nextUrl.host;
  const hostName = extractHostname(hostHeader);

  // Allow non-loopback only if explicit remote self-hosting flag is enabled
  const allowRemoteHost = process.env.DOCIUM_ALLOW_REMOTE_HOST === '1';
  if (!allowRemoteHost && hostName && !ALLOWED_LOCAL_HOSTS.has(hostName)) {
    return NextResponse.json(
      { ok: false, error: 'Forbidden: non-local host header rejected' },
      { status: 403 }
    );
  }

  const method = req.method.toUpperCase();
  const isMutating = method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';
  if (!isMutating) return null;

  // Block cross-site browser requests explicitly marked by Fetch Metadata
  const fetchSite = (req.headers.get('sec-fetch-site') || '').toLowerCase();
  if (fetchSite === 'cross-site') {
    return NextResponse.json(
      { ok: false, error: 'Forbidden: cross-site mutation rejected' },
      { status: 403 }
    );
  }

  const origin = req.headers.get('origin');
  if (origin) {
    const originHost = extractHostname(origin);
    if (originHost && !ALLOWED_LOCAL_HOSTS.has(originHost) && originHost !== hostName) {
      return NextResponse.json(
        { ok: false, error: 'Forbidden: untrusted Origin rejected' },
        { status: 403 }
      );
    }
    // Enforce matching port when both specify loopback ports to block cross-port local CSRF
    try {
      const originPort = new URL(origin).port || (origin.startsWith('https:') ? '443' : '80');
      const reqPort = req.nextUrl.port || (req.nextUrl.protocol === 'https:' ? '443' : '80');
      if (originPort !== reqPort) {
        return NextResponse.json(
          { ok: false, error: 'Forbidden: Origin port mismatch rejected' },
          { status: 403 }
        );
      }
    } catch {
      return NextResponse.json({ ok: false, error: 'Forbidden: malformed Origin header' }, { status: 403 });
    }
  }

  return null;
}

