import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import puppeteer from 'puppeteer-core';
import { getRuntimeMetaDir, getStorageRootDir } from '@/lib/core/storagePaths';

export function getProjectRoot(): string {
  const custom = process.env.DOCIUM_PROJECT_ROOT;
  if (custom && fs.existsSync(custom)) return path.resolve(custom);
  return process.cwd();
}

export function readActiveRuntimeInfo(): { url?: string; port?: number; pid?: number; instanceId?: string } | null {
  try {
    const rtPath = path.join(getRuntimeMetaDir(), 'runtime.json');
    if (!fs.existsSync(rtPath)) return null;
    const raw = fs.readFileSync(rtPath, 'utf8');
    return JSON.parse(raw) as { url?: string; port?: number; pid?: number; instanceId?: string };
  } catch {
    return null;
  }
}

export function resolveDefaultServerUrl(port?: number): string {
  if (process.env.DOCIUM_URL) return process.env.DOCIUM_URL.replace(/\/+$/, '');
  if (typeof port === 'number' && port > 0) return `http://127.0.0.1:${port}`;
  const rt = readActiveRuntimeInfo();
  if (rt?.url) return rt.url.replace(/\/+$/, '');
  if (process.env.DOCIUM_PORT) return `http://127.0.0.1:${Number(process.env.DOCIUM_PORT)}`;
  return 'http://127.0.0.1:4747';
}

export async function isDociumServerHealthy(baseUrl: string): Promise<boolean> {
  try {
    const res = await fetch(`${baseUrl}/api/health`, {
      method: 'GET',
      signal: AbortSignal.timeout(1800),
    });
    if (!res.ok) return false;
    const json = (await res.json()) as { ok?: boolean; app?: string };
    return Boolean(json?.ok && json?.app === 'docium');
  } catch {
    return false;
  }
}

export async function ensureDociumServer(options?: {
  port?: number;
  mode?: 'auto' | 'prod' | 'dev';
  timeoutMs?: number;
}): Promise<{ started: boolean; alreadyRunning: boolean; url: string; modeUsed: string }> {
  const candidates = [
    resolveDefaultServerUrl(options?.port),
    'http://127.0.0.1:4747',
    'http://localhost:3000',
  ];
  for (const cand of candidates) {
    if (await isDociumServerHealthy(cand)) {
      return { started: false, alreadyRunning: true, url: cand, modeUsed: 'existing' };
    }
  }

  const root = getProjectRoot();
  const wrapperPath = path.join(root, 'launcher', 'server-wrapper.mjs');
  const standaloneServer = path.join(root, '.next', 'standalone', 'server.js');
  const hasProdBuild = fs.existsSync(path.join(root, '.next', 'BUILD_ID'));

  const preferredPort = options?.port || Number(process.env.DOCIUM_PORT || 4747);
  const url = `http://127.0.0.1:${preferredPort}`;

  const logDir = getStorageRootDir();
  if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });
  const outFd = fs.openSync(path.join(logDir, 'mcp-server-next.log'), 'a');

  let cmd = process.execPath;
  let args: string[] = [];
  let modeUsed = 'dev';

  if (options?.mode !== 'dev' && fs.existsSync(wrapperPath) && (fs.existsSync(standaloneServer) || hasProdBuild)) {
    args = [wrapperPath];
    modeUsed = 'standalone-wrapper';
  } else {
    const mode = options?.mode === 'prod' || (options?.mode !== 'dev' && hasProdBuild) ? 'start' : 'dev';
    modeUsed = mode;
    const nextBin = path.join(root, 'node_modules', 'next', 'dist', 'bin', 'next');
    args = fs.existsSync(nextBin)
      ? [nextBin, mode, '-H', '127.0.0.1', '-p', String(preferredPort)]
      : ['run', mode, '--', '-H', '127.0.0.1', '-p', String(preferredPort)];
    cmd = fs.existsSync(nextBin) ? process.execPath : process.platform === 'win32' ? 'npm.cmd' : 'npm';
  }

  const child = spawn(cmd, args, {
    cwd: root,
    detached: true,
    windowsHide: true,
    stdio: ['ignore', outFd, outFd],
    env: {
      ...process.env,
      PORT: String(preferredPort),
      HOSTNAME: '127.0.0.1',
      DOCIUM_STORAGE_DIR: getStorageRootDir(),
    },
  });
  child.unref();

  const deadline = Date.now() + (options?.timeoutMs ?? 45000);
  while (Date.now() < deadline) {
    const rt = readActiveRuntimeInfo();
    const probeUrl = rt?.url || url;
    if (await isDociumServerHealthy(probeUrl)) {
      return { started: true, alreadyRunning: false, url: probeUrl, modeUsed };
    }
    await new Promise((r) => setTimeout(r, 500));
  }

  throw new Error(
    `Timed out waiting for Docium local server at ${url}. Check ${path.join(logDir, 'mcp-server-next.log')}.`
  );
}

