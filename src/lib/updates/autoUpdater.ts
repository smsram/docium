import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import {
  ensureDirExists,
  getRuntimeMetaDir,
  getUpdateStateFilePath,
  getUpdatesDir,
} from '@/lib/core/storagePaths';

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

export interface UpdateStatus {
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

export interface GitHubReleaseAsset {
  name: string;
  browser_download_url: string;
  size?: number;
  digest?: string | null;
}

export interface GitHubReleasePayload {
  tag_name: string;
  name?: string;
  body?: string;
  html_url?: string;
  published_at?: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: GitHubReleaseAsset[];
}

interface PersistedUpdateMeta {
  lastCheckedAt?: string | null;
  availableVersion?: string | null;
  releaseName?: string | null;
  releaseNotes?: string | null;
  releaseUrl?: string | null;
  publishedAt?: string | null;
  assetName?: string | null;
  assetUrl?: string | null;
  expectedSha256?: string | null;
  stagedFilePath?: string | null;
  totalBytes?: number;
  dismissedVersion?: string | null;
}

interface RuntimeMeta {
  app?: string;
  instanceId?: string;
  pid?: number;
  port?: number;
}

const VALID_INSTALL_TYPES = new Set<InstallType>([
  'windows-inno',
  'windows-portable',
  'macos-app',
  'linux-tarball',
  'git-checkout',
  'docker-or-custom',
]);

const GLOBAL_UPDATER_KEY = '__dociumAutoUpdaterState__';
const DEFAULT_CHECK_INTERVAL_MS = 30 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 20_000;
const DOWNLOAD_TIMEOUT_MS = 10 * 60 * 1000;

export function getAppRootDir(): string {
  if (process.env.DOCIUM_APP_ROOT_OVERRIDE?.trim()) {
    return path.resolve(/*turbopackIgnore: true*/ process.env.DOCIUM_APP_ROOT_OVERRIDE.trim());
  }
  return path.resolve(/*turbopackIgnore: true*/ process.cwd());
}

export function getConfiguredRepoSlug(): string {
  const envRepo = process.env.DOCIUM_GITHUB_REPO?.trim();
  if (envRepo && /^[\w.-]+\/[\w.-]+$/.test(envRepo)) return envRepo;
  try {
    const pkgPath = path.join(getAppRootDir(), 'package.json');
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as {
        repository?: string | { url?: string };
        homepage?: string;
      };
      const rawUrl =
        typeof pkg.repository === 'string'
          ? pkg.repository
          : pkg.repository?.url || pkg.homepage || '';
      const match = rawUrl.match(/github\.com[/:]([\w.-]+\/[\w.-]+?)(?:\.git)?(?:[/?#]|$)/i);
      if (match?.[1]) return match[1];
    }
  } catch {
    // fallback below
  }
  return 'smsram/docium';
}

export function getCurrentAppVersion(): string {
  try {
    const pkgPath = path.join(getAppRootDir(), 'package.json');
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version?: unknown };
      if (typeof pkg.version === 'string' && pkg.version.trim()) {
        return normalizeVersionString(pkg.version);
      }
    }
  } catch {
    // fallback below
  }
  return '0.1.0';
}

export function normalizeVersionString(version: string): string {
  return version.trim().replace(/^[vV]+/, '').split('+')[0] || '0.0.0';
}

interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
}

function parseSemver(raw: string): ParsedSemver {
  const cleaned = normalizeVersionString(raw);
  const hyphenIdx = cleaned.indexOf('-');
  const corePart = hyphenIdx >= 0 ? cleaned.slice(0, hyphenIdx) : cleaned;
  const prePart = hyphenIdx >= 0 ? cleaned.slice(hyphenIdx + 1) : '';
  const nums = corePart.split('.').map((part) => {
    const n = Number.parseInt(part.replace(/[^\d].*$/, ''), 10);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  });
  return {
    major: nums[0] ?? 0,
    minor: nums[1] ?? 0,
    patch: nums[2] ?? 0,
    prerelease: prePart ? prePart.split('.').filter(Boolean) : [],
  };
}

/**
 * Returns > 0 if `a > b`, < 0 if `a < b`, 0 if equal.
 */
export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (pa.major !== pb.major) return pa.major - pb.major;
  if (pa.minor !== pb.minor) return pa.minor - pb.minor;
  if (pa.patch !== pb.patch) return pa.patch - pb.patch;

  if (pa.prerelease.length === 0 && pb.prerelease.length === 0) return 0;
  if (pa.prerelease.length === 0) return 1;
  if (pb.prerelease.length === 0) return -1;

  const len = Math.max(pa.prerelease.length, pb.prerelease.length);
  for (let i = 0; i < len; i++) {
    const sa = pa.prerelease[i];
    const sb = pb.prerelease[i];
    if (sa === undefined) return -1;
    if (sb === undefined) return 1;
    const na = /^\d+$/.test(sa) ? Number(sa) : null;
    const nb = /^\d+$/.test(sb) ? Number(sb) : null;
    if (na !== null && nb !== null) {
      if (na !== nb) return na - nb;
    } else if (na !== null) {
      return -1;
    } else if (nb !== null) {
      return 1;
    } else if (sa !== sb) {
      return sa < sb ? -1 : 1;
    }
  }
  return 0;
}

function hasGitMarker(dirPath: string): boolean {
  let current = dirPath;
  for (let i = 0; i < 4; i++) {
    if (fs.existsSync(path.join(current, '.git'))) return true;
    const parent = path.dirname(current);
    if (!parent || parent === current) break;
    current = parent;
  }
  return false;
}

