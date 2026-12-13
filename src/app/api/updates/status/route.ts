import { connection, NextRequest, NextResponse } from 'next/server';
import { verifyLocalApiRequest } from '@/lib/core/localSecurity';
import {
  applyStagedUpdate,
  checkForUpdates,
  dismissAvailableUpdate,
  downloadStagedUpdate,
  getUpdateStatus,
} from '@/lib/updates/autoUpdater';

export async function GET(req: NextRequest) {
  await connection();
  const denied = verifyLocalApiRequest(req);
  if (denied) return denied;

  const autoCheck = req.nextUrl.searchParams.get('check') === '1';
  const autoDownload = req.nextUrl.searchParams.get('autoDownload') === '1';

  const status = autoCheck
    ? await checkForUpdates({ force: false, autoDownload })
    : getUpdateStatus();

  return NextResponse.json({
    ok: true,
    status,
  });
}

export async function POST(req: NextRequest) {
  const denied = verifyLocalApiRequest(req);
  if (denied) return denied;

  try {
    const body = (await req.json().catch(() => ({}))) as {
      action?: 'check' | 'download' | 'apply' | 'dismiss';
      force?: boolean;
      autoDownload?: boolean;
      version?: string;
    };

    const action = body.action || 'check';
    if (action === 'check') {
      const status = await checkForUpdates({
        force: Boolean(body.force),
        autoDownload: Boolean(body.autoDownload),
      });
      return NextResponse.json({ ok: true, status });
    }

    if (action === 'download') {
      const status = await downloadStagedUpdate();
      return NextResponse.json({ ok: status.phase !== 'error', status });
    }

    if (action === 'apply') {
      const status = await applyStagedUpdate();
      return NextResponse.json({ ok: true, status });
    }

    if (action === 'dismiss') {
      const status = dismissAvailableUpdate(body.version);
      return NextResponse.json({ ok: true, status });
    }

    return NextResponse.json(
      { ok: false, error: `Unsupported action: ${String(action)}` },
      { status: 400 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to process update action',
        status: getUpdateStatus(),
      },
      { status: 500 }
    );
  }
}
