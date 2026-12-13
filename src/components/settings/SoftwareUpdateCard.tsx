'use client';

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
  Package,
} from 'lucide-react';
import { Toggle } from '@/components/ui/Toggle';
import { useWorkspaceStore } from '@/lib/store';
import {
  ClientUpdateStatus,
  INSTALL_TYPE_LABELS,
  fetchUpdateStatus,
  formatBytes,
  postUpdateAction,
  requestLiveApplyWithOverlay,
  subscribeClientUpdateStatus,
} from '@/lib/updates/clientTypes';

interface SoftwareUpdateCardProps {
  onSaved?: (label: string) => void;
}

export function SoftwareUpdateCard({ onSaved }: SoftwareUpdateCardProps) {
  const generalSettings = useWorkspaceStore((s) => s.generalSettings);
  const updateGeneralSettings = useWorkspaceStore((s) => s.updateGeneralSettings);
  const autoUpdateEnabled = generalSettings?.autoUpdateEnabled ?? true;
  const autoApplyUpdates = generalSettings?.autoApplyUpdates ?? true;

  const [status, setStatus] = useState<ClientUpdateStatus | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    void fetchUpdateStatus().then((st) => {
      if (mounted && st) setStatus(st);
    });
    const unsub = subscribeClientUpdateStatus((st) => {
      if (mounted) setStatus(st);
    });
    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    if (status?.phase !== 'downloading' && status?.phase !== 'checking') return;
    const id = setInterval(() => {
      void fetchUpdateStatus();
    }, 1500);
    return () => clearInterval(id);
  }, [status?.phase]);

  const handleCheckNow = async () => {
    setBusyAction('check');
    try {
      await postUpdateAction({
        action: 'check',
        force: true,
        autoDownload: autoUpdateEnabled,
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadNow = async () => {
    setBusyAction('download');
    try {
      await postUpdateAction({ action: 'download' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleApplyNow = () => {
    requestLiveApplyWithOverlay();
  };

  const progressPct =
    status && status.totalBytes > 0
      ? Math.min(100, Math.round((status.downloadedBytes / status.totalBytes) * 100))
      : 0;

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
            <RefreshCw className="h-4 w-4 text-[var(--primary)]" />
            <span>Software Updates</span>
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Automatically check GitHub Releases ({status?.repoSlug || 'smsram/docium'}), download in background, and update live without losing your data.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {status && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--background)] px-2.5 py-1 text-[11px] font-medium text-[var(--text)]">
              <Package className="h-3 w-3 text-[var(--text-muted)]" />
              <span>v{status.currentVersion}</span>
              <span className="text-[var(--text-muted)]">·</span>
              <span className="text-[var(--text-muted)]">
                {INSTALL_TYPE_LABELS[status.installType]}
              </span>
            </span>
          )}
        </div>
      </div>

      {/* Auto-update settings */}
      <div className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] bg-[var(--background)]/50 px-3.5">
        <div className="flex items-center justify-between gap-4 py-3">
          <div>
            <p className="text-xs font-medium text-[var(--text)]">
              Auto-check &amp; download updates in background
            </p>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
              Periodically checks for new verified releases and stages installers quietly while you work.
            </p>
          </div>
          <Toggle
            checked={autoUpdateEnabled}
            onChange={(checked) => {
              updateGeneralSettings({ autoUpdateEnabled: checked });
              onSaved?.('Saved');
              if (checked) {
                void postUpdateAction({ action: 'check', force: true, autoDownload: true });
              }
            }}
          />
        </div>

        <div className="flex items-center justify-between gap-4 py-3">
          <div>
            <p className="text-xs font-medium text-[var(--text)]">
              Auto-apply downloaded updates live when idle
            </p>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
              Installs verified updates automatically when no AI generation or typing is active, then reloads the app cleanly.
            </p>
          </div>
          <Toggle
            checked={autoApplyUpdates}
            onChange={(checked) => {
              updateGeneralSettings({ autoApplyUpdates: checked });
              onSaved?.('Saved');
            }}
          />
        </div>
      </div>

      {/* Status & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3.5 py-3">
        <div className="space-y-1 min-w-0 flex-1">
          {!status ? (
            <p className="text-xs text-[var(--text-muted)]">Loading update status...</p>
          ) : status.phase === 'unsupported' ? (
            <div className="flex items-start gap-2 text-xs text-[var(--text-muted)]">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5" />
              <span>{status.error}</span>
            </div>
          ) : status.phase === 'downloading' ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--text)]">
                  Downloading v{status.availableVersion} ({status.assetName})...
                </span>
                <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                  {formatBytes(status.downloadedBytes)}
                  {status.totalBytes > 0 ? ` / ${formatBytes(status.totalBytes)} (${progressPct}%)` : ''}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--border)]">
                <div
                  className="h-full bg-[var(--primary)] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          ) : status.phase === 'ready' ? (
            <div className="flex items-start gap-2 text-xs">
              <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-[var(--text)]">
                  Update v{status.availableVersion} verified (SHA-256) and ready to install
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Package: {status.assetName} ({formatBytes(status.downloadedBytes || status.totalBytes)}). All workspace files &amp; settings will be preserved.
                </p>
              </div>
            </div>
          ) : status.phase === 'available' ? (
            <div className="flex items-start gap-2 text-xs">
              <Download className="h-4 w-4 text-[var(--primary)] shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-[var(--text)]">
                  New release v{status.availableVersion} is available
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Package: {status.assetName}
                  {status.totalBytes > 0 ? ` (${formatBytes(status.totalBytes)})` : ''}
                </p>
              </div>
            </div>
          ) : status.phase === 'error' ? (
            <div className="flex items-start gap-2 text-xs text-rose-500">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>{status.error || 'Failed to check or download update.'}</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
              <span>
                {status.phase === 'checking'
                  ? 'Checking GitHub Releases...'
                  : status.phase === 'up_to_date'
                    ? `Docium v${status.currentVersion} is up to date.`
                    : `Ready to check for updates (currently v${status.currentVersion}).`}
              </span>
            </div>
          )}

          {status?.lastCheckedAt && (
            <p className="text-[11px] text-[var(--text-muted)]">
              Last checked: {new Date(status.lastCheckedAt).toLocaleString()}
              {status.releaseUrl && status.availableVersion ? (
                <>
                  {' · '}
                  <a
                    href={status.releaseUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[var(--primary)] hover:underline"
                  >
                    Release notes <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                </>
              ) : null}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {status?.phase === 'available' && status.supported && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleDownloadNow}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download</span>
            </button>
          )}

          {status?.phase === 'ready' && status.supported && (
            <button
              type="button"
              onClick={handleApplyNow}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Update &amp; Reload</span>
            </button>
          )}

          {status?.supported !== false && (
            <button
              type="button"
              disabled={busyAction !== null || status?.phase === 'checking' || status?.phase === 'downloading'}
              onClick={handleCheckNow}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--accent)] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${busyAction === 'check' || status?.phase === 'checking' ? 'animate-spin' : ''}`}
              />
              <span>Check for Updates</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