function hasWindowsInnoRegistryEntry(appRoot: string): boolean {
  if (process.platform !== 'win32') return false;
  if (fs.existsSync(path.join(appRoot, 'unins000.exe'))) return true;
  try {
    const out = execFileSync(
      'reg',
      [
        'query',
        'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\{8F2E49A1-6C5B-4B9E-A3D1-9D7E3F8A2104}_is1',
        '/v',
        'InstallLocation',
      ],
      { encoding: 'utf8', timeout: 2000, windowsHide: true }
    );
    return out.toLowerCase().includes(appRoot.toLowerCase());
  } catch {
    return false;
  }
}

export function detectInstallType(appRoot = getAppRootDir()): InstallType {
  const override = process.env.DOCIUM_INSTALL_TYPE_OVERRIDE?.trim() as InstallType | undefined;
  if (override && VALID_INSTALL_TYPES.has(override)) return override;

  if (process.env.DOCIUM_IS_DOCKER === '1' || fs.existsSync('/.dockerenv')) {
    return 'docker-or-custom';
  }

  if (hasGitMarker(appRoot)) {
    return 'git-checkout';
  }

  try {
    const markerPath = path.join(appRoot, '.docium-installer-type');
    if (fs.existsSync(markerPath)) {
      const marker = fs
        .readFileSync(markerPath, 'utf8')
        .replace(/^\uFEFF/, '')
        .trim() as InstallType;
      if (VALID_INSTALL_TYPES.has(marker)) return marker;
    }
  } catch {
    // ignore marker read errors
  }

  if (process.platform === 'win32') {
    if (hasWindowsInnoRegistryEntry(appRoot)) return 'windows-inno';
    if (
      fs.existsSync(path.join(appRoot, 'DociumLauncher.exe')) ||
      fs.existsSync(path.join(appRoot, '.next', 'required-server-files.json'))
    ) {
      return 'windows-portable';
    }
  }

  if (process.platform === 'darwin') {
    if (appRoot.replace(/\\/g, '/').includes('.app/Contents/')) {
      return 'macos-app';
    }
  }

  if (process.platform === 'linux') {
    if (fs.existsSync(path.join(appRoot, 'docium.sh'))) {
      return 'linux-tarball';
    }
  }

  return 'docker-or-custom';
}

export function isSupportedPackageType(installType: InstallType): boolean {
  return (
    installType === 'windows-inno' ||
    installType === 'windows-portable' ||
    installType === 'macos-app' ||
    installType === 'linux-tarball'
  );
}

export function matchReleaseAsset(
  assets: GitHubReleaseAsset[],
  installType: InstallType,
  arch: string = process.arch
): GitHubReleaseAsset | null {
  if (!Array.isArray(assets) || assets.length === 0) return null;

  const findMatch = (predicates: RegExp[]): GitHubReleaseAsset | null => {
    for (const rx of predicates) {
      const found = assets.find((a) => rx.test(a.name));
      if (found) return found;
    }
    return null;
  };

  switch (installType) {
    case 'windows-inno':
      return findMatch([
        /^Docium-Setup-Windows-.*\.exe$/i,
        /setup.*windows.*\.exe$/i,
        /\.exe$/i,
      ]);
    case 'windows-portable':
      return findMatch([
        /^Docium-Portable-Windows-.*\.zip$/i,
        /portable.*windows.*\.zip$/i,
        /windows.*\.zip$/i,
      ]);
    case 'macos-app':
      if (arch === 'arm64') {
        return findMatch([
          /^Docium-macOS-arm64\.zip$/i,
          /macos.*arm64.*\.zip$/i,
          /darwin.*arm64.*\.zip$/i,
          /macos.*\.zip$/i,
        ]);
      }
      return findMatch([
        /^Docium-macOS-x64\.zip$/i,
        /macos.*x64.*\.zip$/i,
        /darwin.*x64.*\.zip$/i,
        /macos.*\.zip$/i,
      ]);
    case 'linux-tarball':
      return findMatch([
        /^Docium-Linux-x64\.tar\.gz$/i,
        /linux.*x64.*\.tar\.gz$/i,
        /\.tar\.gz$/i,
      ]);
    default:
      return null;
  }
}

export function parseChecksumsText(text: string): Record<string, string> {
  const map: Record<string, string> = {};
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = line.match(/^([a-fA-F0-9]{64})\s+\*?(.+)$/);
    if (match?.[1] && match?.[2]) {
      const fileName = path.basename(match[2].trim());
      map[fileName] = match[1].toLowerCase();
    }
  }
  return map;
}

export async function computeFileSha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex').toLowerCase()));
  });
}

function isAllowedRemoteUrl(rawUrl: string): boolean {
  const customApi = process.env.DOCIUM_UPDATE_API_URL?.trim();
  if (customApi) {
    try {
      const apiParsed = new URL(customApi);
      const targetParsed = new URL(rawUrl);
      if (apiParsed.origin === targetParsed.origin) return true;
    } catch {
      // fall through
    }
  }

  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'api.github.com' ||
      host === 'github.com' ||
      host === 'objects.githubusercontent.com' ||
      host.endsWith('.githubusercontent.com')
    );
  } catch {
    return false;
  }
}

interface InternalUpdaterHolder {
  status: UpdateStatus;
  inFlightCheck: Promise<UpdateStatus> | null;
  inFlightDownload: Promise<UpdateStatus> | null;
  initialized: boolean;
}

