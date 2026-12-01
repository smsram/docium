'use client';

import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useWorkspaceStore } from '@/lib/store';
import { ProviderLogo } from '@/components/ai/ProviderLogos';
import { showAppConfirm } from '@/components/ui/AppDialog';
import {
  CheckCircle2,
  Search,
  Settings2,
  Plug,
  X,
  KeyRound,
  Link2,
  Unplug,
} from 'lucide-react';
import { cn } from '@/lib/utils';

type IntegrationCategory = 'all' | 'storage' | 'engineering' | 'communication' | 'automation';

interface IntegrationCatalogItem {
  id: string;
  name: string;
  category: Exclude<IntegrationCategory, 'all'>;
  description: string;
  fieldLabel: string;
  fieldPlaceholder: string;
  secondaryLabel: string;
  secondaryPlaceholder: string;
  capabilities: string[];
}

const INTEGRATION_CATALOG: IntegrationCatalogItem[] = [
  {
    id: 'github',
    name: 'GitHub',
    category: 'engineering',
    description: 'Sync Markdown specs, pull PR summaries, and export technical RFCs directly to repositories.',
    fieldLabel: 'Personal Access Token',
    fieldPlaceholder: 'ghp_••••••••••••••••••••',
    secondaryLabel: 'Default Repository (owner/repo)',
    secondaryPlaceholder: 'acme/engineering-docs',
    capabilities: ['Sync RFCs', 'Import READMEs', 'PR Context'],
  },
  {
    id: 'linear',
    name: 'Linear',
    category: 'engineering',
    description: 'Import sprint issues, roadmap milestones, and project updates into docs and slide decks.',
    fieldLabel: 'Linear API Key',
    fieldPlaceholder: 'lin_api_••••••••••••••••',
    secondaryLabel: 'Workspace Slug',
    secondaryPlaceholder: 'acme-product',
    capabilities: ['Roadmap Sync', 'Issue Context', 'Release Notes'],
  },
  {
    id: 'jira',
    name: 'Jira',
    category: 'engineering',
    description: 'Pull epics, sprint velocity metrics, and ticket tables into spreadsheets and QBR decks.',
    fieldLabel: 'Atlassian API Token',
    fieldPlaceholder: 'ATATT3x••••••••••••••••',
    secondaryLabel: 'Site Domain',
    secondaryPlaceholder: 'acme.atlassian.net',
    capabilities: ['Sprint Tables', 'Epic Tracking', 'QBR Metrics'],
  },
  {
    id: 'slack',
    name: 'Slack',
    category: 'communication',
    description: 'Share AI-generated briefs, export slide summaries, and pull channel threads into context.',
    fieldLabel: 'Bot / Webhook Token',
    fieldPlaceholder: 'xoxb-••••••••••••••••',
    secondaryLabel: 'Default Channel',
    secondaryPlaceholder: '#product-updates',
    capabilities: ['Post Summaries', 'Thread Import', 'Team Alerts'],
  },
  {
    id: 'discord',
    name: 'Discord',
    category: 'communication',
    description: 'Publish release notes, project updates, and generated reports to community or team channels.',
    fieldLabel: 'Webhook URL',
    fieldPlaceholder: 'https://discord.com/api/webhooks/...',
    secondaryLabel: 'Channel Name',
    secondaryPlaceholder: '#announcements',
    capabilities: ['Webhook Publish', 'Release Digests'],
  },
  {
    id: 'gdrive',
    name: 'Google Drive',
    category: 'storage',
    description: 'Import Docs, Sheets, and PDFs as AI sources and back up exported files to Drive folders.',
    fieldLabel: 'OAuth Client / Token',
    fieldPlaceholder: 'ya29.••••••••••••••••',
    secondaryLabel: 'Target Folder',
    secondaryPlaceholder: '/Docium Exports',
    capabilities: ['Drive Import', 'Cloud Backup', 'PDF Sync'],
  },
  {
    id: 'onedrive',
    name: 'Microsoft OneDrive',
    category: 'storage',
    description: 'Connect SharePoint & OneDrive libraries to import Word, Excel, and PowerPoint files.',
    fieldLabel: 'Microsoft Graph Token',
    fieldPlaceholder: 'EwB••••••••••••••••',
    secondaryLabel: 'Drive / Folder Path',
    secondaryPlaceholder: '/Documents/Workspace',
    capabilities: ['Office Import', 'Cloud Sync'],
  },
  {
    id: 'dropbox',
    name: 'Dropbox',
    category: 'storage',
    description: 'Access team Dropbox folders for research PDFs, spreadsheets, and media assets.',
    fieldLabel: 'Dropbox Access Token',
    fieldPlaceholder: 'sl.••••••••••••••••',
    secondaryLabel: 'Root Folder',
    secondaryPlaceholder: '/Team Assets',
    capabilities: ['Asset Picker', 'PDF Sources'],
  },
  {
    id: 'notion',
    name: 'Notion',
    category: 'storage',
    description: 'Import Notion databases and wiki pages as structured research sources or formatted documents.',
    fieldLabel: 'Internal Integration Secret',
    fieldPlaceholder: 'secret_••••••••••••••••',
    secondaryLabel: 'Workspace Name',
    secondaryPlaceholder: 'Company Wiki',
    capabilities: ['Wiki Import', 'Database Tables'],
  },
  {
    id: 'confluence',
    name: 'Confluence',
    category: 'storage',
    description: 'Pull engineering runbooks, architecture specs, and team spaces into your Docium library.',
    fieldLabel: 'Confluence API Token',
    fieldPlaceholder: 'ATATT3x••••••••••••••••',
    secondaryLabel: 'Space Key',
    secondaryPlaceholder: 'ENG',
    capabilities: ['Runbook Import', 'Spec Sync'],
  },
  {
    id: 'figma',
    name: 'Figma',
    category: 'engineering',
    description: 'Embed live design frames and export high-resolution mockups directly into slides and PRDs.',
    fieldLabel: 'Personal Access Token',
    fieldPlaceholder: 'figd_••••••••••••••••',
    secondaryLabel: 'Team / File URL',
    secondaryPlaceholder: 'https://www.figma.com/file/...',
    capabilities: ['Frame Embeds', 'Slide Visuals'],
  },
  {
    id: 'airtable',
    name: 'Airtable',
    category: 'automation',
    description: 'Sync structured bases and CRM tables directly into Docium Spreadsheets with live formulas.',
    fieldLabel: 'Personal Access Token',
    fieldPlaceholder: 'pat••••••••••••••••',
    secondaryLabel: 'Base ID',
    secondaryPlaceholder: 'appXXXXXXXXXXXXXX',
    capabilities: ['Base Sync', 'Sheet Import'],
  },
  {
    id: 'hubspot',
    name: 'HubSpot',
    category: 'automation',
    description: 'Pull pipeline forecasts, deal metrics, and campaign ROI into executive decks and sheets.',
    fieldLabel: 'Private App Token',
    fieldPlaceholder: 'pat-na1-••••••••••••••••',
    secondaryLabel: 'Portal ID',
    secondaryPlaceholder: '12345678',
    capabilities: ['CRM Metrics', 'QBR Decks'],
  },
  {
    id: 'zapier',
    name: 'Zapier',
    category: 'automation',
    description: 'Trigger automated workflows via webhooks whenever a document, sheet, or deck is updated.',
    fieldLabel: 'Zapier Webhook URL',
    fieldPlaceholder: 'https://hooks.zapier.com/hooks/catch/...',
    secondaryLabel: 'Workflow Label',
    secondaryPlaceholder: 'Export to CRM',
    capabilities: ['5,000+ Apps', 'Event Webhooks'],
  },
];

