import fs from 'node:fs';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { readDiskWorkspace } from '@/lib/storage/workspaceDiskStore';

function detectLocalBrowser(): string | null {
  const custom = process.env.DOCIUM_BROWSER_PATH;
  if (custom && fs.existsSync(/*turbopackIgnore: true*/ custom)) {
    return custom;
  }
  const candidates =
    process.platform === 'win32'
      ? [
          'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
          'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
          'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
          'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
          'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
        ]
      : process.platform === 'darwin'
      ? [
          '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
          '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
          '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
        ]
      : [
          '/usr/bin/google-chrome',
          '/usr/bin/chromium',
          '/usr/bin/chromium-browser',
          '/usr/bin/microsoft-edge',
        ];
  for (const p of candidates) {
    if (fs.existsSync(/*turbopackIgnore: true*/ p)) return p;
  }
  return null;
}

export async function GET(req: NextRequest) {
  try {
    const customRoot = process.env.DOCIUM_PROJECT_ROOT;
    const projectRoot =
      customRoot && fs.existsSync(/*turbopackIgnore: true*/ customRoot)
        ? path.resolve(customRoot)
        : process.cwd();
    const serverScript = path.join(projectRoot, 'src', 'mcp', 'docium-mcp-server.ts');
    const helpersScript = path.join(projectRoot, 'src', 'mcp', 'docium-mcp-helpers.ts');
    const storageFile = path.join(projectRoot, '.docium_storage', 'workspace', 'items.json');
    const tsxBinWin = path.join(projectRoot, 'node_modules', '.bin', 'tsx.cmd');
    const tsxBinUnix = path.join(projectRoot, 'node_modules', '.bin', 'tsx');

    const snapshot = readDiskWorkspace();
    const activeDocs = snapshot.documents.filter((d) => !d.trashed);
    const activeSheets = snapshot.sheets.filter((s) => !s.trashed);
    const activeSlides = snapshot.slides.filter((s) => !s.trashed);
    const activePdfs = snapshot.pdfs.filter((p) => !p.trashed);

    const recentDiskItems = [
      ...activeDocs.map((d) => ({ id: d.id, title: d.title, type: 'doc' as const, updatedAt: d.updatedAt })),
      ...activeSheets.map((s) => ({ id: s.id, title: s.title, type: 'sheet' as const, updatedAt: s.updatedAt })),
      ...activeSlides.map((s) => ({ id: s.id, title: s.title, type: 'slide' as const, updatedAt: s.updatedAt })),
      ...activePdfs.map((p) => ({ id: p.id, title: p.title, type: 'pdf' as const, updatedAt: p.updatedAt })),
    ]
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .slice(0, 12);

    return NextResponse.json({
      ok: true,
      origin: req.nextUrl.origin,
      platform: process.platform,
      nodeVersion: process.version,
      projectRoot,
      serverScript,
      serverScriptExists: fs.existsSync(/*turbopackIgnore: true*/ serverScript),
      helpersScriptExists: fs.existsSync(/*turbopackIgnore: true*/ helpersScript),
      tsxAvailable:
        fs.existsSync(/*turbopackIgnore: true*/ tsxBinWin) ||
        fs.existsSync(/*turbopackIgnore: true*/ tsxBinUnix),
      storageFile,
      storageExists: fs.existsSync(/*turbopackIgnore: true*/ storageFile),
      browserExecutable: detectLocalBrowser(),
      diskCounts: {
        documents: activeDocs.length,
        sheets: activeSheets.length,
        slides: activeSlides.length,
        pdfs: activePdfs.length,
      },
      diskUpdatedAt: snapshot.updatedAt,
      recentDiskItems,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Failed reading MCP diagnostics' },
      { status: 500 }
    );
  }
}
