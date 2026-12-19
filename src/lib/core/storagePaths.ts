import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Resolves the canonical OS user-data directory for Docium.
 *
 * Priority:
 * 1. Explicit DOCIUM_STORAGE_DIR env var (set by Desktop Launcher, Docker, tests).
 * 2. When inside a local source checkout (.git exists and not packaged), `.docium_storage`
 *    in the project root for convenient git-clone development.
 * 3. Otherwise (installed desktop app / packaged standalone), standard OS user data dir:
 *    - Windows: %LOCALAPPDATA%\Docium\data
 *    - macOS: ~/Library/Application Support/Docium/data
 *    - Linux: $XDG_DATA_HOME/docium/data or ~/.local/share/docium/data
 */
export function getStorageRootDir(): string {
  const custom = process.env.DOCIUM_STORAGE_DIR?.trim();
  if (custom) {
    return path.resolve(custom);
  }

  const cwd = process.cwd();
  const isInstalledPackage = fs.existsSync(/*turbopackIgnore: true*/ path.join(cwd, '.docium-installer-type'));
  const isDevCheckout = !isInstalledPackage && fs.existsSync(/*turbopackIgnore: true*/ path.join(cwd, '.git'));
  if (isDevCheckout && process.env.DOCIUM_USE_OS_APPDATA !== '1') {
    return path.resolve(cwd, '.docium_storage');
  }

  if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    return path.join(localAppData, 'Docium', 'data');
  }

  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', 'Docium', 'data');
  }

  const xdgData = process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share');
  return path.join(xdgData, 'docium', 'data');
}

export function getWorkspaceDir(): string {
  return path.join(/*turbopackIgnore: true*/ getStorageRootDir(), 'workspace');
}

export function getSqliteDbPath(): string {
  return path.join(/*turbopackIgnore: true*/ getStorageRootDir(), 'docium.sqlite');
}

export function getAssetsDir(): string {
  return path.join(/*turbopackIgnore: true*/ getStorageRootDir(), 'assets');
}

export function getBackupsDir(): string {
  return path.join(/*turbopackIgnore: true*/ getStorageRootDir(), 'backups');
}

export function getSecretsFilePath(): string {
  return path.join(/*turbopackIgnore: true*/ getStorageRootDir(), 'secrets.enc.json');
}

export function getSecretsKeyFilePath(): string {
  return path.join(/*turbopackIgnore: true*/ getStorageRootDir(), 'secrets.key');
}

export function getLegacyWorkspaceFilePath(): string {
  return path.join(/*turbopackIgnore: true*/ getWorkspaceDir(), 'items.json');
}

export function getRuntimeMetaDir(): string {
  const custom = process.env.DOCIUM_RUNTIME_DIR?.trim();
  if (custom) return path.resolve(custom);
  if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    return path.join(localAppData, 'Docium');
  }
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', 'Docium');
  }
  const xdgState = process.env.XDG_STATE_HOME || path.join(os.homedir(), '.local', 'state');
  return path.join(xdgState, 'docium');
}

export function getUpdatesDir(): string {
  return ensureDirExists(path.join(getRuntimeMetaDir(), 'updates'));
}

export function getUpdateStateFilePath(): string {
  return path.join(getUpdatesDir(), 'update-state.json');
}

export function ensureDirExists(dirPath: string): string {
  if (!fs.existsSync(/*turbopackIgnore: true*/ dirPath)) {
    fs.mkdirSync(/*turbopackIgnore: true*/ dirPath, { recursive: true });
  }
  return dirPath;
}