function createInitialStatus(): UpdateStatus {
  const installType = detectInstallType();
  const supported = isSupportedPackageType(installType);
  return {
    currentVersion: getCurrentAppVersion(),
    installType,
    supported,
    supportsAutoApply: supported,
    repoSlug: getConfiguredRepoSlug(),
    phase: supported ? 'idle' : 'unsupported',
    availableVersion: null,
    releaseName: null,
    releaseNotes: null,
    releaseUrl: null,
    publishedAt: null,
    assetName: null,
    assetUrl: null,
    expectedSha256: null,
    stagedFilePath: null,
    downloadedBytes: 0,
    totalBytes: 0,
    lastCheckedAt: null,
    error: supported
      ? null
      : installType === 'git-checkout'
        ? 'Running from a Git source checkout. Pull and rebuild instead of live self-updating.'
        : 'Live self-updates are not enabled for custom/container installations.',
    dismissedVersion: null,
    applyMessage: null,
  };
}

function getHolder(): InternalUpdaterHolder {
  const g = globalThis as unknown as Record<string, InternalUpdaterHolder | undefined>;
  if (!g[GLOBAL_UPDATER_KEY]) {
    g[GLOBAL_UPDATER_KEY] = {
      status: createInitialStatus(),
      inFlightCheck: null,
      inFlightDownload: null,
      initialized: false,
    };
  }
  const holder = g[GLOBAL_UPDATER_KEY]!;
  if (!holder.initialized) {
    holder.initialized = true;
    hydratePersistedMeta(holder.status);
  }
  return holder;
}

function hydratePersistedMeta(status: UpdateStatus): void {
  try {
    const statePath = getUpdateStateFilePath();
    if (!fs.existsSync(statePath)) return;
    const raw = JSON.parse(fs.readFileSync(statePath, 'utf8')) as PersistedUpdateMeta;
    if (raw.lastCheckedAt) status.lastCheckedAt = raw.lastCheckedAt;
    if (raw.dismissedVersion) status.dismissedVersion = raw.dismissedVersion;

    if (
      status.supported &&
      raw.availableVersion &&
      compareSemver(raw.availableVersion, status.currentVersion) > 0
    ) {
      status.availableVersion = raw.availableVersion;
      status.releaseName = raw.releaseName ?? null;
      status.releaseNotes = raw.releaseNotes ?? null;
      status.releaseUrl = raw.releaseUrl ?? null;
      status.publishedAt = raw.publishedAt ?? null;
      status.assetName = raw.assetName ?? null;
      status.assetUrl = raw.assetUrl ?? null;
      status.expectedSha256 = raw.expectedSha256 ?? null;
      status.totalBytes = typeof raw.totalBytes === 'number' ? raw.totalBytes : 0;

      if (raw.stagedFilePath && fs.existsSync(raw.stagedFilePath)) {
        const size = fs.statSync(raw.stagedFilePath).size;
        status.stagedFilePath = raw.stagedFilePath;
        status.downloadedBytes = size;
        if (!status.totalBytes) status.totalBytes = size;
        status.phase = 'ready';
      } else {
        status.stagedFilePath = null;
        status.phase = 'available';
      }
    } else if (
      raw.stagedFilePath &&
      raw.availableVersion &&
      compareSemver(raw.availableVersion, status.currentVersion) <= 0
    ) {
      // Clean up stale staged update from a version we've already updated to
      cleanupOldStagedUpdates(status.currentVersion);
    }
  } catch {
    // Non-fatal state hydration failure
  }
}