export function findBrowserExecutable(): string | null {
  if (process.env.DOCIUM_BROWSER_PATH && fs.existsSync(process.env.DOCIUM_BROWSER_PATH)) {
    return process.env.DOCIUM_BROWSER_PATH;
  }

  const candidates =
    process.platform === 'win32'
      ? [
          'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
          'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
          'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
          'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        ]
      : process.platform === 'darwin'
      ? [
          '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
          '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
        ]
      : [
          '/usr/bin/google-chrome',
          '/usr/bin/chromium',
          '/usr/bin/chromium-browser',
          '/usr/bin/microsoft-edge',
        ];

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

export async function renderItemPdfViaHeadlessBrowser(params: {
  itemId: string;
  outputPath: string;
  sheetId?: string;
  port?: number;
}): Promise<{ serverUrl: string; bytesWritten: number }> {
  const serverInfo = await ensureDociumServer({ port: params.port });
  const executablePath = findBrowserExecutable();
  if (!executablePath) {
    throw new Error(
      'No Chrome/Edge browser executable found for headless PDF export. Set DOCIUM_BROWSER_PATH to a Chromium binary.'
    );
  }

  const query = params.sheetId ? `?sheetId=${encodeURIComponent(params.sheetId)}` : '';
  const targetUrl = `${serverInfo.url}/mcp-render/${encodeURIComponent(params.itemId)}${query}`;

  const browser = await puppeteer.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 2 });
    await page.goto(targetUrl, { waitUntil: 'networkidle0', timeout: 45000 });
    await page.waitForFunction(() => window.__DOCIUM_RENDER_READY__ === true, { timeout: 25000 });
    await page.evaluate(() => document.fonts?.ready);

    const outAbs = path.resolve(params.outputPath);
    fs.mkdirSync(path.dirname(outAbs), { recursive: true });
    const pdfUint8 = await page.pdf({
      printBackground: true,
      preferCSSPageSize: true,
    });
    fs.writeFileSync(outAbs, pdfUint8);
    return { serverUrl: serverInfo.url, bytesWritten: pdfUint8.byteLength };
  } finally {
    await browser.close();
  }
}

export async function renderDocxBase64ViaHeadlessBrowser(params: {
  itemId: string;
  outputPath: string;
  port?: number;
}): Promise<{ serverUrl: string; bytesWritten: number }> {
  const serverInfo = await ensureDociumServer({ port: params.port });
  const executablePath = findBrowserExecutable();
  if (!executablePath) {
    throw new Error(
      'No Chrome/Edge browser executable found for DOCX export. Set DOCIUM_BROWSER_PATH to a Chromium binary.'
    );
  }

  const targetUrl = `${serverInfo.url}/mcp-render/${encodeURIComponent(params.itemId)}`;
  const browser = await puppeteer.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });

  try {
    const page = await browser.newPage();
    await page.goto(targetUrl, { waitUntil: 'networkidle0', timeout: 45000 });
    await page.waitForFunction(
      () => window.__DOCIUM_RENDER_READY__ === true && typeof window.__DOCIUM_EXPORT_DOCX_BASE64__ === 'function',
      { timeout: 25000 }
    );
    const b64 = await page.evaluate(async () => {
      if (!window.__DOCIUM_EXPORT_DOCX_BASE64__) throw new Error('DOCX exporter unavailable');
      return window.__DOCIUM_EXPORT_DOCX_BASE64__();
    });
    const buffer = Buffer.from(b64, 'base64');
    const outAbs = path.resolve(params.outputPath);
    fs.mkdirSync(path.dirname(outAbs), { recursive: true });
    fs.writeFileSync(outAbs, buffer);
    return { serverUrl: serverInfo.url, bytesWritten: buffer.byteLength };
  } finally {
    await browser.close();
  }
}

export function parseCellCoordInput(coord: string): string {
  const trimmed = coord.trim().toUpperCase();
  if (/^\$?[A-Z]{1,3}\$?\d+$/.test(trimmed)) {
    return trimmed.replace(/\$/g, '');
  }
  const rcMatch = /^(\d+):(\d+)$/.exec(trimmed);
  if (rcMatch) {
    const r0 = parseInt(rcMatch[1], 10);
    let c0 = parseInt(rcMatch[2], 10) + 1;
    let letters = '';
    while (c0 > 0) {
      const rem = (c0 - 1) % 26;
      letters = String.fromCharCode(65 + rem) + letters;
      c0 = Math.floor((c0 - 1) / 26);
    }
    return `${letters}${r0 + 1}`;
  }
  throw new Error(`Invalid cell coordinate "${coord}". Expected "A1" or "0:0".`);
}

export function markdownToSimpleHtml(md: string): string {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let inList: 'ul' | 'ol' | null = null;

  const closeList = () => {
    if (inList) {
      out.push(`</${inList}>`);
      inList = null;
    }
  };

  const inline = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      closeList();
      continue;
    }
    if (line.startsWith('### ')) {
      closeList();
      out.push(`<h3>${inline(line.slice(4))}</h3>`);
    } else if (line.startsWith('## ')) {
      closeList();
      out.push(`<h2>${inline(line.slice(3))}</h2>`);
    } else if (line.startsWith('# ')) {
      closeList();
      out.push(`<h1>${inline(line.slice(2))}</h1>`);
    } else if (/^[-*]\s+/.test(line)) {
      if (inList !== 'ul') {
        closeList();
        inList = 'ul';
        out.push('<ul>');
      }
      out.push(`<li>${inline(line.replace(/^[-*]\s+/, ''))}</li>`);
    } else if (/^\d+\.\s+/.test(line)) {
      if (inList !== 'ol') {
        closeList();
        inList = 'ol';
        out.push('<ol>');
      }
      out.push(`<li>${inline(line.replace(/^\d+\.\s+/, ''))}</li>`);
    } else if (line.startsWith('> ')) {
      closeList();
      out.push(`<blockquote>${inline(line.slice(2))}</blockquote>`);
    } else if (line === '---') {
      closeList();
      out.push('<hr />');
    } else {
      closeList();
      out.push(`<p>${inline(line)}</p>`);
    }
  }
  closeList();
  return out.join('\n') || '<p></p>';
}
