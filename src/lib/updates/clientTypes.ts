'use client';

export type InstallType =
  | 'windows-inno'
  | 'windows-portable'
  | 'macos-app'
  | 'linux-tarball'
  | 'git-checkout'
  | 'docker-or-custom';

export type UpdatePhase =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'ready'
  | 'applying'
  | 'up_to_date'
  | 'error'
  | 'unsupported';

export interface ClientUpdateStatus {
  currentVersion: string;
  installType: InstallType;
  supported: boolean;
  supportsAutoApply: boolean;
  repoSlug: string;
  phase: UpdatePhase;
  availableVersion: string | null;
  releaseName: string | null;
  releaseNotes: string | null;
  releaseUrl: string | null;
  publishedAt: string | null;
  assetName: string | null;
  assetUrl: string | null;
  expectedSha256: string | null;
  stagedFilePath: string | null;
  downloadedBytes: number;
  totalBytes: number;
  lastCheckedAt: string | null;
  error: string | null;
  dismissedVersion: string | null;
  applyMessage: string | null;
}

export const INSTALL_TYPE_LABELS: Record<InstallType, string> = {
  'windows-inno': 'Windows Installer (Inno Setup)',
  'windows-portable': 'Windows Portable ZIP',
  'macos-app': 'macOS App Bundle (.app)',
  'linux-tarball': 'Linux Tarball (.tar.gz)',
  'git-checkout': 'Git Source Checkout',
  'docker-or-custom': 'Custom / Container Runtime',
};

const UPDATE_STATUS_EVENT = 'docium-update-status-change';
const APPLY_REQUEST_EVENT = 'docium-update-apply-request';

export function dispatchClientUpdateStatus(status: ClientUpdateStatus): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<ClientUpdateStatus>(UPDATE_STATUS_EVENT, { detail: status }));
}

export function subscribeClientUpdateStatus(
  handler: (status: ClientUpdateStatus) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (ev: Event) => {
    const custom = ev as CustomEvent<ClientUpdateStatus>;
    if (custom.detail) handler(custom.detail);
  };
  window.addEventListener(UPDATE_STATUS_EVENT, listener);
  return () => window.removeEventListener(UPDATE_STATUS_EVENT, listener);
}

export function requestLiveApplyWithOverlay(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(APPLY_REQUEST_EVENT));
}

export function subscribeLiveApplyRequest(handler: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = () => handler();
  window.addEventListener(APPLY_REQUEST_EVENT, listener);
  return () => window.removeEventListener(APPLY_REQUEST_EVENT, listener);
}

export async function fetchUpdateStatus(options?: {
  check?: boolean;
  autoDownload?: boolean;
}): Promise<ClientUpdateStatus | null> {
  const params = new URLSearchParams();
  if (options?.check) params.set('check', '1');
  if (options?.autoDownload) params.set('autoDownload', '1');
  const qs = params.toString();
  const res = await fetch(`/api/updates/status${qs ? `?${qs}` : ''}`, { cache: 'no-store' });
  if (!res.ok) return null;
  const data = (await res.json()) as { ok?: boolean; status?: ClientUpdateStatus };
  if (data.status) {
    dispatchClientUpdateStatus(data.status);
    return data.status;
  }
  return null;
}

export async function postUpdateAction(body: {
  action: 'check' | 'download' | 'apply' | 'dismiss';
  force?: boolean;
  autoDownload?: boolean;
  version?: string;
}): Promise<{ ok: boolean; error?: string; status?: ClientUpdateStatus }> {
  const res = await fetch('/api/updates/status', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    status?: ClientUpdateStatus;
  };
  if (data.status) {
    dispatchClientUpdateStatus(data.status);
  }
  return {
    ok: Boolean(res.ok && data.ok !== false),
    error: data.error,
    status: data.status,
  };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val >= 10 || idx === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
}