function persistMeta(status: UpdateStatus): void {
  try {
    const payload: PersistedUpdateMeta = {
      lastCheckedAt: status.lastCheckedAt,
      availableVersion: status.availableVersion,
      releaseName: status.releaseName,
      releaseNotes: status.releaseNotes,
      releaseUrl: status.releaseUrl,
      publishedAt: status.publishedAt,
      assetName: status.assetName,
      assetUrl: status.assetUrl,
      expectedSha256: status.expectedSha256,
      stagedFilePath: status.stagedFilePath,
      totalBytes: status.totalBytes,
      dismissedVersion: status.dismissedVersion,
    };
    const statePath = getUpdateStateFilePath();
    const tmp = `${statePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8');
    fs.renameSync(tmp, statePath);
  } catch {
    // Non-fatal
  }
}

export function cleanupOldStagedUpdates(keepVersion?: string | null): void {
  try {
    const updatesDir = getUpdatesDir();
    if (!fs.existsSync(updatesDir)) return;
    for (const entry of fs.readdirSync(updatesDir)) {
      if (entry === 'update-state.json') continue;
      if (keepVersion && entry === `v${normalizeVersionString(keepVersion)}`) continue;
      const full = path.join(updatesDir, entry);
      const stat = fs.statSync(full);
      if (stat.isDirectory()) {
        fs.rmSync(full, { recursive: true, force: true });
      }
    }
  } catch {
    // ignore cleanup failures
  }
}

export function getUpdateStatus(): UpdateStatus {
  const holder = getHolder();
  // Re-evaluate current version/installType only in case env overrides changed in tests
  holder.status.currentVersion = getCurrentAppVersion();
  holder.status.installType = detectInstallType();
  holder.status.supported = isSupportedPackageType(holder.status.installType);
  holder.status.supportsAutoApply = holder.status.supported;
  holder.status.repoSlug = getConfiguredRepoSlug();
  return { ...holder.status };
}

export function dismissAvailableUpdate(version?: string | null): UpdateStatus {
  const holder = getHolder();
  holder.status.dismissedVersion = version || holder.status.availableVersion;
  persistMeta(holder.status);
  return { ...holder.status };
}

export async function checkForUpdates(options?: {
  force?: boolean;
  autoDownload?: boolean;
}): Promise<UpdateStatus> {
  const holder = getHolder();
  const force = Boolean(options?.force);

  // Sync live environment characteristics
  const installType = detectInstallType();
  const supported = isSupportedPackageType(installType);
  holder.status.installType = installType;
  holder.status.supported = supported;
  holder.status.supportsAutoApply = supported;
  holder.status.currentVersion = getCurrentAppVersion();
  holder.status.repoSlug = getConfiguredRepoSlug();

  if (!supported) {
    holder.status.phase = 'unsupported';
    holder.status.error =
      installType === 'git-checkout'
        ? 'Running from a Git source checkout. Pull and rebuild instead of live self-updating.'
        : 'Live self-updates are not enabled for custom/container installations.';
    return { ...holder.status };
  }

  if (holder.status.phase === 'downloading' || holder.status.phase === 'applying') {
    return { ...holder.status };
  }

  if (
    !force &&
    holder.status.phase === 'ready' &&
    holder.status.stagedFilePath &&
    fs.existsSync(holder.status.stagedFilePath)
  ) {
    return { ...holder.status };
  }

  if (!force && holder.status.lastCheckedAt) {
    const elapsed = Date.now() - Date.parse(holder.status.lastCheckedAt);
    if (Number.isFinite(elapsed) && elapsed >= 0 && elapsed < DEFAULT_CHECK_INTERVAL_MS) {
      if (options?.autoDownload && holder.status.phase === 'available') {
        void downloadStagedUpdate();
      }
      return { ...holder.status };
    }
  }

  if (holder.inFlightCheck) return holder.inFlightCheck;

  holder.inFlightCheck = (async () => {
    const prevPhase = holder.status.phase;
    holder.status.phase = 'checking';
    holder.status.error = null;

    try {
      const apiUrl =
        process.env.DOCIUM_UPDATE_API_URL?.trim() ||
        `https://api.github.com/repos/${holder.status.repoSlug}/releases/latest`;

      if (!isAllowedRemoteUrl(apiUrl)) {
        throw new Error('Blocked update endpoint outside GitHub API.');
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      const res = await fetch(apiUrl, {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': `Docium/${holder.status.currentVersion}`,
        },
        cache: 'no-store',
        signal: controller.signal,
      }).finally(() => clearTimeout(timeout));

      if (res.status === 404) {
        holder.status.lastCheckedAt = new Date().toISOString();
        holder.status.phase = 'up_to_date';
        holder.status.availableVersion = null;
        persistMeta(holder.status);
        return { ...holder.status };
      }

      if (!res.ok) {
        throw new Error(`GitHub releases check failed (HTTP ${res.status})`);
      }

      const release = (await res.json()) as GitHubReleasePayload;
      if (release.draft || release.prerelease || !release.tag_name) {
        holder.status.lastCheckedAt = new Date().toISOString();
        holder.status.phase = 'up_to_date';
        persistMeta(holder.status);
        return { ...holder.status };
      }

      const remoteVersion = normalizeVersionString(release.tag_name);
      holder.status.lastCheckedAt = new Date().toISOString();

      if (compareSemver(remoteVersion, holder.status.currentVersion) <= 0) {
        holder.status.phase = 'up_to_date';
        holder.status.availableVersion = null;
        holder.status.releaseName = null;
        holder.status.releaseNotes = null;
        holder.status.releaseUrl = release.html_url ?? null;
        holder.status.publishedAt = release.published_at ?? null;
        holder.status.assetName = null;
        holder.status.assetUrl = null;
        holder.status.expectedSha256 = null;
        holder.status.stagedFilePath = null;
        holder.status.downloadedBytes = 0;
        holder.status.totalBytes = 0;
        persistMeta(holder.status);
        cleanupOldStagedUpdates(null);
        return { ...holder.status };
      }

      const assets = Array.isArray(release.assets) ? release.assets : [];
      const matched = matchReleaseAsset(assets, holder.status.installType);
      if (!matched) {
        throw new Error(
          `Release v${remoteVersion} does not contain a matching package for ${holder.status.installType}.`
        );
      }

      let expectedSha256 = await resolveExpectedAssetSha256(
        assets,
        matched,
        holder.status.currentVersion
      );
      if (!expectedSha256) {
        throw new Error(
          `Release v${remoteVersion} is missing SHA-256 verification metadata (checksums.txt).`
        );
      }

      // Check if we already staged & verified this exact release file
      const versionStageDir = ensureDirExists(path.join(getUpdatesDir(), `v${remoteVersion}`));
      const expectedFilePath = path.join(versionStageDir, matched.name);
      if (fs.existsSync(expectedFilePath)) {
        const existingHash = await computeFileSha256(expectedFilePath);
        if (existingHash === expectedSha256) {
          const stat = fs.statSync(expectedFilePath);
          holder.status.availableVersion = remoteVersion;
          holder.status.releaseName = release.name || `v${remoteVersion}`;
          holder.status.releaseNotes = release.body || null;
          holder.status.releaseUrl = release.html_url || null;
          holder.status.publishedAt = release.published_at || null;
          holder.status.assetName = matched.name;
          holder.status.assetUrl = matched.browser_download_url;
          holder.status.expectedSha256 = expectedSha256;
          holder.status.stagedFilePath = expectedFilePath;
          holder.status.downloadedBytes = stat.size;
          holder.status.totalBytes = matched.size || stat.size;
          holder.status.phase = 'ready';
          persistMeta(holder.status);
          return { ...holder.status };
        }
        try {
          fs.unlinkSync(expectedFilePath);
        } catch {
          // ignore
        }
      }

      holder.status.availableVersion = remoteVersion;
      holder.status.releaseName = release.name || `v${remoteVersion}`;
      holder.status.releaseNotes = release.body || null;
      holder.status.releaseUrl = release.html_url || null;
      holder.status.publishedAt = release.published_at || null;
      holder.status.assetName = matched.name;
      holder.status.assetUrl = matched.browser_download_url;
      holder.status.expectedSha256 = expectedSha256;
      holder.status.stagedFilePath = null;
      holder.status.downloadedBytes = 0;
      holder.status.totalBytes = matched.size || 0;
      holder.status.phase = 'available';
      persistMeta(holder.status);

      if (options?.autoDownload) {
        // Trigger background download without blocking the status check response
        void downloadStagedUpdate();
      }

      return { ...holder.status };
    } catch (err) {
      holder.status.phase = prevPhase === 'ready' ? 'ready' : 'error';
      holder.status.error = err instanceof Error ? err.message : 'Failed to check for updates';
      return { ...holder.status };
    } finally {
      holder.inFlightCheck = null;
    }
  })();

  return holder.inFlightCheck;
}

