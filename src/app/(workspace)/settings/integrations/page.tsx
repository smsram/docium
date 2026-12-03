'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  ExternalLink,
  Copy,
  Check,
  Loader2,
  ShieldCheck,
  AlertCircle,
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
  permissionsNote?: string;
  hiddenInUi?: boolean;
}

const INTEGRATION_CATALOG: IntegrationCatalogItem[] = [
  {
    id: 'github',
    name: 'GitHub',
    category: 'engineering',
    description:
      'Authorize read-only access to your repositories so the AI agent can browse trees, inspect code, and read Markdown specs & docs.',
    fieldLabel: 'Personal Access Token (Optional Fallback)',
    fieldPlaceholder: 'github_pat_••••••••••••••••',
    secondaryLabel: 'Default Repository (optional owner/repo)',
    secondaryPlaceholder: 'smsram/docium',
    capabilities: ['Contents: Read-only', 'Metadata: Read-only', 'Code Search'],
    permissionsNote: 'GitHub App ID 6039795 • Read-only repository metadata & file contents',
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
    hiddenInUi: true,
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
    hiddenInUi: true,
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
    hiddenInUi: true,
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
    hiddenInUi: true,
  },
  {
    id: 'gdrive',
    name: 'Google Drive',
    category: 'storage',
    description:
      'Authorize read-only access to Google Drive so the AI agent can search and read your Docs, Sheets, Slides, PDFs, and uploaded files.',
    fieldLabel: 'OAuth Access Token (Optional Fallback)',
    fieldPlaceholder: 'ya29.••••••••••••••••',
    secondaryLabel: 'Account Label (optional)',
    secondaryPlaceholder: 'you@gmail.com',
    capabilities: ['drive.readonly', 'Docs / Sheets / Slides', 'PDF & Office Read'],
    permissionsNote: 'Google OAuth 2.0 • Scope: https://www.googleapis.com/auth/drive.readonly',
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
    hiddenInUi: true,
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
    hiddenInUi: true,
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
    hiddenInUi: true,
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
    hiddenInUi: true,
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
    hiddenInUi: true,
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
    hiddenInUi: true,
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
    hiddenInUi: true,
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
    hiddenInUi: true,
  },
];

const VISIBLE_CATALOG = INTEGRATION_CATALOG.filter((item) => !item.hiddenInUi);

const CATEGORIES: { id: IntegrationCategory; label: string }[] = [
  { id: 'all', label: 'All Platforms' },
  { id: 'storage', label: 'Docs & Storage' },
  { id: 'engineering', label: 'Engineering & Design' },
  { id: 'communication', label: 'Communication' },
  { id: 'automation', label: 'Data & Automation' },
];

const VISIBLE_CATEGORIES = CATEGORIES.filter(
  (c) => c.id === 'all' || VISIBLE_CATALOG.some((item) => item.category === c.id)
);

interface ServerIntegrationStatus {
  connected: boolean;
  hasToken: boolean;
  expired?: boolean;
  accountLabel?: string;
  connectedAt?: string;
  hasCustomClientSecret?: boolean;
}

