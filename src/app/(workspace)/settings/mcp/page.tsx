'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useWorkspaceStore } from '@/lib/store';
import {
  Check,
  CheckCircle2,
  AlertTriangle,
  Copy,
  RefreshCw,
  Server,
  Terminal,
  FolderGit2,
  HardDrive,
  Globe,
  Wrench,
  FileText,
  Table2,
  Presentation,
  ArrowUpRight,
  UploadCloud,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface DiskItemSummary {
  id: string;
  title: string;
  type: 'doc' | 'sheet' | 'slide' | 'pdf';
  updatedAt: string;
}

interface McpStatusResponse {
  ok: boolean;
  origin: string;
  platform: string;
  nodeVersion: string;
  projectRoot: string;
  serverScript: string;
  serverScriptExists: boolean;
  helpersScriptExists: boolean;
  tsxAvailable: boolean;
  storageFile: string;
  storageExists: boolean;
  browserExecutable: string | null;
  diskCounts: {
    documents: number;
    sheets: number;
    slides: number;
    pdfs: number;
  };
  diskUpdatedAt: string;
  recentDiskItems: DiskItemSummary[];
}

type ClientId = 'antigravity' | 'claude' | 'cursor' | 'vscode';

const CLIENT_TABS: { id: ClientId; label: string; configPathHint: string }[] = [
  { id: 'antigravity', label: 'Antigravity / Gemini', configPathHint: '~/.gemini/antigravity/mcp_config.json' },
  { id: 'claude', label: 'Claude Desktop', configPathHint: '%APPDATA%/Claude/claude_desktop_config.json' },
  { id: 'cursor', label: 'Cursor', configPathHint: '.cursor/mcp.json' },
  { id: 'vscode', label: 'VS Code / Windsurf', configPathHint: '.vscode/mcp.json' },
];

const MCP_TOOLS: { name: string; category: string; summary: string }[] = [
  { name: 'get_docium_status', category: 'Server', summary: 'Check local server health, disk workspace counts, and Chromium/Edge availability.' },
  { name: 'ensure_docium_server', category: 'Server', summary: 'Auto-start the local Next.js server in the background if it is not running yet.' },
  { name: 'list_workspace_items', category: 'Workspace', summary: 'List documents, spreadsheets, presentations, and PDFs stored on disk.' },
  { name: 'get_workspace_item', category: 'Workspace', summary: 'Read full HTML/JSON/cell/slide contents of any workspace item by ID.' },
  { name: 'delete_workspace_item', category: 'Workspace', summary: 'Move a disk workspace item to Trash or delete permanently.' },
  { name: 'create_document', category: 'Documents', summary: 'Create rich HTML/Markdown documents with A4/Letter size, margins, columns & headers.' },
  { name: 'update_document', category: 'Documents', summary: 'Replace, append, prepend, find-and-replace, or update page setup on any document.' },
  { name: 'create_spreadsheet', category: 'Sheets', summary: 'Create multi-tab Excel-compatible workbooks with formulas (=SUM, =IF, =XLOOKUP) & styles.' },
  { name: 'update_spreadsheet', category: 'Sheets', summary: 'Update A1 cells, 2D row ranges, formulas, formatting, or add new sheet tabs.' },
  { name: 'create_presentation', category: 'Slides', summary: 'Compile multi-slide decks via Morph motion scenes or semantic blueprint archetypes.' },
  { name: 'update_presentation', category: 'Slides', summary: 'Update slides, append blueprints, or switch presentation themes dynamically.' },
  { name: 'export_item', category: 'Export', summary: 'Headlessly export PDF, DOCX, PPTX, XLSX, CSV, HTML, Markdown, or TXT directly to disk.' },
];

export default function McpSettingsPage() {
  const [status, setStatus] = useState<McpStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [selectedClient, setSelectedClient] = useState<ClientId>('antigravity');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/mcp/status', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Failed to inspect MCP server status');
      }
      setStatus(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach /api/mcp/status');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleSyncBrowserToDisk = async () => {
    setSyncing(true);
    setSyncNotice(null);
    try {
      const st = useWorkspaceStore.getState();
      const res = await fetch('/api/mcp/workspace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'sync_from_browser',
          documents: st.documents,
          sheets: st.sheets,
          slides: st.slides,
          pdfs: st.pdfs,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await loadStatus();
      setSyncNotice('Browser workspace synced cleanly to disk storage.');
      setTimeout(() => setSyncNotice(null), 2600);
    } catch (err) {
      setSyncNotice(err instanceof Error ? err.message : 'Sync failed');
    } finally {
      setSyncing(false);
    }
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const configJson = useMemo(() => {
    const root = status?.projectRoot || '<detecting-project-root>';
    const sep = root.includes('\\') ? '\\' : '/';
    const script =
      status?.serverScript || `${root}${sep}src${sep}mcp${sep}docium-mcp-server.ts`;
    const origin = status?.origin || 'http://127.0.0.1:4747';
    const isWin = status?.platform === 'win32' || root.includes(':\\');

    const command = isWin ? 'cmd' : 'npx';
    const args = isWin
      ? ['/c', 'npx', 'tsx', script]
      : ['tsx', script];

    const serverBlock = {
      command,
      args,
      cwd: root,
      env: {
        DOCIUM_URL: origin,
        DOCIUM_PROJECT_ROOT: root,
      },
    };

    if (selectedClient === 'vscode') {
      return JSON.stringify({ servers: { docium: { type: 'stdio', ...serverBlock } } }, null, 2);
    }
    return JSON.stringify({ mcpServers: { docium: serverBlock } }, null, 2);
  }, [status, selectedClient]);

  const cliCommand = useMemo(() => {
    const root = status?.projectRoot || '.';
    return `cd "${root}" && npm run mcp`;
  }, [status]);

  const activeClientMeta = CLIENT_TABS.find((t) => t.id === selectedClient) || CLIENT_TABS[0];

  const itemIcon = (type: DiskItemSummary['type']) => {
    if (type === 'sheet') return <Table2 className="w-3.5 h-3.5 text-emerald-500" />;
    if (type === 'slide') return <Presentation className="w-3.5 h-3.5 text-amber-500" />;
    return <FileText className="w-3.5 h-3.5 text-blue-500" />;
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--text)] flex items-center gap-2">
            <Server className="w-5 h-5 text-[var(--primary)]" />
            Model Context Protocol (MCP)
          </h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Connect Antigravity, Claude Desktop, Cursor, or any stdio MCP agent directly to Docium to create, edit, and export Docs, Sheets, and Slides headlessly.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadStatus()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors self-start cursor-pointer"
        >
          <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
          Refresh Diagnostics
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Live Server Diagnostics (Real Filesystem + Disk Storage Check) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span className="flex items-center gap-1.5 font-medium">
              <Server className="w-3.5 h-3.5 text-[var(--primary)]" /> MCP Entry Script
            </span>
            {status?.serverScriptExists ? (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-3 h-3" /> Ready
              </span>
            ) : (
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600">
                {loading ? 'Checking...' : 'Missing'}
              </span>
            )}
          </div>
          <p className="text-[11px] font-mono text-[var(--text)] truncate" title={status?.serverScript}>
            src/mcp/docium-mcp-server.ts
          </p>
          <p className="text-[11px] text-[var(--text-faint)]">
            Runtime: {status?.nodeVersion || 'Node'} · tsx {status?.tsxAvailable ? 'installed' : 'npx fallback'}
          </p>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span className="flex items-center gap-1.5 font-medium">
              <Globe className="w-3.5 h-3.5 text-[var(--primary)]" /> App HTTP Bridge
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-3 h-3" /> Live
            </span>
          </div>
          <p className="text-[11px] font-mono text-[var(--text)] truncate">{status?.origin || 'http://localhost:3000'}</p>
          <p className="text-[11px] text-[var(--text-faint)]">Auto-booted by ensure_docium_server if closed</p>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span className="flex items-center gap-1.5 font-medium">
              <HardDrive className="w-3.5 h-3.5 text-[var(--primary)]" /> Disk Workspace
            </span>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--surface-2)] text-[var(--text)]">
              {(status?.diskCounts.documents || 0) +
                (status?.diskCounts.sheets || 0) +
                (status?.diskCounts.slides || 0)}{' '}
              items
            </span>
          </div>
          <p className="text-[11px] font-mono text-[var(--text)] truncate" title={status?.storageFile}>
            .docium_storage/workspace/items.json
          </p>
          <p className="text-[11px] text-[var(--text-faint)]">
            {status?.diskCounts.documents ?? 0} Docs · {status?.diskCounts.sheets ?? 0} Sheets · {status?.diskCounts.slides ?? 0} Slides
          </p>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span className="flex items-center gap-1.5 font-medium">
              <FolderGit2 className="w-3.5 h-3.5 text-[var(--primary)]" /> PDF / DOCX Renderer
            </span>
            {status?.browserExecutable ? (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-3 h-3" /> Detected
              </span>
            ) : (
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600">
                Chrome/Edge needed
              </span>
            )}
          </div>
          <p className="text-[11px] font-mono text-[var(--text)] truncate" title={status?.browserExecutable || undefined}>
            {status?.browserExecutable || 'No Chromium binary found on standard paths'}
          </p>
          <p className="text-[11px] text-[var(--text-faint)]">Powers headless export_item to PDF/DOCX</p>
        </div>
      </div>

      {/* Agent Connection Configurator */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
              <Terminal className="w-4 h-4 text-[var(--primary)]" />
              Connect External Agents (Stdio MCP Config)
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Generated directly from your live project root (<span className="font-mono">{status?.projectRoot || 'resolving...'}</span>). Paste into <span className="font-mono text-[var(--text)]">{activeClientMeta.configPathHint}</span>.
            </p>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {CLIENT_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedClient(tab.id)}
                className={cn(
                  'px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer',
                  selectedClient === tab.id
                    ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                    : 'bg-[var(--surface-2)] text-[var(--text-muted)] border-[var(--border)] hover:text-[var(--text)]'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-5 space-y-4">
          <div className="relative rounded-xl border border-[var(--border)] bg-slate-950 text-slate-100 p-4 overflow-x-auto">
            <button
              type="button"
              onClick={() => void copyText('json', configJson)}
              className="absolute top-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-[11px] font-medium text-white transition-colors cursor-pointer"
            >
              {copiedKey === 'json' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedKey === 'json' ? 'Copied' : 'Copy JSON'}
            </button>
            <pre className="text-xs font-mono leading-relaxed pr-24">{configJson}</pre>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 px-4 py-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[var(--text)]">Manual Stdio Server Command</p>
              <p className="text-[11px] font-mono text-[var(--text-muted)] truncate mt-0.5">{cliCommand}</p>
            </div>
            <button
              type="button"
              onClick={() => void copyText('cli', cliCommand)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-2)] shrink-0 cursor-pointer"
            >
              {copiedKey === 'cli' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedKey === 'cli' ? 'Copied' : 'Copy Command'}
            </button>
          </div>
        </div>
      </div>

      {/* Sync Browser Items & Inspect Real Disk Items */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text)]">
              Disk-Synced Workspace Items ({status?.recentDiskItems.length || 0})
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Items saved on disk are readable and editable by external MCP agents even when your browser tab is closed.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {syncNotice && (
              <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">{syncNotice}</span>
            )}
            <button
              type="button"
              onClick={() => void handleSyncBrowserToDisk()}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-60 transition-opacity cursor-pointer"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              {syncing ? 'Syncing...' : 'Sync Browser -> Disk'}
            </button>
          </div>
        </div>

        {status && status.recentDiskItems.length > 0 ? (
          <div className="divide-y divide-[var(--border)]">
            {status.recentDiskItems.map((item) => (
              <div key={item.id} className="px-5 py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  {itemIcon(item.type)}
                  <span className="font-medium text-[var(--text)] truncate">{item.title}</span>
                  <span className="text-[10px] font-mono text-[var(--text-faint)] hidden sm:inline">{item.id}</span>
                </div>
                <Link
                  href={`/workspace/${item.id}`}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--primary)] hover:underline shrink-0"
                >
                  Open
                  <ArrowUpRight className="w-3 h-3" />
                </Link>
              </div>
            ))}
          </div>
        ) : (
          <div className="px-5 py-6 text-xs text-[var(--text-muted)] text-center">
            No items currently persisted in <span className="font-mono">.docium_storage/workspace/items.json</span>. Click &ldquo;Sync Browser -&gt; Disk&rdquo; or ask your MCP agent to call <span className="font-mono">create_document</span> / <span className="font-mono">create_presentation</span>.
          </div>
        )}
      </div>

      {/* Real Registered Tools Reference */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border)]">
          <h2 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
            <Wrench className="w-4 h-4 text-[var(--primary)]" />
            Registered MCP Tools ({MCP_TOOLS.length})
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Exact tool interface exposed by <span className="font-mono">src/mcp/docium-mcp-server.ts</span>.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:gap-px bg-[var(--border)]">
          {MCP_TOOLS.map((tool) => (
            <div key={tool.name} className="bg-[var(--surface)] p-4 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <code className="text-xs font-semibold font-mono text-[var(--primary)]">{tool.name}</code>
                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[var(--surface-2)] text-[var(--text-muted)]">
                  {tool.category}
                </span>
              </div>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">{tool.summary}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