async function resolveExpectedAssetSha256(
  assets: GitHubReleaseAsset[],
  matchedAsset: GitHubReleaseAsset,
  currentVersion: string
): Promise<string | null> {
  const checksumsAsset = assets.find((a) => a.name.toLowerCase() === 'checksums.txt');
  if (checksumsAsset && isAllowedRemoteUrl(checksumsAsset.browser_download_url)) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(checksumsAsset.browser_download_url, {
        headers: { 'User-Agent': `Docium/${currentVersion}` },
        cache: 'no-store',
        signal: controller.signal,
      }).finally(() => clearTimeout(timeout));
      if (res.ok) {
        const text = await res.text();
        const parsed = parseChecksumsText(text);
        if (parsed[matchedAsset.name]) return parsed[matchedAsset.name];
      }
    } catch {
      // fall through to digest check if present
    }
  }

  if (typeof matchedAsset.digest === 'string') {
    const m = matchedAsset.digest.trim().match(/^sha256:([a-fA-F0-9]{64})$/i);
    if (m?.[1]) return m[1].toLowerCase();
  }

  return null;
}

export async function downloadStagedUpdate(): Promise<UpdateStatus> {
  const holder = getHolder();
  if (!holder.status.supported) {
    return { ...holder.status };
  }

  if (holder.inFlightDownload) {
    return holder.inFlightDownload;
  }

  if (
    holder.status.phase === 'ready' &&
    holder.status.stagedFilePath &&
    fs.existsSync(holder.status.stagedFilePath)
  ) {
    return { ...holder.status };
  }

  if (!holder.status.availableVersion || !holder.status.assetUrl || !holder.status.assetName) {
    await checkForUpdates({ force: true, autoDownload: false });
  }

  if (
    !holder.status.availableVersion ||
    !holder.status.assetUrl ||
    !holder.status.assetName ||
    !holder.status.expectedSha256
  ) {
    return { ...holder.status };
  }

  holder.inFlightDownload = (async () => {
    const versionTag = `v${holder.status.availableVersion}`;
    const stageDir = ensureDirExists(path.join(getUpdatesDir(), versionTag));
    const finalPath = path.join(stageDir, holder.status.assetName!);
    const partPath = `${finalPath}.${process.pid}.part`;

    holder.status.phase = 'downloading';
    holder.status.error = null;
    holder.status.downloadedBytes = 0;

    let writeStream: fs.WriteStream | null = null;
    try {
      const assetUrl = holder.status.assetUrl!;
      if (!isAllowedRemoteUrl(assetUrl)) {
        throw new Error('Blocked update download URL outside GitHub releases.');
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);
      const res = await fetch(assetUrl, {
        headers: { 'User-Agent': `Docium/${holder.status.currentVersion}` },
        cache: 'no-store',
        signal: controller.signal,
      }).finally(() => clearTimeout(timeout));

      if (!res.ok || !res.body) {
        throw new Error(`Failed to download update package (HTTP ${res.status})`);
      }

      const contentLength = Number(res.headers.get('content-length') || 0);
      if (contentLength > 0) {
        holder.status.totalBytes = contentLength;
      }

      const hasher = crypto.createHash('sha256');
      writeStream = fs.createWriteStream(partPath);
      const reader = res.body.getReader();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value && value.byteLength > 0) {
          hasher.update(value);
          holder.status.downloadedBytes += value.byteLength;
          const canContinue = writeStream.write(value);
          if (!canContinue) {
            await new Promise<void>((resolve) => writeStream?.once('drain', resolve));
          }
        }
      }

      await new Promise<void>((resolve, reject) => {
        if (!writeStream) {
          resolve();
          return;
        }
        writeStream.on('error', reject);
        writeStream.end(() => resolve());
      });
      writeStream = null;

      const actualHash = hasher.digest('hex').toLowerCase();
      if (actualHash !== holder.status.expectedSha256) {
        try {
          fs.unlinkSync(partPath);
        } catch {
          // ignore
        }
        throw new Error(
          `SHA-256 verification failed for ${holder.status.assetName}. Expected ${holder.status.expectedSha256}, got ${actualHash}.`
        );
      }

      if (fs.existsSync(finalPath)) {
        fs.unlinkSync(finalPath);
      }
      fs.renameSync(partPath, finalPath);

      holder.status.stagedFilePath = finalPath;
      holder.status.phase = 'ready';
      holder.status.error = null;
      persistMeta(holder.status);
      return { ...holder.status };
    } catch (err) {
      if (writeStream) {
        try {
          writeStream.destroy();
        } catch {
          // ignore
        }
      }
      try {
        if (fs.existsSync(partPath)) fs.unlinkSync(partPath);
      } catch {
        // ignore
      }
      holder.status.phase = 'error';
      holder.status.error = err instanceof Error ? err.message : 'Download failed';
      return { ...holder.status };
    } finally {
      holder.inFlightDownload = null;
    }
  })();

  return holder.inFlightDownload;
}

