'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Download, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { useWorkspaceStore } from '@/lib/store';
import { streamingSessionManager } from '@/lib/ai/streamingSession';
import {
  ClientUpdateStatus,
  fetchUpdateStatus,
  formatBytes,
  postUpdateAction,
  subscribeClientUpdateStatus,
  subscribeLiveApplyRequest,
} from '@/lib/updates/clientTypes';

const INITIAL_CHECK_DELAY_MS = 8_000;
const PERIODIC_CHECK_INTERVAL_MS = 30 * 60 * 1000;
const DOWNLOAD_POLL_INTERVAL_MS = 2_000;
const IDLE_REQUIRED_MS = 3_500;
const AUTO_APPLY_COUNTDOWN_SEC = 5;

export function AutoUpdateManager() {
  const pathname = usePathname();
  const generalSettings = useWorkspaceStore((s) => s.generalSettings);
  const autoUpdateEnabled = generalSettings?.autoUpdateEnabled ?? true;
  const autoApplyUpdates = generalSettings?.autoApplyUpdates ?? true;

  const [status, setStatus] = useState<ClientUpdateStatus | null>(null);
  const [countdownSec, setCountdownSec] = useState<number | null>(null);
  const [applyingOverlay, setApplyingOverlay] = useState<{
    active: boolean;
    targetVersion: string;
    detail: string;
    timedOut: boolean;
    error: string | null;
  }>({
    active: false,
    targetVersion: '',
    detail: '',
    timedOut: false,
    error: null,
  });

  const lastActivityRef = useRef<number>(0);
  const applyTriggeredRef = useRef<boolean>(false);

  // Track user keyboard/pointer interaction so auto-apply never interrupts active editing
  useEffect(() => {
    lastActivityRef.current = Date.now();
    const touch = () => {
      lastActivityRef.current = Date.now();
      setCountdownSec((prev) => (prev !== null ? null : prev));
    };
    window.addEventListener('keydown', touch, { passive: true });
    window.addEventListener('input', touch, { passive: true });
    window.addEventListener('pointerdown', touch, { passive: true });
    return () => {
      window.removeEventListener('keydown', touch);
      window.removeEventListener('input', touch);
      window.removeEventListener('pointerdown', touch);
    };
  }, []);

  // Subscribe to shared update status notifications from Settings or polling
  useEffect(() => {
    void fetchUpdateStatus();
    const unsub = subscribeClientUpdateStatus((next) => {
      setStatus(next);
    });
    return unsub;
  }, []);

  // Initial & periodic background checks when enabled
  useEffect(() => {
    if (!autoUpdateEnabled) return;

    const initialTimer = setTimeout(() => {
      void fetchUpdateStatus({ check: true, autoDownload: true });
    }, INITIAL_CHECK_DELAY_MS);

    const periodic = setInterval(() => {
      void fetchUpdateStatus({ check: true, autoDownload: true });
    }, PERIODIC_CHECK_INTERVAL_MS);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(periodic);
    };
  }, [autoUpdateEnabled]);

  // Poll download progress until staged & verified
  useEffect(() => {
    if (status?.phase !== 'downloading' && status?.phase !== 'checking') return;
    const id = setInterval(() => {
      void fetchUpdateStatus();
    }, DOWNLOAD_POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, [status?.phase]);

  const applyAndReconnect = useCallback(async (versionHint?: string | null) => {
    if (applyTriggeredRef.current) return;
    applyTriggeredRef.current = true;
    setCountdownSec(null);

    const targetVersion = versionHint || status?.availableVersion || 'latest';
    setApplyingOverlay({
      active: true,
      targetVersion,
      detail: 'Preparing update and preserving workspace data...',
      timedOut: false,
      error: null,
    });

    let baselineInstanceId: string | null = null;
    try {
      const hRes = await fetch('/api/health', { cache: 'no-store' });
      if (hRes.ok) {
        const hJson = (await hRes.json()) as { instanceId?: string };
        baselineInstanceId = hJson.instanceId || null;
      }
    } catch {
      // non-fatal
    }

    const res = await postUpdateAction({ action: 'apply' });
    if (!res.ok) {
      applyTriggeredRef.current = false;
      setApplyingOverlay({
        active: false,
        targetVersion: '',
        detail: '',
        timedOut: false,
        error: res.error || 'Failed to launch live updater',
      });
      return;
    }

    setApplyingOverlay((prev) => ({
      ...prev,
      detail: 'Installing verified update package and restarting Docium server...',
    }));

    let seenDisconnect = false;
    const startedAt = Date.now();
    const maxWaitMs = 90_000;

    const poll = async () => {
      if (Date.now() - startedAt > maxWaitMs) {
        setApplyingOverlay((prev) => ({
          ...prev,
          detail: 'Server restart is taking longer than expected. You can reload manually.',
          timedOut: true,
        }));
        return;
      }

      try {
        const controller = new AbortController();
        const tid = setTimeout(() => controller.abort(), 1500);
        const hRes = await fetch('/api/health', {
          cache: 'no-store',
          signal: controller.signal,
        }).finally(() => clearTimeout(tid));

        if (hRes.ok) {
          const data = (await hRes.json()) as {
            ok?: boolean;
            instanceId?: string;
            version?: string;
          };
          const instanceChanged =
            Boolean(baselineInstanceId) &&
            Boolean(data.instanceId) &&
            data.instanceId !== baselineInstanceId;
          if (data.ok && (instanceChanged || seenDisconnect)) {
            setApplyingOverlay((prev) => ({
              ...prev,
              detail: `Connected to Docium v${data.version || targetVersion} — reloading workspace...`,
            }));
            setTimeout(() => {
              window.location.reload();
            }, 350);
            return;
          }
        } else {
          seenDisconnect = true;
        }
      } catch {
        seenDisconnect = true;
      }

      setTimeout(() => {
        void poll();
      }, 650);
    };

    // Wait briefly so the old server receives its shutdown trigger
    setTimeout(() => {
      void poll();
    }, 1200);
  }, [status?.availableVersion]);

  // Allow Settings > General button to invoke the exact same live overlay flow
  useEffect(() => {
    return subscribeLiveApplyRequest(() => {
      void applyAndReconnect(status?.availableVersion);
    });
  }, [applyAndReconnect, status?.availableVersion]);

  // Monitor idle state when an update is verified and ready for live auto-apply
  useEffect(() => {
    if (
      !autoApplyUpdates ||
      !status ||
      status.phase !== 'ready' ||
      !status.supported ||
      !status.availableVersion ||
      status.dismissedVersion === status.availableVersion ||
      applyingOverlay.active ||
      applyTriggeredRef.current
    ) {
      return;
    }

    const checkIdle = setInterval(() => {
      const idleElapsed = Date.now() - lastActivityRef.current;
      const streaming = streamingSessionManager.hasActiveStreams();
      if (!streaming && idleElapsed >= IDLE_REQUIRED_MS) {
        setCountdownSec((prev) => (prev === null ? AUTO_APPLY_COUNTDOWN_SEC : prev));
      }
    }, 1000);

    return () => clearInterval(checkIdle);
  }, [autoApplyUpdates, status, applyingOverlay.active]);

  // Tick down auto-apply countdown and cancel automatically if AI starts streaming
  useEffect(() => {
    if (countdownSec === null) return;
    if (streamingSessionManager.hasActiveStreams()) {
      setCountdownSec(null);
      return;
    }
    if (countdownSec <= 0) {
      void applyAndReconnect(status?.availableVersion);
      return;
    }
    const timer = setTimeout(() => {
      setCountdownSec((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => clearTimeout(timer);
  }, [countdownSec, applyAndReconnect, status?.availableVersion]);

  const handleDismiss = async () => {
    setCountdownSec(null);
    await postUpdateAction({
      action: 'dismiss',
      version: status?.availableVersion || undefined,
    });
  };

  if (applyingOverlay.active) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Updating Docium"
        className="fixed inset-0 z-[9999] flex items-center justify-center bg-[var(--background)]/90 backdrop-blur-sm p-4"
      >
        <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xl text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--primary)]/15 text-[var(--primary)]">
            <RefreshCw className={`h-6 w-6 ${applyingOverlay.timedOut ? '' : 'animate-spin'}`} />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-[var(--text)]">
              Updating Docium to v{applyingOverlay.targetVersion}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">{applyingOverlay.detail}</p>
          </div>
          {applyingOverlay.timedOut && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--primary)] px-4 py-2 text-xs font-medium text-white hover:opacity-90"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Reload Workspace</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const isOnGeneralSettingsPage = pathname === '/settings/general';
  const showToast =
    status &&
    status.supported &&
    status.phase === 'ready' &&
    status.availableVersion &&
    status.dismissedVersion !== status.availableVersion &&
    (!isOnGeneralSettingsPage || countdownSec !== null);

  if (!showToast && (status?.phase !== 'downloading' || isOnGeneralSettingsPage)) {
    return null;
  }

  return (
    <div className="fixed bottom-4 right-4 z-[9990] max-w-sm">
      {status.phase === 'downloading' && autoUpdateEnabled ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md px-3.5 py-2.5 shadow-lg flex items-center gap-2.5 text-xs">
          <Download className="h-3.5 w-3.5 text-[var(--primary)] animate-pulse shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="font-medium text-[var(--text)] truncate">
              Downloading Docium v{status.availableVersion}
            </p>
            <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
              {formatBytes(status.downloadedBytes)}
              {status.totalBytes > 0 ? ` / ${formatBytes(status.totalBytes)}` : ''}
            </p>
          </div>
        </div>
      ) : showToast ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md p-3.5 shadow-xl space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-[var(--text)]">
                  Docium v{status.availableVersion} Ready
                </p>
                <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                  {countdownSec !== null
                    ? `Applying live update in ${countdownSec}s...`
                    : 'Verified and staged. Apply now without losing your work.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Later"
              className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--accent)] hover:text-[var(--text)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleDismiss}
              className="rounded-lg border border-[var(--border)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--accent)]"
            >
              Later
            </button>
            <button
              type="button"
              onClick={() => void applyAndReconnect(status.availableVersion)}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--primary)] px-2.5 py-1 text-[11px] font-medium text-white hover:opacity-90"
            >
              <RefreshCw className="h-3 w-3" />
              <span>{countdownSec !== null ? 'Apply Now' : 'Update & Reload'}</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
