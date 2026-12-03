import { ProviderConfig, ProviderId } from '@/lib/types';

export const SEARCH_PROVIDER_IDS: readonly ProviderId[] = [
  'tavily',
  'brave',
  'serper',
  'serpapi',
  'exa',
  'jina',
  'searxng',
];

export const IMAGE_PROVIDER_IDS: readonly ProviderId[] = [
  'cloudflare-flux',
  'google-imagen',
  'openai-images',
  'bfl',
  'stability',
  'fal',
  'replicate',
  'together',
];

export interface ResolvedImageProviderCredentials {
  provider: ProviderId;
  apiKey: string;
  accountId?: string;
  model?: string;
  baseUrl?: string;
}

export interface ResolvedSearchProviderCredentials {
  provider: ProviderId;
  apiKey?: string;
  baseUrl?: string;
}

/**
 * Returns true only if at least one Search provider in Settings has valid credentials/URL configured.
 */
export function isSearchConfiguredInSettings(
  providers: Partial<Record<ProviderId, ProviderConfig>> | undefined
): boolean {
  if (!providers) return false;
  return SEARCH_PROVIDER_IDS.some((id) => {
    const p = providers[id];
    if (!p || p.isAdded === false) return false;
    if (id === 'searxng') {
      return Boolean(p.baseUrl && p.baseUrl.trim().length > 0 && p.enabled);
    }
    return Boolean(p.apiKey && p.apiKey.trim().length > 0);
  });
}

/**
 * Returns true only if at least one Image Generation provider in Settings has required credentials.
 * Cloudflare Workers AI (FLUX) requires both an API Token and an Account ID.
 */
export function isImageGenConfiguredInSettings(
  providers: Partial<Record<ProviderId, ProviderConfig>> | undefined,
  cloudflareConfig?: { accountId?: string; apiToken?: string }
): boolean {
  if (!providers) return false;
  return IMAGE_PROVIDER_IDS.some((id) => {
    const p = providers[id];
    if (!p || p.isAdded === false) return false;
    const hasKey = Boolean(p.apiKey && p.apiKey.trim().length > 0);
    if (!hasKey) return false;
    if (id === 'cloudflare-flux') {
      const acct = (p.accountId || cloudflareConfig?.accountId || '').trim();
      return acct.length > 0;
    }
    return true;
  });
}

export function resolveConfiguredSearchProvider(
  providers: Partial<Record<ProviderId, ProviderConfig>> | undefined
): ResolvedSearchProviderCredentials | undefined {
  if (!providers) return undefined;
  const candidates = SEARCH_PROVIDER_IDS.filter((id) => {
    const p = providers[id];
    if (!p || p.isAdded === false) return false;
    if (id === 'searxng') return Boolean(p.baseUrl?.trim() && p.enabled);
    return Boolean(p.apiKey?.trim());
  });
  if (candidates.length === 0) return undefined;
  const chosenId = candidates.find((id) => providers[id]?.status === 'connected') || candidates[0];
  const cfg = providers[chosenId];
  return {
    provider: chosenId,
    apiKey: cfg?.apiKey?.trim() || undefined,
    baseUrl: cfg?.baseUrl?.trim() || undefined,
  };
}

export function resolveConfiguredImageGenProvider(
  providers: Partial<Record<ProviderId, ProviderConfig>> | undefined,
  cloudflareConfig?: { accountId?: string; apiToken?: string }
): ResolvedImageProviderCredentials | undefined {
  if (!providers) return undefined;
  const candidates = IMAGE_PROVIDER_IDS.filter((id) => {
    const p = providers[id];
    if (!p || p.isAdded === false || !p.apiKey?.trim()) return false;
    if (id === 'cloudflare-flux') {
      return Boolean((p.accountId || cloudflareConfig?.accountId || '').trim());
    }
    return true;
  });
  if (candidates.length === 0) return undefined;
  const chosenId = candidates.find((id) => providers[id]?.status === 'connected') || candidates[0];
  const cfg = providers[chosenId];
  return {
    provider: chosenId,
    apiKey: cfg?.apiKey?.trim() || '',
    accountId:
      chosenId === 'cloudflare-flux'
        ? (cfg?.accountId || cloudflareConfig?.accountId || '').trim()
        : undefined,
    model: cfg?.selectedModel?.trim() || undefined,
    baseUrl: cfg?.baseUrl?.trim() || undefined,
  };
}