export default function IntegrationsSettingsPage() {
  const { integrations, updateIntegration, disconnectIntegration } = useWorkspaceStore();
  const [category, setCategory] = useState<IntegrationCategory>('all');
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [tokenInput, setTokenInput] = useState('');
  const [workspaceInput, setWorkspaceInput] = useState('');
  const [clientSecretInput, setClientSecretInput] = useState('');
  const [savingManual, setSavingManual] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [serverStatuses, setServerStatuses] = useState<Record<string, ServerIntegrationStatus>>({});

  // Google popup auth tracking state
  const [googleAuthPending, setGoogleAuthPending] = useState(false);

  // GitHub Device Flow modal state
  const [githubDeviceModal, setGithubDeviceModal] = useState<{
    deviceCode: string;
    userCode: string;
    verificationUri: string;
    intervalSec: number;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const syncServerStatuses = useCallback(async () => {
    try {
      const res = await fetch('/api/integrations/status', { cache: 'no-store' });
      const data = (await res.json()) as {
        ok?: boolean;
        integrations?: Record<string, ServerIntegrationStatus>;
      };
      if (!data.ok || !data.integrations) return null;
      setServerStatuses(data.integrations);

      for (const id of ['github', 'gdrive'] as const) {
        const srv = data.integrations[id];
        if (!srv) continue;
        const cur = useWorkspaceStore.getState().integrations?.[id];
        if (srv.connected) {
          if (!cur?.connected || cur.accountLabel !== srv.accountLabel) {
            updateIntegration(id, {
              connected: true,
              accountLabel: srv.accountLabel || undefined,
              connectedAt: srv.connectedAt || new Date().toISOString(),
            });
          }
        } else if (cur?.connected && !srv.hasToken) {
          disconnectIntegration(id);
        }
      }
      return data.integrations;
    } catch {
      return null;
    }
  }, [updateIntegration, disconnectIntegration]);

  useEffect(() => {
    void syncServerStatuses();
  }, [syncServerStatuses]);

  // Listen for OAuth completion messages from Google/GitHub popup
  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      const d = ev.data as {
        type?: string;
        provider?: 'github' | 'gdrive';
        ok?: boolean;
        message?: string;
        accountLabel?: string;
      };
      if (!d || d.type !== 'docium-oauth-complete') return;

      if (d.provider === 'gdrive') {
        setGoogleAuthPending(false);
        if (d.ok) {
          setAuthError(null);
          updateIntegration('gdrive', {
            connected: true,
            accountLabel: d.accountLabel || 'Google Drive',
            connectedAt: new Date().toISOString(),
          });
          void syncServerStatuses();
        } else {
          setAuthError(d.message || 'Google Drive authorization failed.');
        }
      } else if (d.provider === 'github') {
        setGithubDeviceModal(null);
        if (d.ok) {
          setAuthError(null);
          updateIntegration('github', {
            connected: true,
            accountLabel: d.accountLabel || 'GitHub Connected',
            connectedAt: new Date().toISOString(),
          });
          void syncServerStatuses();
        } else {
          setAuthError(d.message || 'GitHub authorization failed.');
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [updateIntegration, syncServerStatuses]);

  // Poll server status while Google popup is open (fallback if COOP clears window.opener)
  useEffect(() => {
    if (!googleAuthPending) return;
    let cancelled = false;
    let ticks = 0;
    const id = setInterval(async () => {
      ticks += 1;
      if (cancelled || ticks > 90) {
        clearInterval(id);
        setGoogleAuthPending(false);
        return;
      }
      const res = await syncServerStatuses();
      if (res?.gdrive?.connected) {
        clearInterval(id);
        setGoogleAuthPending(false);
        setAuthError(null);
      }
    }, 1500);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [googleAuthPending, syncServerStatuses]);

  // Poll GitHub Device Flow until authorized or closed
  useEffect(() => {
    if (!githubDeviceModal) return;
    let cancelled = false;

    const scheduleNext = (delayMs: number) => {
      pollTimerRef.current = setTimeout(async () => {
        if (cancelled) return;
        try {
          const res = await fetch('/api/integrations/github/device', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'poll',
              deviceCode: githubDeviceModal.deviceCode,
            }),
          });
          const data = (await res.json()) as {
            ok?: boolean;
            status?: string;
            interval?: number;
            accountLabel?: string;
            error?: string;
          };
          if (cancelled) return;
          if (data.status === 'connected') {
            setGithubDeviceModal(null);
            setAuthError(null);
            updateIntegration('github', {
              connected: true,
              accountLabel: data.accountLabel || 'GitHub Connected',
              connectedAt: new Date().toISOString(),
            });
            void syncServerStatuses();
            return;
          }
          if (data.status === 'pending') {
            const nextMs = Math.max(3, data.interval || githubDeviceModal.intervalSec || 5) * 1000;
            scheduleNext(nextMs);
            return;
          }
          setAuthError(data.error || 'GitHub authorization timed out or was cancelled.');
          setGithubDeviceModal(null);
        } catch {
          if (!cancelled) {
            scheduleNext((githubDeviceModal.intervalSec || 5) * 1000);
          }
        }
      }, delayMs);
    };

    scheduleNext(Math.max(3, githubDeviceModal.intervalSec) * 1000);
    return () => {
      cancelled = true;
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
    };
  }, [githubDeviceModal, updateIntegration, syncServerStatuses]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return VISIBLE_CATALOG.filter((item) => {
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
    () => VISIBLE_CATALOG.filter((item) => integrations[item.id]?.connected).length,
    [integrations]
  );

  const activeItem = useMemo(
    () => VISIBLE_CATALOG.find((item) => item.id === editingId) || null,
    [editingId]
  );

  const startGoogleOAuth = () => {
    setAuthError(null);
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const authUrl = `/api/integrations/google/auth?openerOrigin=${encodeURIComponent(origin)}`;
    const popup = window.open(
      authUrl,
      'docium-google-oauth',
      'width=540,height=680,menubar=no,toolbar=no,status=no'
    );
    if (!popup) {
      window.location.href = authUrl;
      return;
    }
    setGoogleAuthPending(true);
  };

  const startGitHubOAuth = async () => {
    setAuthError(null);
    try {
      const res = await fetch('/api/integrations/github/device', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'start',
          openerOrigin: typeof window !== 'undefined' ? window.location.origin : '',
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        mode?: 'device' | 'oauth';
        authUrl?: string;
        deviceCode?: string;
        userCode?: string;
        verificationUri?: string;
        interval?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setAuthError(
          data.error ||
            'Could not start GitHub authorization. You can also connect with a read-only Personal Access Token via Configure.'
        );
        return;
      }
      if (data.mode === 'oauth' && data.authUrl) {
        window.open(data.authUrl, 'docium-github-oauth', 'width=560,height=700');
        return;
      }
      if (data.deviceCode && data.userCode) {
        const uri = data.verificationUri || 'https://github.com/login/device';
        try {
          await navigator.clipboard?.writeText(data.userCode);
          setCopiedCode(true);
          setTimeout(() => setCopiedCode(false), 2500);
        } catch {
          // ignore clipboard denial
        }
        setGithubDeviceModal({
          deviceCode: data.deviceCode,
          userCode: data.userCode,
          verificationUri: uri,
          intervalSec: data.interval || 5,
        });
        window.open(uri, 'docium-github-device', 'width=640,height=740');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to connect to GitHub.');
    }
  };

  const handlePrimaryConnect = (item: IntegrationCatalogItem) => {
    if (item.id === 'gdrive') {
      startGoogleOAuth();
      return;
    }
    if (item.id === 'github') {
      void startGitHubOAuth();
      return;
    }
    openConfigModal(item);
  };

  const openConfigModal = (item: IntegrationCatalogItem) => {
    const existing = integrations[item.id];
    setTokenInput('');
    setWorkspaceInput(existing?.accountLabel || '');
    setClientSecretInput('');
    setAuthError(null);
    setEditingId(item.id);
  };

  const handleSaveIntegration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeItem) return;
    setSavingManual(true);
    setAuthError(null);

    try {
      const trimmedToken = tokenInput.trim();
      const trimmedWorkspace = workspaceInput.trim();
      const trimmedSecret = clientSecretInput.trim();

      if (trimmedSecret) {
        await fetch('/api/integrations/status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'save_client_secret',
            integrationId: activeItem.id,
            clientSecret: trimmedSecret,
          }),
        });
      }

      if (trimmedToken) {
        const res = await fetch('/api/integrations/status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'save_pat',
            integrationId: activeItem.id,
            token: trimmedToken,
            accountLabel: trimmedWorkspace || undefined,
          }),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string; accountLabel?: string };
        if (!res.ok || !data.ok) {
          setAuthError(data.error || 'Token verification failed.');
          setSavingManual(false);
          return;
        }
        updateIntegration(activeItem.id, {
          connected: true,
          accountLabel: data.accountLabel || trimmedWorkspace || `${activeItem.name}`,
          connectedAt: new Date().toISOString(),
        });
      } else if (trimmedWorkspace && integrations[activeItem.id]?.connected) {
        await fetch('/api/integrations/status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'update_meta',
            integrationId: activeItem.id,
            accountLabel: trimmedWorkspace,
          }),
        });
        updateIntegration(activeItem.id, {
          accountLabel: trimmedWorkspace,
        });
      }

      await syncServerStatuses();
      setEditingId(null);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed updating integration');
    } finally {
      setSavingManual(false);
    }
  };

  const handleDisconnect = async (item: IntegrationCatalogItem) => {
    const confirmed = await showAppConfirm(
      `This will remove your saved read-only OAuth credentials for ${item.name}.`,
      {
        title: `Disconnect ${item.name}?`,
        confirmLabel: 'Disconnect',
        tone: 'danger',
      }
    );
    if (!confirmed) return;

    await fetch('/api/integrations/status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'disconnect', integrationId: item.id }),
    }).catch(() => {});

    disconnectIntegration(item.id);
    if (editingId === item.id) setEditingId(null);
    void syncServerStatuses();
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--text)]">Integrations</h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Authorize read-only access to GitHub and Google Drive so the AI agent can browse and read your files cleanly.
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--surface)] border border-[var(--border)] text-xs font-medium text-[var(--text)] self-start">
          <Plug className="w-3.5 h-3.5 text-[var(--primary)]" />
          {connectedCount} of {VISIBLE_CATALOG.length} connected
        </div>
      </div>

      {authError && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{authError}</span>
          </div>
          <button
            type="button"
            onClick={() => setAuthError(null)}
            className="p-0.5 hover:opacity-75 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          {VISIBLE_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors border cursor-pointer',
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
          const srv = serverStatuses[item.id];
          const isConnected = Boolean(state?.connected || srv?.connected);
          const isExpired = Boolean(isConnected && srv?.expired);
          const accountLabel = state?.accountLabel || srv?.accountLabel;
          const isGoogleWaiting = item.id === 'gdrive' && googleAuthPending;

          return (
            <div
              key={item.id}
              className={cn(
                'rounded-xl border bg-[var(--surface)] p-4 flex flex-col justify-between gap-4 transition-colors',
                isConnected && !isExpired
                  ? 'border-emerald-500/40'
                  : isExpired
                  ? 'border-amber-500/40'
                  : 'border-[var(--border)]'
              )}
            >
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] flex items-center justify-center shrink-0">
                  <ProviderLogo providerId={item.id} size={22} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[var(--text)] truncate">{item.name}</h3>
                    {isConnected && !isExpired ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shrink-0">
                        <CheckCircle2 className="w-3 h-3" />
                        Connected
                      </span>
                    ) : isExpired ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 shrink-0">
                        Session Expired
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[var(--surface-2)] text-[var(--text-faint)] shrink-0">
                        Available
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--text-muted)] mt-1 leading-relaxed">{item.description}</p>
                  {item.permissionsNote && (
                    <p className="text-[10px] text-[var(--text-faint)] mt-1.5 flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3 text-[var(--primary)] shrink-0" />
                      <span className="truncate">{item.permissionsNote}</span>
                    </p>
                  )}
                  {isConnected && accountLabel && (
                    <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1.5 font-medium truncate">
                      Linked: {accountLabel}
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
                      className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-600 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      title={`Disconnect ${item.name}`}
                    >
                      <Unplug className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {isConnected && (
                    <button
                      type="button"
                      onClick={() => openConfigModal(item)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[var(--border)] text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
                      title={`Configure ${item.name}`}
                    >
                      <Settings2 className="w-3.5 h-3.5" />
                      Configure
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handlePrimaryConnect(item)}
                    disabled={isGoogleWaiting}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer disabled:opacity-60',
                      isConnected && !isExpired
                        ? 'border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)]'
                        : 'bg-[var(--primary)] text-white hover:opacity-90'
                    )}
                  >
                    {isGoogleWaiting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Authorizing...
                      </>
                    ) : isConnected && !isExpired ? (
                      <>
                        <Link2 className="w-3.5 h-3.5" />
                        Re-auth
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

      {/* GitHub Device Authorization Modal */}
      {githubDeviceModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[96] flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4"
            onClick={() => setGithubDeviceModal(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] flex items-center justify-center">
                    <ProviderLogo providerId="github" size={20} />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-[var(--text)]">Authorize GitHub Access</h2>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Enter the verification code on GitHub to link your account
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setGithubDeviceModal(null)}
                  className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-2)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-center">
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-4 py-4 space-y-2">
                  <p className="text-[11px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">
                    One-Time Verification Code
                  </p>
                  <div className="flex items-center justify-center gap-2">
                    <span className="font-mono text-2xl font-bold tracking-[0.2em] text-[var(--text)]">
                      {githubDeviceModal.userCode}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard?.writeText(githubDeviceModal.userCode);
                          setCopiedCode(true);
                          setTimeout(() => setCopiedCode(false), 2000);
                        } catch {}
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--accent)] cursor-pointer"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--primary)]" />
                  <span>Waiting for GitHub authorization...</span>
                </div>

                <div className="flex items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      window.open(
                        githubDeviceModal.verificationUri,
                        'docium-github-device',
                        'width=640,height=740'
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--primary)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open GitHub Authorization
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Configure / Advanced Credentials Modal */}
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
                      Credentials stored strictly locally in encrypted secrets storage
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-2)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <div className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 px-3.5 py-2.5">
                  <div className="text-xs">
                    <p className="font-medium text-[var(--text)]">Browser OAuth Sign-In</p>
                    <p className="text-[10px] text-[var(--text-muted)]">
                      {activeItem.id === 'github'
                        ? 'Uses GitHub App Iv23liAY4OhUYgVAXOYF (read-only)'
                        : 'Uses Google drive.readonly OAuth'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const target = activeItem;
                      setEditingId(null);
                      handlePrimaryConnect(target);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--primary)] px-3 py-1.5 text-[11px] font-semibold text-white hover:opacity-90 cursor-pointer"
                  >
                    <Link2 className="w-3 h-3" />
                    Authorize
                  </button>
                </div>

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

                <div>
                  <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
                    Optional Local Client Secret{' '}
                    {serverStatuses[activeItem.id]?.hasCustomClientSecret ? '(Saved locally)' : ''}
                  </label>
                  <input
                    type="password"
                    value={clientSecretInput}
                    onChange={(e) => setClientSecretInput(e.target.value)}
                    placeholder={
                      activeItem.id === 'gdrive'
                        ? 'GOCSPX-... (enables offline refresh tokens)'
                        : 'Optional GitHub App Client Secret'
                    }
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] outline-none focus:border-[var(--primary)]"
                  />
                </div>
              </div>

              <div className="px-5 py-3.5 border-t border-[var(--border)] bg-[var(--surface-2)]/60 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-2)] border border-[var(--border)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingManual}
                  className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[var(--primary)] text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {savingManual ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}
    </div>
  );
}