function readRuntimeMetadata(): RuntimeMeta {
  try {
    const rtPath = path.join(getRuntimeMetaDir(), 'runtime.json');
    if (fs.existsSync(rtPath)) {
      return JSON.parse(fs.readFileSync(rtPath, 'utf8')) as RuntimeMeta;
    }
  } catch {
    // ignore
  }
  return {};
}

function escapePowerShellSingleQuoted(value: string): string {
  return value.replace(/'/g, "''");
}

function escapeShSingleQuoted(value: string): string {
  return `'${value.replace(/'/g, "'\\''")}'`;
}

export interface UpdaterScriptSpec {
  scriptPath: string;
  scriptContent: string;
  command: string;
  args: string[];
}

export function buildUpdaterScriptSpec(params: {
  installType: InstallType;
  stagedFilePath: string;
  appRoot: string;
  targetVersion: string;
  serverPid: number;
  port: number;
  instanceId: string;
  updatesDir: string;
  scriptId?: string;
}): UpdaterScriptSpec {
  const {
    installType,
    stagedFilePath,
    appRoot,
    targetVersion,
    serverPid,
    port,
    instanceId,
    updatesDir,
    scriptId = String(Date.now()),
  } = params;

  const logPath = path.join(updatesDir, `apply-${scriptId}.log`);

  if (installType === 'windows-inno' || installType === 'windows-portable') {
    const scriptPath = path.join(updatesDir, `apply-${scriptId}.ps1`);
    const qStaged = escapePowerShellSingleQuoted(stagedFilePath);
    const qAppRoot = escapePowerShellSingleQuoted(appRoot);
    const qUpdatesDir = escapePowerShellSingleQuoted(updatesDir);
    const qInstanceId = escapePowerShellSingleQuoted(instanceId);
    const qLogPath = escapePowerShellSingleQuoted(logPath);
    const qVersion = escapePowerShellSingleQuoted(targetVersion);

    const commonShutdown = [
      `$ErrorActionPreference = 'Stop'`,
      `$LogFile = '${qLogPath}'`,
      `function Write-Log([string]$msg) {`,
      `  try { Add-Content -Path $LogFile -Value ("[" + (Get-Date -Format o) + "] " + $msg) } catch {}`,
      `}`,
      `Write-Log "Starting Docium live update (${installType}) to v${qVersion}"`,
      `Start-Sleep -Milliseconds 450`,
      `if (${port} -gt 0 -and '${qInstanceId}') {`,
      `  try {`,
      `    Invoke-RestMethod -Uri "http://127.0.0.1:${port}/__docium_shutdown" -Method Post -Headers @{ 'x-docium-instance' = '${qInstanceId}' } -TimeoutSec 3 | Out-Null`,
      `    Write-Log "Requested graceful server shutdown on port ${port}"`,
      `  } catch { Write-Log "Graceful shutdown request skipped: $_" }`,
      `}`,
      `$deadline = (Get-Date).AddSeconds(12)`,
      `while ((Get-Date) -lt $deadline) {`,
      `  if (-not (Get-Process -Id ${serverPid} -ErrorAction SilentlyContinue)) { break }`,
      `  Start-Sleep -Milliseconds 250`,
      `}`,
      `if (Get-Process -Id ${serverPid} -ErrorAction SilentlyContinue) {`,
      `  Write-Log "Forcing exit of remaining server PID ${serverPid}"`,
      `  try { Stop-Process -Id ${serverPid} -Force -ErrorAction SilentlyContinue } catch {}`,
      `  Start-Sleep -Milliseconds 500`,
      `}`,
      `$launcherPath = Join-Path '${qAppRoot}' 'DociumLauncher.exe'`,
      `if (Test-Path $launcherPath) {`,
      `  try { Start-Process -FilePath $launcherPath -ArgumentList '--stop' -WindowStyle Hidden -Wait -ErrorAction SilentlyContinue } catch {}`,
      `}`,
    ];

    const installBody =
      installType === 'windows-inno'
        ? [
            `Write-Log "Running silent Inno Setup installer: '${qStaged}'"`,
            `$innoArgs = @('/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART', '/CLOSEAPPLICATIONS', '/FORCECLOSEAPPLICATIONS', ('/DIR=' + '${qAppRoot}'))`,
            `$proc = Start-Process -FilePath '${qStaged}' -ArgumentList $innoArgs -PassThru -Wait`,
            `if ($proc.ExitCode -ne 0) { throw "Inno installer exited with code $($proc.ExitCode)" }`,
            `[System.IO.File]::WriteAllText((Join-Path '${qAppRoot}' '.docium-installer-type'), 'windows-inno', [System.Text.UTF8Encoding]::new($false))`,
          ]
        : [
            `$extractRoot = Join-Path '${qUpdatesDir}' 'extract-${scriptId}'`,
            `$backupRoot = Join-Path '${qUpdatesDir}' 'backup-${scriptId}'`,
            `if (Test-Path $extractRoot) { Remove-Item -Recurse -Force $extractRoot }`,
            `if (Test-Path $backupRoot) { Remove-Item -Recurse -Force $backupRoot }`,
            `New-Item -ItemType Directory -Force -Path $extractRoot | Out-Null`,
            `New-Item -ItemType Directory -Force -Path $backupRoot | Out-Null`,
            `Write-Log "Expanding portable archive to $extractRoot"`,
            `Expand-Archive -Path '${qStaged}' -DestinationPath $extractRoot -Force`,
            `$payloadRoot = $extractRoot`,
            `if (-not (Test-Path (Join-Path $payloadRoot 'package.json'))) {`,
            `  $pkgHit = Get-ChildItem -Path $extractRoot -Filter 'package.json' -Recurse -Depth 2 | Select-Object -First 1`,
            `  if ($pkgHit) { $payloadRoot = $pkgHit.DirectoryName }`,
            `}`,
            `if (-not (Test-Path (Join-Path $payloadRoot 'package.json'))) { throw "Invalid portable update archive: missing package.json" }`,
            `try {`,
            `  Get-ChildItem -Path '${qAppRoot}' -Force | Where-Object { $_.Name -ne '.docium_storage' } | Move-Item -Destination $backupRoot -Force`,
            `  Get-ChildItem -Path $payloadRoot -Force | Move-Item -Destination '${qAppRoot}' -Force`,
            `  [System.IO.File]::WriteAllText((Join-Path '${qAppRoot}' '.docium-installer-type'), 'windows-portable', [System.Text.UTF8Encoding]::new($false))`,
            `} catch {`,
            `  Write-Log "Portable swap failed, rolling back: $_"`,
            `  Get-ChildItem -Path '${qAppRoot}' -Force | Where-Object { $_.Name -ne '.docium_storage' } | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue`,
            `  Get-ChildItem -Path $backupRoot -Force | Move-Item -Destination '${qAppRoot}' -Force`,
            `  throw`,
            `}`,
            `Remove-Item -Recurse -Force $extractRoot -ErrorAction SilentlyContinue`,
            `Remove-Item -Recurse -Force $backupRoot -ErrorAction SilentlyContinue`,
          ];

    const relaunchBody = [
      `if (${port} -gt 0) { $env:PORT = '${port}' }`,
      `if (Test-Path $launcherPath) {`,
      `  Write-Log "Relaunching DociumLauncher.exe --no-browser on port ${port}"`,
      `  Start-Process -FilePath $launcherPath -ArgumentList '--no-browser' -WorkingDirectory '${qAppRoot}' -WindowStyle Hidden`,
      `} else {`,
      `  $nodeExe = Join-Path '${qAppRoot}' 'runtime\\node.exe'`,
      `  if (-not (Test-Path $nodeExe)) { $nodeExe = 'node' }`,
      `  $wrapper = Join-Path '${qAppRoot}' 'launcher\\server-wrapper.mjs'`,
      `  Start-Process -FilePath $nodeExe -ArgumentList $wrapper -WorkingDirectory '${qAppRoot}' -WindowStyle Hidden`,
      `}`,
      `Write-Log "Update apply complete"`,
    ];

    return {
      scriptPath,
      scriptContent: [...commonShutdown, ...installBody, ...relaunchBody].join('\r\n') + '\r\n',
      command: 'powershell.exe',
      args: [
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-WindowStyle',
        'Hidden',
        '-File',
        scriptPath,
      ],
    };
  }

  // POSIX script for macos-app and linux-tarball
  const scriptPath = path.join(updatesDir, `apply-${scriptId}.sh`);
  const shStaged = escapeShSingleQuoted(stagedFilePath);
  const shAppRoot = escapeShSingleQuoted(appRoot);
  const shUpdatesDir = escapeShSingleQuoted(updatesDir);
  const shInstanceId = escapeShSingleQuoted(instanceId);
  const shLogPath = escapeShSingleQuoted(logPath);

  const macBundleMatch = appRoot.replace(/\\/g, '/').match(/^(.+?\.app)\/Contents\/Resources\/app\/?$/);
  const targetBundlePath = macBundleMatch?.[1] || appRoot;
  const shTargetBundle = escapeShSingleQuoted(targetBundlePath);

  const posixHeader = [
    `#!/bin/sh`,
    `set -eu`,
    `LOG_FILE=${shLogPath}`,
    `log() { printf '[%s] %s\\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$1" >> "$LOG_FILE" 2>/dev/null || true; }`,
    `log "Starting Docium live update (${installType}) to v${targetVersion}"`,
    `sleep 0.5`,
    `if [ "${port}" -gt 0 ] && [ -n ${shInstanceId} ] && command -v curl >/dev/null 2>&1; then`,
    `  curl -fsS -X POST -H "x-docium-instance: ${instanceId}" "http://127.0.0.1:${port}/__docium_shutdown" >/dev/null 2>&1 || true`,
    `fi`,
    `i=0`,
    `while [ "$i" -lt 40 ]; do`,
    `  if ! kill -0 ${serverPid} 2>/dev/null; then break; fi`,
    `  sleep 0.25`,
    `  i=$((i + 1))`,
    `done`,
    `if kill -0 ${serverPid} 2>/dev/null; then`,
    `  kill -TERM ${serverPid} 2>/dev/null || true`,
    `  sleep 1`,
    `fi`,
    `EXTRACT_DIR=${shUpdatesDir}/extract-${scriptId}`,
    `BACKUP_DIR=${shUpdatesDir}/backup-${scriptId}`,
    `rm -rf "$EXTRACT_DIR" "$BACKUP_DIR"`,
    `mkdir -p "$EXTRACT_DIR"`,
  ];

  const posixBody =
    installType === 'macos-app'
      ? [
          `if command -v ditto >/dev/null 2>&1; then`,
          `  ditto -xk ${shStaged} "$EXTRACT_DIR"`,
          `else`,
          `  unzip -oq ${shStaged} -d "$EXTRACT_DIR"`,
          `fi`,
          `NEW_APP="$(find "$EXTRACT_DIR" -maxdepth 2 -name "Docium.app" -type d | head -n 1)"`,
          `if [ -z "$NEW_APP" ]; then log "Missing Docium.app in zip"; exit 1; fi`,
          `if command -v xattr >/dev/null 2>&1; then xattr -dr com.apple.quarantine "$NEW_APP" 2>/dev/null || true; fi`,
          `TARGET_BUNDLE=${shTargetBundle}`,
          `if [ -d "$TARGET_BUNDLE" ]; then mv "$TARGET_BUNDLE" "$BACKUP_DIR"; fi`,
          `if ! mv "$NEW_APP" "$TARGET_BUNDLE"; then`,
          `  if [ -d "$BACKUP_DIR" ]; then mv "$BACKUP_DIR" "$TARGET_BUNDLE" || true; fi`,
          `  exit 1`,
          `fi`,
          `printf "macos-app" > "$TARGET_BUNDLE/Contents/Resources/app/.docium-installer-type"`,
          `chmod +x "$TARGET_BUNDLE/Contents/MacOS/Docium" 2>/dev/null || true`,
          `rm -rf "$EXTRACT_DIR" "$BACKUP_DIR"`,
          `export PORT="${port}"`,
          `nohup "$TARGET_BUNDLE/Contents/MacOS/Docium" --no-browser >/dev/null 2>&1 &`,
        ]
      : [
          `tar -xzf ${shStaged} -C "$EXTRACT_DIR"`,
          `PKG_HIT="$(find "$EXTRACT_DIR" -maxdepth 3 -name "package.json" | head -n 1)"`,
          `if [ -z "$PKG_HIT" ]; then log "Invalid Linux tarball"; exit 1; fi`,
          `NEW_DIR="$(dirname "$PKG_HIT")"`,
          `TARGET_DIR=${shAppRoot}`,
          `if [ -d "$TARGET_DIR" ]; then mv "$TARGET_DIR" "$BACKUP_DIR"; fi`,
          `if ! mv "$NEW_DIR" "$TARGET_DIR"; then`,
          `  if [ -d "$BACKUP_DIR" ]; then mv "$BACKUP_DIR" "$TARGET_DIR" || true; fi`,
          `  exit 1`,
          `fi`,
          `if [ -d "$BACKUP_DIR/.docium_storage" ] && [ ! -d "$TARGET_DIR/.docium_storage" ]; then`,
          `  mv "$BACKUP_DIR/.docium_storage" "$TARGET_DIR/.docium_storage" || true`,
          `fi`,
          `printf "linux-tarball" > "$TARGET_DIR/.docium-installer-type"`,
          `chmod +x "$TARGET_DIR/docium.sh" "$TARGET_DIR/runtime/bin/node" 2>/dev/null || true`,
          `rm -rf "$EXTRACT_DIR" "$BACKUP_DIR"`,
          `export PORT="${port}"`,
          `nohup "$TARGET_DIR/docium.sh" --no-browser >/dev/null 2>&1 &`,
        ];

  return {
    scriptPath,
    scriptContent: [...posixHeader, ...posixBody, `log "Update apply complete"`].join('\n') + '\n',
    command: 'sh',
    args: [scriptPath],
  };
}

export async function applyStagedUpdate(): Promise<UpdateStatus> {
  const holder = getHolder();
  if (!holder.status.supported) {
    throw new Error(holder.status.error || 'Auto-update is unsupported in this installation mode.');
  }
  if (!holder.status.stagedFilePath || !fs.existsSync(holder.status.stagedFilePath)) {
    throw new Error('No staged update package is ready to apply.');
  }
  if (!holder.status.expectedSha256) {
    throw new Error('Missing verified SHA-256 hash for staged update.');
  }

  const actualHash = await computeFileSha256(holder.status.stagedFilePath);
  if (actualHash !== holder.status.expectedSha256) {
    try {
      fs.unlinkSync(holder.status.stagedFilePath);
    } catch {
      // ignore
    }
    holder.status.stagedFilePath = null;
    holder.status.phase = 'error';
    holder.status.error = 'Staged update checksum mismatch. Please re-download.';
    persistMeta(holder.status);
    throw new Error(holder.status.error);
  }

  const runtime = readRuntimeMetadata();
  const serverPid = runtime.pid || process.pid;
  const port = Number(runtime.port || process.env.DOCIUM_ACTIVE_PORT || process.env.PORT || 4747);
  const instanceId = runtime.instanceId || process.env.DOCIUM_INSTANCE_ID || '';
  const updatesDir = getUpdatesDir();

  const spec = buildUpdaterScriptSpec({
    installType: holder.status.installType,
    stagedFilePath: holder.status.stagedFilePath,
    appRoot: getAppRootDir(),
    targetVersion: holder.status.availableVersion || 'latest',
    serverPid,
    port,
    instanceId,
    updatesDir,
  });

  fs.writeFileSync(spec.scriptPath, spec.scriptContent, 'utf8');
  if (process.platform !== 'win32') {
    fs.chmodSync(spec.scriptPath, 0o755);
  }

  holder.status.phase = 'applying';
  holder.status.applyMessage = `Updating Docium to v${holder.status.availableVersion}...`;
  holder.status.error = null;
  persistMeta(holder.status);

  const child = spawn(spec.command, spec.args, {
    cwd: os.tmpdir(),
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref();

  return { ...holder.status };
}