const CATEGORIES: { id: IntegrationCategory; label: string }[] = [
  { id: 'all', label: 'All Platforms' },
  { id: 'storage', label: 'Docs & Storage' },
  { id: 'engineering', label: 'Engineering & Design' },
  { id: 'communication', label: 'Communication' },
  { id: 'automation', label: 'Data & Automation' },
];

export default function IntegrationsSettingsPage() {
  const { integrations, updateIntegration, disconnectIntegration } = useWorkspaceStore();
  const [category, setCategory] = useState<IntegrationCategory>('all');
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [tokenInput, setTokenInput] = useState('');
  const [workspaceInput, setWorkspaceInput] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return INTEGRATION_CATALOG.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.capabilities.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [category, search]);

  const connectedCount = useMemo(
    () => INTEGRATION_CATALOG.filter((item) => integrations[item.id]?.connected).length,
    [integrations]
  );

  const activeItem = useMemo(
    () => INTEGRATION_CATALOG.find((item) => item.id === editingId) || null,
    [editingId]
  );

  const openConfigModal = (item: IntegrationCatalogItem) => {
    const existing = integrations[item.id];
    setTokenInput(existing?.workspaceUrl || '');
    setWorkspaceInput(existing?.accountLabel || '');
    setEditingId(item.id);
  };

  const handleSaveIntegration = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeItem) return;
    const trimmedToken = tokenInput.trim();
    const trimmedWorkspace = workspaceInput.trim();
    updateIntegration(activeItem.id, {
      connected: true,
      workspaceUrl: trimmedToken || undefined,
      accountLabel: trimmedWorkspace || `${activeItem.name} Workspace`,
      connectedAt: new Date().toISOString(),
    });
    setEditingId(null);
  };

  const handleDisconnect = async (item: IntegrationCatalogItem) => {
    const confirmed = await showAppConfirm(
      `This will remove your saved credentials and workspace link for ${item.name}.`,
      {
        title: `Disconnect ${item.name}?`,
        confirmLabel: 'Disconnect',
        tone: 'danger',
      }
    );
    if (!confirmed) return;
    disconnectIntegration(item.id);
    if (editingId === item.id) setEditingId(null);
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--text)]">Integrations</h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Connect external tools, cloud storage, and engineering platforms to import context and automate exports.
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--surface)] border border-[var(--border)] text-xs font-medium text-[var(--text)] self-start">
          <Plug className="w-3.5 h-3.5 text-[var(--primary)]" />
          {connectedCount} of {INTEGRATION_CATALOG.length} connected
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors border',
                category === cat.id
                  ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                  : 'bg-[var(--surface)] text-[var(--text-muted)] border-[var(--border)] hover:text-[var(--text)]'
              )}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64">
          <Search className="w-3.5 h-3.5 text-[var(--text-faint)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search integrations..."
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] placeholder:text-[var(--text-faint)] outline-none focus:border-[var(--primary)]"
          />
        </div>
      </div>

      {/* Integration Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((item) => {
          const state = integrations[item.id];
          const isConnected = Boolean(state?.connected);
          return (
            <div
              key={item.id}
              className={cn(
                'rounded-xl border bg-[var(--surface)] p-4 flex flex-col justify-between gap-4 transition-colors',
                isConnected ? 'border-emerald-500/40' : 'border-[var(--border)]'
              )}
            >
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] flex items-center justify-center shrink-0">
                  <ProviderLogo providerId={item.id} size={22} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[var(--text)] truncate">{item.name}</h3>
                    {isConnected ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shrink-0">
                        <CheckCircle2 className="w-3 h-3" />
                        Connected
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[var(--surface-2)] text-[var(--text-faint)] shrink-0">
                        Available
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--text-muted)] mt-1 leading-relaxed">{item.description}</p>
                  {isConnected && state?.accountLabel && (
                    <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1.5 font-medium truncate">
                      Linked: {state.accountLabel}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--border-subtle)]">
                <div className="flex flex-wrap gap-1">
                  {item.capabilities.map((cap) => (
                    <span
                      key={cap}
                      className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-2)] text-[var(--text-muted)] border border-[var(--border-subtle)]"
                    >
                      {cap}
                    </span>
                  ))}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {isConnected && (
                    <button
                      type="button"
                      onClick={() => handleDisconnect(item)}
                      className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-600 hover:bg-rose-500/10 transition-colors"
                      title={`Disconnect ${item.name}`}
                    >
                      <Unplug className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openConfigModal(item)}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors',
                      isConnected
                        ? 'border border-[var(--border)] text-[var(--text)] hover:bg-[var(--surface-2)]'
                        : 'bg-[var(--primary)] text-white hover:opacity-90'
                    )}
                  >
                    {isConnected ? (
                      <>
                        <Settings2 className="w-3.5 h-3.5" />
                        Configure
                      </>
                    ) : (
                      <>
                        <Link2 className="w-3.5 h-3.5" />
                        Connect
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="rounded-xl border border-dashed border-[var(--border)] p-10 text-center text-sm text-[var(--text-muted)]">
          No integrations match &ldquo;{search}&rdquo;.
        </div>
      )}

      {/* Connect / Configure Modal */}
      {activeItem &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[95] flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
            onClick={() => setEditingId(null)}
          >
            <form
              onSubmit={handleSaveIntegration}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] flex items-center justify-center">
                    <ProviderLogo providerId={activeItem.id} size={20} />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-[var(--text)]">
                      Configure {activeItem.name}
                    </h2>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Stored locally in your encrypted workspace state
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-2)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
                    {activeItem.fieldLabel}
                  </label>
                  <div className="relative">
                    <KeyRound className="w-3.5 h-3.5 text-[var(--text-faint)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="password"
                      value={tokenInput}
                      onChange={(e) => setTokenInput(e.target.value)}
                      placeholder={activeItem.fieldPlaceholder}
                      className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] outline-none focus:border-[var(--primary)]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
                    {activeItem.secondaryLabel}
                  </label>
                  <input
                    type="text"
                    value={workspaceInput}
                    onChange={(e) => setWorkspaceInput(e.target.value)}
                    placeholder={activeItem.secondaryPlaceholder}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] outline-none focus:border-[var(--primary)]"
                  />
                </div>
              </div>

              <div className="px-5 py-3.5 border-t border-[var(--border)] bg-[var(--surface-2)]/60 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-2)] border border-[var(--border)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[var(--primary)] text-white hover:opacity-90"
                >
                  {integrations[activeItem.id]?.connected ? 'Update Connection' : 'Connect'}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}
    </div>
  );
}
