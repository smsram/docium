'use client';

import React, { useState, useMemo, useEffect, useSyncExternalStore } from 'react';
import { useWorkspaceStore } from '@/lib/store';
import {
  flushWorkspaceSyncNow,
  getSettingsSyncStatus,
  markProviderSecretCleared,
  subscribeSettingsSyncStatus,
} from '@/lib/storage/backendSync';
import { PROVIDER_CATALOG, getChatVisionModels, getProviderModels } from '@/lib/ai/providers';
import { ProviderId, IntegrationCategory, ModelOption } from '@/lib/types';
import { ProviderLogo } from '@/components/ai/ProviderLogos';
import { Select, SelectOption } from '@/components/ui/Select';
import {
  Check,
  Eye,
  EyeOff,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Plus,
  Trash2,
  Search,
  X,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Globe,
  ImageIcon,
  Copy,
} from 'lucide-react';

export default function AiSettingsPage() {
  const {
    providers,
    updateProviderConfig,
    defaultProvider,
    setDefaultProvider,
    testProviderConnection,
    addProviderToConfigured,
    removeProviderFromConfigured,
    cloudflareConfig,
    updateCloudflareConfig,
    setDiscoveredModels,
    ollamaInstalledModels,
  } = useWorkspaceStore();

  const [activeCategory, setActiveCategory] = useState<IntegrationCategory>('ai');
  const [showKeys, setShowKeys] = useState<Record<string, boolean>>({});
  const [revealingId, setRevealingId] = useState<string | null>(null);
  const [expandedAdvanced, setExpandedAdvanced] = useState<Record<string, boolean>>({});
  const [testingId, setTestingId] = useState<string | null>(null);
  const [syncingModelsId, setSyncingModelsId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Record<string, { success: boolean; message: string }>>({});
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState('');

  const handleSyncModels = React.useCallback(
    async (id: ProviderId) => {
      const cfg = providers[id];
      if (!cfg) return;
      setSyncingModelsId(id);
      try {
        const res = await fetch('/api/ai/models', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            providerId: id,
            apiKey: cfg.apiKey,
            baseUrl: cfg.baseUrl,
            accountId: cfg.accountId || (id === 'cloudflare' ? cloudflareConfig.accountId : undefined),
          }),
        });
        const json = (await res.json().catch(() => null)) as
          | { success?: boolean; source?: string; models?: ModelOption[] }
          | null;
        if (json?.success && Array.isArray(json.models)) {
          const visionOnly = json.models.filter((m) => m.capabilities?.supportsVision);
          if (visionOnly.length > 0 || id === 'github-models') {
            setDiscoveredModels(id, visionOnly);
            if (visionOnly.length > 0 && (!cfg.selectedModel || id === 'github-models')) {
              if (!visionOnly.some((m) => m.id === cfg.selectedModel)) {
                updateProviderConfig(id, { selectedModel: visionOnly[0].id });
              }
            }
          }
        }
      } catch {
        // Non-fatal
      } finally {
        setSyncingModelsId((prev) => (prev === id ? null : prev));
      }
    },
    [providers, cloudflareConfig.accountId, setDiscoveredModels, updateProviderConfig]
  );

  // Auto-sync live vision catalogue once for dynamic catalog providers when added
  const autoSyncedRef = React.useRef<Set<string>>(new Set());
  useEffect(() => {
    for (const id of ['openrouter', 'github-models'] as const) {
      const cfg = providers[id];
      if (!cfg?.isAdded) continue;
      if (id === 'github-models' && !cfg.apiKey?.trim()) continue;
      if ((cfg.discoveredModels?.length || 0) === 0 && !autoSyncedRef.current.has(id)) {
        autoSyncedRef.current.add(id);
        void handleSyncModels(id);
      }
    }
  }, [providers, handleSyncModels]);

  const syncStatus = useSyncExternalStore(
    subscribeSettingsSyncStatus,
    getSettingsSyncStatus,
    () => 'idle' as const
  );

  const toggleShowKey = async (id: ProviderId) => {
    const nextShow = !showKeys[id];
    setShowKeys((prev) => ({ ...prev, [id]: nextShow }));
    if (nextShow) {
      const curVal =
        providers[id]?.apiKey || (id === 'cloudflare' ? cloudflareConfig.apiToken : '') || '';
      if (curVal.includes('•••')) {
        setRevealingId(id);
        try {
          const res = await fetch('/api/secrets/reveal', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'reveal', providerId: id }),
          });
          if (res.ok) {
            const json = (await res.json()) as { ok?: boolean; apiKey?: string; accountId?: string };
            if (json.ok && json.apiKey) {
              updateProviderConfig(id, {
                apiKey: json.apiKey,
                ...(json.accountId && !providers[id]?.accountId ? { accountId: json.accountId } : {}),
              });
              if (id === 'cloudflare') {
                updateCloudflareConfig({
                  apiToken: json.apiKey,
                  ...(json.accountId && !cloudflareConfig.accountId ? { accountId: json.accountId } : {}),
                });
              }
            }
          }
        } catch {
          // Non-fatal if reveal request fails
        } finally {
          setRevealingId((prev) => (prev === id ? null : prev));
        }
      }
    }
  };

  const toggleAdvanced = (id: string) => {
    setExpandedAdvanced((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleTest = async (id: ProviderId) => {
    if (id === 'cloudflare' || id === 'cloudflare-flux') {
      const cfg = providers[id] || { apiKey: '', accountId: '' };
      const accs = (cfg.accountId || (id === 'cloudflare' ? cloudflareConfig.accountId : '') || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const tokens = (cfg.apiKey || (id === 'cloudflare' ? cloudflareConfig.apiToken : '') || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (!accs.length || !tokens.length) {
        setFeedback((prev) => ({
          ...prev,
          [id]: { success: false, message: 'Account ID and API Token required' },
        }));
        return;
      }
      if (accs.length !== tokens.length) {
        setFeedback((prev) => ({
          ...prev,
          [id]: {
            success: false,
            message: `${accs.length} Account ID(s) ≠ ${tokens.length} Token(s)`,
          },
        }));
        return;
      }
    }

    await flushWorkspaceSyncNow(false);
    setTestingId(id);
    const result = await testProviderConnection(id);
    setTestingId(null);
    await flushWorkspaceSyncNow(false);
    if (result.success) {
      setFeedback((prev) => ({
        ...prev,
        [id]: { success: true, message: result.message || 'Connected' },
      }));
    } else {
      setFeedback((prev) => ({
        ...prev,
        [id]: { success: false, message: result.error || 'Connection failed' },
      }));
    }
  };

  const categoryCounts = useMemo(() => {
    const counts: Record<IntegrationCategory, { configured: number; connected: number }> = {
      ai: { configured: 0, connected: 0 },
      search: { configured: 0, connected: 0 },
      image: { configured: 0, connected: 0 },
    };
    for (const item of PROVIDER_CATALOG) {
      const cfg = providers[item.id];
      if (cfg?.isAdded) {
        counts[item.category].configured += 1;
        if (cfg.status === 'connected') counts[item.category].connected += 1;
      }
    }
    return counts;
  }, [providers]);

  const categoryCatalog = useMemo(
    () => PROVIDER_CATALOG.filter((p) => p.category === activeCategory),
    [activeCategory]
  );

  const configuredCategoryProviders = useMemo(
    () =>
      categoryCatalog.filter((item) => {
        const config = providers[item.id];
        return config && config.isAdded;
      }),
    [categoryCatalog, providers]
  );

  const connectedAiProviders = useMemo(
    () =>
      PROVIDER_CATALOG.filter((item) => {
        if (item.category !== 'ai') return false;
        const config = providers[item.id];
        return config && config.isAdded && config.status === 'connected';
      }),
    [providers]
  );

  useEffect(() => {
    if (connectedAiProviders.length === 1) {
      const onlyProvider = connectedAiProviders[0];
      if (defaultProvider !== onlyProvider.id) {
        setDefaultProvider(onlyProvider.id);
      }
    }
  }, [connectedAiProviders, defaultProvider, setDefaultProvider]);

  const defaultProviderConfig = providers[defaultProvider];
  const isDefaultProviderConnected =
    defaultProviderConfig &&
    defaultProviderConfig.isAdded &&
    defaultProviderConfig.status === 'connected';

  const addableCatalog = useMemo(() => {
    const q = catalogSearch.toLowerCase().trim();
    return PROVIDER_CATALOG.filter((item) => {
      const config = providers[item.id];
      if (config && config.isAdded) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.models.some((m) => m.name.toLowerCase().includes(q))
      );
    });
  }, [catalogSearch, providers]);

  const handleAddFromModal = (id: ProviderId, category: IntegrationCategory) => {
    addProviderToConfigured(id);
    setActiveCategory(category);
    setIsAddModalOpen(false);
    setCatalogSearch('');
  };

  const hasSavedMainCloudflare = Boolean(
    (providers.cloudflare?.accountId || cloudflareConfig.accountId || '').trim() &&
      (providers.cloudflare?.apiKey || cloudflareConfig.apiToken || '').trim()
  );

  const categoryTabs: Array<{
    id: IntegrationCategory;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'ai', label: 'AI Models', icon: Sparkles },
    { id: 'search', label: 'Web Search', icon: Globe },
    { id: 'image', label: 'Image Gen', icon: ImageIcon },
  ];

  return (
    <div className="max-w-4xl space-y-5 pb-12">
      {/* Compact Header & Category Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap text-xs">
          {categoryTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeCategory === tab.id;
            const c = categoryCounts[tab.id];
            return (
              <button
                key={tab.id}
                onClick={() => setActiveCategory(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-medium transition-all cursor-pointer ${
                  active
                    ? 'bg-[var(--primary)] text-white shadow-xs'
                    : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--accent)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                {c.configured > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0 text-[10px] font-mono ${
                      active
                        ? 'bg-white/20 text-white'
                        : c.connected > 0
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-[var(--accent)] text-[var(--text-muted)]'
                    }`}
                  >
                    {c.connected}/{c.configured}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {syncStatus === 'saving' && (
            <span className="text-[11px] text-[var(--text-muted)] font-medium animate-pulse">
              Saving encrypted keys...
            </span>
          )}
          {syncStatus === 'saved' && (
            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
              <CheckCircle2 className="h-3 w-3" />
              <span>Saved</span>
            </span>
          )}
          {syncStatus === 'error' && (
            <button
              type="button"
              onClick={() => void flushWorkspaceSyncNow(false)}
              className="text-[11px] text-rose-500 font-medium hover:underline cursor-pointer"
            >
              Retry Save
            </button>
          )}
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary)] text-white px-3 py-1.5 text-xs font-semibold hover:bg-[var(--primary-hover)] transition-all shadow-xs cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Provider</span>
          </button>
        </div>
      </div>

      {/* Compact Default AI Selector (AI Tab) */}
      {activeCategory === 'ai' && (
        <>
          {!isDefaultProviderConnected && connectedAiProviders.length > 0 && (
            <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-amber-500/30 bg-amber-50/50 dark:bg-amber-950/20 text-amber-800 dark:text-amber-300 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-500" />
                <span className="truncate">
                  Default <strong>{defaultProviderConfig?.name || defaultProvider}</strong> offline
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDefaultProvider(connectedAiProviders[0].id)}
                className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-medium text-[11px] shrink-0 hover:bg-amber-700 cursor-pointer"
              >
                Use {connectedAiProviders[0].name}
              </button>
            </div>
          )}

          {connectedAiProviders.length >= 2 && (
            <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <ProviderLogo providerId={defaultProvider} size={18} />
                <span className="font-medium text-[var(--text)]">Default AI</span>
                <span className="text-[10px] rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-medium px-2 py-0.5">
                  {connectedAiProviders.length} active
                </span>
              </div>
              <div className="w-52 shrink-0">
                <Select
                  value={defaultProvider}
                  onChange={(val) => setDefaultProvider(val as ProviderId)}
                  options={connectedAiProviders.map((p) => ({
                    value: p.id,
                    label: p.name,
                  }))}
                  placeholder="Default provider..."
                />
              </div>
            </div>
          )}
        </>
      )}

      {/* Provider Cards */}
      {configuredCategoryProviders.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border)] p-10 text-center bg-[var(--surface)] space-y-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--accent)]">
            {activeCategory === 'ai' ? (
              <Sparkles className="h-5 w-5 text-[var(--primary)]" />
            ) : activeCategory === 'search' ? (
              <Globe className="h-5 w-5 text-[var(--primary)]" />
            ) : (
              <ImageIcon className="h-5 w-5 text-[var(--primary)]" />
            )}
          </div>
          <p className="text-xs font-medium text-[var(--text)]">
            No {activeCategory === 'ai' ? 'AI' : activeCategory === 'search' ? 'Search' : 'Image'} providers added
          </p>
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--primary)] text-white px-3 py-1.5 text-xs font-semibold hover:bg-[var(--primary-hover)] transition-all shadow-xs cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Provider</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {configuredCategoryProviders.map((provider) => {
            const config = providers[provider.id] || {
              id: provider.id,
              name: provider.name,
              category: provider.category,
              enabled: true,
              apiKey: '',
              selectedModel: provider.models[0]?.id || '',
              status: 'unconfigured',
              isAdded: true,
            };

            const isDefault = defaultProvider === provider.id && provider.category === 'ai';
            const isShown = showKeys[provider.id];
            const isAdvancedOpen = expandedAdvanced[provider.id];
            const isTesting = testingId === provider.id;
            const fb = feedback[provider.id];
            const isConnected = config.status === 'connected';
            const hasError = config.status === 'error';

            const isOllama = provider.id === 'ollama';
            const isCloudflare = provider.id === 'cloudflare' || provider.id === 'cloudflare-flux';
            const isCloudflareChat = provider.id === 'cloudflare';
            const isCloudflareImage = provider.id === 'cloudflare-flux';

            const visionOllamaModels = ollamaInstalledModels.filter((m) => m.hasVision);
            const modelOptions: SelectOption[] =
              isOllama && visionOllamaModels.length > 0
                ? visionOllamaModels.map((m) => ({
                    value: m.name,
                    label: m.name,
                    sublabel: `${m.size} • Vision`,
                  }))
                : (provider.category === 'ai'
                    ? getChatVisionModels(provider.id, config)
                    : getProviderModels(provider.id, config)
                  ).map((m) => ({
                    value: m.id,
                    label: m.name,
                  }));

            const cfAccountVal =
              config.accountId || (isCloudflareChat ? cloudflareConfig.accountId : '') || '';
            const cfTokenVal =
              config.apiKey || (isCloudflareChat ? cloudflareConfig.apiToken : '') || '';
            const cfAccCount = cfAccountVal
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean).length;
            const cfTokCount = cfTokenVal
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean).length;
            const isCfMismatch =
              isCloudflare && cfAccCount > 0 && cfTokCount > 0 && cfAccCount !== cfTokCount;

            const cfConstructedEndpoint = `https://api.cloudflare.com/client/v4/accounts/${
              cfAccountVal || '{account_id}'
            }/ai/run/${
              config.selectedModel ||
              (isCloudflareImage
                ? '@cf/black-forest-labs/flux-1-schnell'
                : '@cf/qwen/qwen3.8-27b')
            }`;

            return (
              <div
                key={provider.id}
                className={`rounded-xl border transition-all overflow-hidden bg-[var(--surface)] ${
                  isDefault
                    ? 'border-[var(--primary)] ring-1 ring-[var(--primary)]/20 shadow-xs'
                    : 'border-[var(--border)]'
                }`}
              >
                {/* Compact Header */}
                <div className="px-4 py-3 flex items-center justify-between gap-3 border-b border-[var(--border-subtle)]">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent)] border border-[var(--border)] shrink-0">
                      <ProviderLogo providerId={provider.id} size={20} />
                    </div>
                    <div className="min-w-0 flex items-center gap-2 flex-wrap">
                      <h3 className="font-semibold text-xs text-[var(--text)] truncate">
                        {provider.name}
                      </h3>
                      {isDefault && (
                        <span className="text-[10px] rounded-md bg-[var(--primary-light)] text-[var(--primary)] px-1.5 py-0.5 font-semibold">
                          Default
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isConnected ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3 w-3" />
                        <span>Connected</span>
                      </span>
                    ) : hasError ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/10 border border-rose-500/20 px-2 py-0.5 text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                        <AlertCircle className="h-3 w-3" />
                        <span>Error</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-[var(--accent)] border border-[var(--border)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                        Unconfigured
                      </span>
                    )}

                    {provider.category === 'ai' && !isDefault && (
                      <button
                        onClick={() => setDefaultProvider(provider.id)}
                        className="rounded-lg border border-[var(--border)] px-2 py-1 text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--accent)] transition-colors cursor-pointer"
                      >
                        Set Default
                      </button>
                    )}

                    <button
                      onClick={() => removeProviderFromConfigured(provider.id)}
                      className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-500 hover:bg-[var(--accent)] transition-colors cursor-pointer"
                      title="Remove provider"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Compact Fields Body */}
                <div className="p-4 space-y-3 text-xs bg-[var(--surface-elevated)]/25">
                  {isOllama ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="font-semibold text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
                          Endpoint URL
                        </label>
                        <input
                          type="text"
                          value={config.baseUrl ?? 'http://localhost:11434'}
                          onChange={(e) =>
                            updateProviderConfig('ollama', {
                              baseUrl: e.target.value,
                              status: 'unconfigured',
                            })
                          }
                          placeholder="http://localhost:11434"
                          className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-mono text-[var(--text)] outline-none focus:border-[var(--primary)]"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="font-semibold text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
                          Model {isConnected && ollamaInstalledModels.length > 0 ? `(${ollamaInstalledModels.length})` : ''}
                        </label>
                        <Select
                          value={config.selectedModel}
                          onChange={(val) => updateProviderConfig('ollama', { selectedModel: val })}
                          options={modelOptions}
                          placeholder="Select model..."
                        />
                      </div>
                    </div>
                  ) : isCloudflare ? (
                    <div className="space-y-3">
                      {isCloudflareImage && hasSavedMainCloudflare && (!cfAccountVal || !cfTokenVal) && (
                        <button
                          type="button"
                          onClick={() => {
                            const mainAcct = (providers.cloudflare?.accountId || cloudflareConfig.accountId || '').trim();
                            const mainTok = (providers.cloudflare?.apiKey || cloudflareConfig.apiToken || '').trim();
                            updateProviderConfig('cloudflare-flux', {
                              accountId: mainAcct,
                              apiKey: mainTok,
                              status: 'unconfigured',
                            });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--primary)]/30 bg-[var(--primary-light)]/50 px-2.5 py-1 text-[11px] font-medium text-[var(--primary)] hover:bg-[var(--primary-light)] cursor-pointer"
                        >
                          <Copy className="h-3 w-3" />
                          <span>Copy Account ID &amp; Token from Cloudflare AI</span>
                        </button>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between">
                            <label className="font-semibold text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
                              Account ID
                            </label>
                            <a
                              href="https://dash.cloudflare.com/?to=/:account/ai/workers-ai"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[10px] text-[var(--primary)] hover:underline inline-flex items-center gap-0.5"
                            >
                              <span>Dashboard</span>
                              <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          </div>
                          <input
                            type="text"
                            value={cfAccountVal}
                            onChange={(e) => {
                              const val = e.target.value.trim();
                              updateProviderConfig(provider.id, { accountId: val, status: 'unconfigured' });
                              if (isCloudflareChat) {
                                updateCloudflareConfig({ accountId: val });
                              }
                            }}
                            onBlur={() => void flushWorkspaceSyncNow(false)}
                            placeholder="32-char Account ID (or id1, id2)"
                            className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-mono text-[var(--text)] outline-none focus:border-[var(--primary)]"
                          />
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between">
                            <label className="font-semibold text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
                              API Token
                            </label>
                            <a
                              href={provider.docsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[10px] text-[var(--primary)] hover:underline inline-flex items-center gap-0.5"
                            >
                              <span>Create token</span>
                              <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          </div>
                          <div className="relative">
                            <input
                              type={isShown ? 'text' : 'password'}
                              value={cfTokenVal}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (!val.trim()) markProviderSecretCleared(provider.id);
                                updateProviderConfig(provider.id, { apiKey: val, status: 'unconfigured' });
                                if (isCloudflareChat) {
                                  updateCloudflareConfig({ apiToken: val });
                                }
                              }}
                              onBlur={() => void flushWorkspaceSyncNow(false)}
                              placeholder="Token (or tok1, tok2 paired 1:1)"
                              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] pl-3 pr-9 py-1.5 text-xs font-mono text-[var(--text)] outline-none focus:border-[var(--primary)]"
                            />
                            <button
                              type="button"
                              onClick={() => void toggleShowKey(provider.id)}
                              disabled={revealingId === provider.id}
                              className="absolute right-2.5 top-2 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer disabled:opacity-50"
                              title={isShown ? 'Hide key' : 'Show saved key'}
                            >
                              {isShown ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                            </button>
                          </div>
                        </div>
                      </div>

                      {isCfMismatch && (
                        <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-[11px]">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          <span>Account IDs ({cfAccCount}) and Tokens ({cfTokCount}) must match 1:1.</span>
                        </div>
                      )}

                      <div className="space-y-1">
                        <label className="font-semibold text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
                          Model
                        </label>
                        <Select
                          value={config.selectedModel}
                          onChange={(val) => {
                            updateProviderConfig(provider.id, { selectedModel: val });
                            if (isCloudflareChat) {
                              updateCloudflareConfig({ selectedModel: val });
                            }
                          }}
                          options={modelOptions}
                          placeholder="Select Cloudflare model..."
                        />
                      </div>

                      <div>
                        <button
                          type="button"
                          onClick={() => toggleAdvanced(provider.id)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer select-none"
                        >
                          {isAdvancedOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                          <span>Custom Endpoint</span>
                        </button>

                        {isAdvancedOpen && (
                          <div className="mt-2">
                            <input
                              type="text"
                              value={config.baseUrl || ''}
                              onChange={(e) =>
                                updateProviderConfig(provider.id, {
                                  baseUrl: e.target.value,
                                  status: 'unconfigured',
                                })
                              }
                              placeholder={cfConstructedEndpoint}
                              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-mono text-[var(--text)] outline-none focus:border-[var(--primary)]"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className={(modelOptions.length > 0 || provider.category === 'ai') && provider.requiresApiKey ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : 'space-y-3'}>
                        {provider.requiresApiKey && (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between">
                              <label className="font-semibold text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
                                API Key
                              </label>
                              <a
                                href={provider.docsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[10px] text-[var(--primary)] hover:underline inline-flex items-center gap-0.5"
                              >
                                <span>Get key</span>
                                <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            </div>
                            <div className="relative">
                              <input
                                type={isShown ? 'text' : 'password'}
                                value={config.apiKey || ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (!val.trim()) markProviderSecretCleared(provider.id);
                                  updateProviderConfig(provider.id, {
                                    apiKey: val,
                                    status: 'unconfigured',
                                  });
                                }}
                                onBlur={() => void flushWorkspaceSyncNow(false)}
                                placeholder="sk-... (comma-separated to rotate)"
                                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] pl-3 pr-9 py-1.5 text-xs font-mono text-[var(--text)] outline-none focus:border-[var(--primary)]"
                              />
                              <button
                                type="button"
                                onClick={() => void toggleShowKey(provider.id)}
                                disabled={revealingId === provider.id}
                                className="absolute right-2.5 top-2 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer disabled:opacity-50"
                                title={isShown ? 'Hide key' : 'Show saved key'}
                              >
                                {isShown ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                              </button>
                            </div>
                          </div>
                        )}

                        {(modelOptions.length > 0 || provider.category === 'ai') && (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between">
                              <label className="font-semibold text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
                                Model {modelOptions.length > 0 ? `(${modelOptions.length})` : ''}
                              </label>
                              {provider.category === 'ai' && provider.id !== 'anthropic' && provider.id !== 'custom' && (
                                <button
                                  type="button"
                                  onClick={() => void handleSyncModels(provider.id)}
                                  disabled={syncingModelsId === provider.id}
                                  className="inline-flex items-center gap-1 text-[10px] text-[var(--primary)] hover:underline cursor-pointer disabled:opacity-50"
                                  title="Refresh live vision-capable models"
                                >
                                  <RefreshCw className={`h-2.5 w-2.5 ${syncingModelsId === provider.id ? 'animate-spin' : ''}`} />
                                  <span>{syncingModelsId === provider.id ? 'Syncing...' : 'Sync live'}</span>
                                </button>
                              )}
                            </div>
                            {modelOptions.length > 0 ? (
                              <Select
                                value={config.selectedModel}
                                onChange={(val) => updateProviderConfig(provider.id, { selectedModel: val })}
                                options={modelOptions}
                                placeholder="Select model..."
                              />
                            ) : (
                              <div className="rounded-lg border border-dashed border-[var(--border)] px-3 py-1.5 text-[11px] text-[var(--text-muted)]">
                                {syncingModelsId === provider.id
                                  ? 'Loading image-capable models from live catalogue...'
                                  : 'Enter API key and click Test or Sync live to load image-capable models.'}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {provider.supportsCustomBaseUrl && (
                        <div>
                          <button
                            type="button"
                            onClick={() => toggleAdvanced(provider.id)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer select-none"
                          >
                            {isAdvancedOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                            <span>{provider.id === 'searxng' ? 'Instance URL' : 'Custom Base URL'}</span>
                          </button>

                          {(isAdvancedOpen || provider.id === 'searxng') && (
                            <div className="mt-1.5">
                              <input
                                type="text"
                                value={config.baseUrl || ''}
                                onChange={(e) =>
                                  updateProviderConfig(provider.id, {
                                    baseUrl: e.target.value,
                                    status: 'unconfigured',
                                  })
                                }
                                placeholder={provider.defaultBaseUrl || 'https://...'}
                                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-mono text-[var(--text)] outline-none focus:border-[var(--primary)]"
                              />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Test Action Footer */}
                  <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)]">
                    <button
                      onClick={() => handleTest(provider.id)}
                      disabled={isTesting || Boolean(isCfMismatch)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text)] hover:bg-[var(--accent)] hover:border-[var(--primary)] transition-all disabled:opacity-50 cursor-pointer"
                    >
                      {isTesting ? (
                        <>
                          <RefreshCw className="h-3 w-3 animate-spin" />
                          <span>Testing...</span>
                        </>
                      ) : (
                        <>
                          <Check className="h-3 w-3" />
                          <span>Test Connection</span>
                        </>
                      )}
                    </button>

                    {fb && (
                      <span
                        className={`text-[11px] truncate max-w-md ${
                          fb.success
                            ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {fb.message}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Compact Add Provider Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-2xs">
          <div className="w-full max-w-2xl rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-2xl space-y-3 max-h-[82vh] flex flex-col">
            <div className="flex items-center justify-between pb-2.5 border-b border-[var(--border)] shrink-0">
              <h3 className="font-semibold text-sm text-[var(--text)]">Add Provider</h3>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="rounded-lg p-1 text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--accent)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="relative shrink-0">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input
                type="text"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder="Filter platforms..."
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--input-bg)] pl-8 pr-3 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--primary)]"
                autoFocus
              />
            </div>

            <div className="flex-1 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2 pr-0.5">
              {addableCatalog.length === 0 ? (
                <div className="col-span-full text-center py-8 text-xs text-[var(--text-muted)]">
                  {catalogSearch ? `No match for "${catalogSearch}"` : 'All providers added'}
                </div>
              ) : (
                addableCatalog.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)]/60 p-2.5 hover:border-[var(--primary)] transition-all"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--surface)] border border-[var(--border)] shrink-0">
                        <ProviderLogo providerId={item.id} size={18} />
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-xs text-[var(--text)] truncate">
                          {item.name}
                        </div>
                        <span className="text-[10px] font-mono text-[var(--text-muted)]">
                          {item.category === 'ai' ? 'AI' : item.category === 'search' ? 'Search' : 'Image'}
                        </span>
                      </div>
                    </div>

                    <button
                      onClick={() => handleAddFromModal(item.id, item.category)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[var(--primary)] text-white px-2.5 py-1 text-[11px] font-semibold hover:bg-[var(--primary-hover)] transition-all shrink-0 cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Add</span>
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
