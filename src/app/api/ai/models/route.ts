import { NextRequest, NextResponse } from 'next/server';
import { ProviderId, ModelOption } from '@/lib/types';
import { getProviderCatalogItem, inferModelCapabilities } from '@/lib/ai/providers';
import { normalizeCloudflareAccountId } from '@/lib/ai/adapters/cloudflare';
import { verifyLocalApiRequest } from '@/lib/core/localSecurity';
import {
  getCloudflareSecret,
  getProviderSecret,
  isMaskedSecret,
} from '@/lib/core/secretsStore';

interface ModelsRequestPayload {
  providerId: ProviderId;
  apiKey?: string;
  baseUrl?: string;
  accountId?: string;
}

export async function GET(req: NextRequest) {
  const secErr = verifyLocalApiRequest(req);
  if (secErr) return secErr;

  const url = new URL(req.url);
  const providerId = url.searchParams.get('providerId') as ProviderId | null;
  const rawKey = url.searchParams.get('apiKey') || '';
  const apiKey =
    rawKey && !isMaskedSecret(rawKey)
      ? rawKey
      : providerId
      ? getProviderSecret(providerId)
      : '';
  const baseUrl = url.searchParams.get('baseUrl') || '';
  const rawAccount = url.searchParams.get('accountId') || '';
  const accountId =
    rawAccount || (providerId === 'cloudflare' ? getCloudflareSecret().accountId || '' : '');

  if (!providerId) {
    return NextResponse.json({ success: false, error: 'providerId query parameter is required' }, { status: 400 });
  }

  return discoverModels({ providerId, apiKey, baseUrl, accountId });
}

export async function POST(req: NextRequest) {
  const secErr = verifyLocalApiRequest(req);
  if (secErr) return secErr;

  try {
    const body = (await req.json()) as ModelsRequestPayload;
    if (!body?.providerId) {
      return NextResponse.json({ success: false, error: 'providerId is required' }, { status: 400 });
    }
    const resolvedKey =
      body.apiKey && !isMaskedSecret(body.apiKey)
        ? body.apiKey
        : getProviderSecret(body.providerId) ||
          (body.providerId === 'cloudflare' ? getCloudflareSecret().apiToken || '' : '');
    const resolvedAccount =
      body.accountId || (body.providerId === 'cloudflare' ? getCloudflareSecret().accountId || '' : '');
    return discoverModels({
      ...body,
      apiKey: resolvedKey,
      accountId: resolvedAccount,
    });
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON request payload' }, { status: 400 });
  }
}

async function discoverModels(params: ModelsRequestPayload) {
  const { providerId, apiKey = '', baseUrl = '', accountId = '' } = params;
  const catalogItem = getProviderCatalogItem(providerId);
  const fallbackModels = catalogItem?.models || [];

  try {
    // ----------------------------------------------------
    // 1. OLLAMA
    // ----------------------------------------------------
    if (providerId === 'ollama') {
      const endpoint = (baseUrl.trim() || 'http://localhost:11434').replace(/\/+$/, '');
      const res = await fetch(`${endpoint}/api/tags`, {
        signal: AbortSignal.timeout(4500),
      });

      if (!res.ok) {
        return NextResponse.json({
          success: false,
          error: `Ollama returned HTTP ${res.status}. Ensure Ollama is running.`,
          models: fallbackModels,
        });
      }

      const data = (await res.json()) as {
        models?: Array<{
          name: string;
          size?: number;
          details?: { parameter_size?: string; family?: string };
        }>;
      };

      const discovered: ModelOption[] = (data.models || []).map((m) => {
        const sizeMb = m.size ? Math.round(m.size / (1024 * 1024)) : 0;
        const sizeStr = sizeMb > 1024 ? `${(sizeMb / 1024).toFixed(1)} GB` : `${sizeMb} MB`;
        return {
          id: m.name,
          name: `${m.name} (${sizeStr})`,
          capabilities: inferModelCapabilities(m.name, m.name),
          description: `Locally installed model (${sizeStr})`,
        };
      });

      return NextResponse.json({
        success: true,
        source: 'live',
        models: discovered.length > 0 ? discovered : fallbackModels,
      });
    }

    // ----------------------------------------------------
    // 2. OPENAI
    // ----------------------------------------------------
    if (providerId === 'openai') {
      if (!apiKey.trim()) {
        return NextResponse.json({
          success: true,
          source: 'catalog',
          models: fallbackModels,
        });
      }

      const endpoint = (baseUrl.trim() || 'https://api.openai.com/v1').replace(/\/+$/, '');
      const res = await fetch(`${endpoint}/models`, {
        headers: { Authorization: `Bearer ${apiKey.trim()}` },
        signal: AbortSignal.timeout(5000),
      });

      if (res.ok) {
        const data = (await res.json()) as { data?: Array<{ id: string }> };
        const allowedPrefixes = ['gpt-4', 'gpt-5', 'gpt-6', 'o1', 'o3', 'o4', 'chatgpt'];
        const discovered: ModelOption[] = (data.data || [])
          .filter((m) => allowedPrefixes.some((p) => m.id.toLowerCase().startsWith(p)))
          .map((m) => ({
            id: m.id,
            name: m.id,
            capabilities: inferModelCapabilities(m.id),
          }));

        return NextResponse.json({
          success: true,
          source: 'live',
          models: discovered.length > 0 ? discovered : fallbackModels,
        });
      }
    }

    // ----------------------------------------------------
    // 2B. GEMINI
    // ----------------------------------------------------
    if (providerId === 'gemini' && apiKey.trim()) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey.trim())}`,
          { signal: AbortSignal.timeout(5000) }
        );
        if (res.ok) {
          const data = (await res.json()) as {
            models?: Array<{
              name: string;
              displayName?: string;
              description?: string;
              supportedGenerationMethods?: string[];
            }>;
          };
          const discovered: ModelOption[] = (data.models || [])
            .filter(
              (m) =>
                m.supportedGenerationMethods?.includes('generateContent') &&
                !m.name.includes('gemini-1.5') &&
                !m.name.includes('gemini-1.0') &&
                !m.name.includes('embedding')
            )
            .map((m) => {
              const id = m.name.replace(/^models\//, '');
              return {
                id,
                name: m.displayName || id,
                capabilities: inferModelCapabilities(id, m.displayName),
                description: m.description,
              };
            });

          if (discovered.length > 0) {
            return NextResponse.json({
              success: true,
              source: 'live',
              models: discovered,
            });
          }
        }
      } catch {
        // Fall through to catalog
      }
    }

    // ----------------------------------------------------
    // 3. GROQ
    // ----------------------------------------------------
    if (providerId === 'groq') {
      if (!apiKey.trim()) {
        return NextResponse.json({ success: true, source: 'catalog', models: fallbackModels });
      }

      const endpoint = (baseUrl.trim() || 'https://api.groq.com/openai/v1').replace(/\/+$/, '');
      const res = await fetch(`${endpoint}/models`, {
        headers: { Authorization: `Bearer ${apiKey.trim()}` },
        signal: AbortSignal.timeout(5000),
      });

      if (res.ok) {
        const data = (await res.json()) as { data?: Array<{ id: string }> };
        const discovered: ModelOption[] = (data.data || []).map((m) => ({
          id: m.id,
          name: m.id,
          capabilities: inferModelCapabilities(m.id),
        }));

        return NextResponse.json({
          success: true,
          source: 'live',
          models: discovered.length > 0 ? discovered : fallbackModels,
        });
      }
    }

    // ----------------------------------------------------
    // 4. OPENROUTER (LIVE VISION CATALOGUE ONLY)
    // ----------------------------------------------------
    if (providerId === 'openrouter') {
      const headers: Record<string, string> = {};
      if (apiKey.trim()) {
        headers['Authorization'] = `Bearer ${apiKey.trim()}`;
      }

      const res = await fetch('https://openrouter.ai/api/v1/models', {
        headers,
        signal: AbortSignal.timeout(8000),
      });

      if (res.ok) {
        const data = (await res.json()) as {
          data?: Array<{
            id: string;
            name?: string;
            description?: string;
            context_length?: number;
            architecture?: {
              modality?: string;
              input_modalities?: Array<string | { type?: string }>;
              output_modalities?: Array<string | { type?: string }>;
            };
          }>;
        };

        const hasModality = (
          list: Array<string | { type?: string }> | undefined,
          target: string
        ): boolean =>
          Array.isArray(list) &&
          list.some((item) =>
            typeof item === 'string'
              ? item.toLowerCase() === target
              : (item?.type || '').toLowerCase() === target
          );

        const discovered: ModelOption[] = (data.data || [])
          .filter((m) => {
            const arch = m.architecture;
            const supportsImageInput =
              hasModality(arch?.input_modalities, 'image') ||
              (typeof arch?.modality === 'string' && arch.modality.toLowerCase().includes('image->text'));
            const outputsText =
              !Array.isArray(arch?.output_modalities) || hasModality(arch?.output_modalities, 'text');
            return supportsImageInput && outputsText;
          })
          .map((m) => {
            const inferred = inferModelCapabilities(m.id, m.name);
            return {
              id: m.id,
              name: m.name || m.id,
              capabilities: {
                ...inferred,
                supportsVision: true,
                supportsText: true,
                contextWindow: m.context_length
                  ? m.context_length >= 1_000_000
                    ? `${(m.context_length / 1_000_000).toFixed(1).replace(/\.0$/, '')}M tokens`
                    : `${Math.round(m.context_length / 1000)}k tokens`
                  : '128k tokens',
              },
              description: m.description,
            };
          });

        return NextResponse.json({
          success: true,
          source: 'live',
          models: discovered.length > 0 ? discovered : fallbackModels,
        });
      }
    }

    // ----------------------------------------------------
    // 5. CLOUDFLARE WORKERS AI
    // ----------------------------------------------------
    if (providerId === 'cloudflare') {
      const cleanAccountId = normalizeCloudflareAccountId(accountId);
      const cleanApiToken = apiKey.trim();

      if (cleanAccountId && cleanApiToken) {
        try {
          const res = await fetch(
            `https://api.cloudflare.com/client/v4/accounts/${cleanAccountId}/ai/models/search?per_page=50`,
            {
              headers: { Authorization: `Bearer ${cleanApiToken}` },
              signal: AbortSignal.timeout(5000),
            }
          );

          if (res.ok) {
            const data = (await res.json()) as {
              result?: Array<{ name: string; description?: string; task?: { name?: string } }>;
            };

            const discovered: ModelOption[] = (data.result || []).map((m) => ({
              id: m.name,
              name: m.name.replace(/^@cf\//, ''),
              capabilities: inferModelCapabilities(m.name, m.name),
              description: m.description || m.task?.name,
            }));

            if (discovered.length > 0) {
              return NextResponse.json({
                success: true,
                source: 'live',
                models: discovered,
              });
            }
          }
        } catch {
          // Fall through to catalog
        }
      }
    }

    // ----------------------------------------------------
    // 5B. GITHUB MODELS (DYNAMIC IMAGE-INPUT CATALOGUE ONLY)
    // ----------------------------------------------------
    if (providerId === 'github-models') {
      const token = apiKey.trim();
      const catalogHeaders: Record<string, string> = {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      };
      if (token) {
        catalogHeaders['Authorization'] = `Bearer ${token}`;
      }

      interface GitHubCatalogEntry {
        id?: string;
        name?: string;
        friendly_name?: string;
        summary?: string;
        description?: string;
        supported_input_modalities?: string[];
        input_modalities?: string[];
        modalities?: string[];
        limits?: { max_context_window_tokens?: number };
      }

      const extractImageModels = (entries: GitHubCatalogEntry[]): ModelOption[] =>
        entries
          .filter((entry) => {
            const mods =
              entry.supported_input_modalities || entry.input_modalities || entry.modalities || [];
            return Array.isArray(mods) && mods.some((m) => String(m).toLowerCase() === 'image');
          })
          .map((entry) => {
            const id = entry.id || entry.name || '';
            const maxCtx = entry.limits?.max_context_window_tokens;
            const inferred = inferModelCapabilities(id, entry.friendly_name || entry.name);
            return {
              id,
              name: entry.friendly_name || entry.name || id,
              capabilities: {
                ...inferred,
                supportsVision: true,
                supportsText: true,
                contextWindow: maxCtx
                  ? maxCtx >= 1_000_000
                    ? `${(maxCtx / 1_000_000).toFixed(1).replace(/\.0$/, '')}M tokens`
                    : `${Math.round(maxCtx / 1000)}k tokens`
                  : inferred.contextWindow,
              },
              description: entry.summary || entry.description,
            };
          })
          .filter((m) => Boolean(m.id));

      try {
        const res = await fetch('https://models.github.ai/catalog/models', {
          headers: catalogHeaders,
          signal: AbortSignal.timeout(6000),
        });
        if (res.ok) {
          const json = (await res.json()) as GitHubCatalogEntry[] | { data?: GitHubCatalogEntry[] };
          const list = Array.isArray(json) ? json : json?.data || [];
          const visionModels = extractImageModels(list);
          return NextResponse.json({
            success: true,
            source: 'live',
            models: visionModels,
          });
        }
      } catch {
        // Fallback to Azure inference models list if available
      }

      if (token) {
        try {
          const res = await fetch('https://models.inference.ai.azure.com/models', {
            headers: { Authorization: `Bearer ${token}` },
            signal: AbortSignal.timeout(5000),
          });
          if (res.ok) {
            const json = (await res.json()) as GitHubCatalogEntry[] | { data?: GitHubCatalogEntry[] };
            const list = Array.isArray(json) ? json : json?.data || [];
            const visionModels = extractImageModels(list);
            return NextResponse.json({
              success: true,
              source: 'live',
              models: visionModels,
            });
          }
        } catch {
          // Return empty verified catalogue if endpoint unavailable
        }
      }

      return NextResponse.json({
        success: true,
        source: 'live',
        models: [],
      });
    }

    // ----------------------------------------------------
    // 6. HUGGING FACE & OPENAI-COMPATIBLE ENDPOINTS
    // ----------------------------------------------------
    if (
      providerId === 'custom' ||
      providerId === 'huggingface' ||
      providerId === 'mistral' ||
      providerId === 'xai' ||
      providerId === 'fireworks' ||
      providerId === 'together-chat' ||
      providerId === 'nvidia'
    ) {
      const defaultBaseMap: Record<string, string> = {
        custom: 'http://localhost:8000/v1',
        huggingface: 'https://router.huggingface.co/v1',
        mistral: 'https://api.mistral.ai/v1',
        xai: 'https://api.x.ai/v1',
        fireworks: 'https://api.fireworks.ai/inference/v1',
        'together-chat': 'https://api.together.xyz/v1',
        nvidia: 'https://integrate.api.nvidia.com/v1',
      };
      const rawEndpoint = baseUrl.trim() || defaultBaseMap[providerId];
      const endpoint = (
        providerId === 'huggingface' && rawEndpoint.includes('hf-inference')
          ? 'https://router.huggingface.co/v1'
          : rawEndpoint
      ).replace(/\/+$/, '');
      const headers: Record<string, string> = {};
      if (apiKey.trim()) {
        headers['Authorization'] = `Bearer ${apiKey.trim()}`;
      }

      try {
        const res = await fetch(`${endpoint}/models`, {
          headers,
          signal: AbortSignal.timeout(6000),
        });

        if (res.ok) {
          const json = (await res.json()) as
            | Array<{
                id: string;
                display_name?: string;
                type?: string;
                context_length?: number;
                architecture?: { input_modalities?: string[] };
              }>
            | {
                data?: Array<{
                  id: string;
                  display_name?: string;
                  type?: string;
                  context_length?: number;
                  architecture?: { input_modalities?: string[] };
                }>;
              };
          const rawList = Array.isArray(json) ? json : json?.data || [];
          const discovered: ModelOption[] = rawList
            .map((m) => {
              const inferred = inferModelCapabilities(m.id, m.display_name);
              const hasImgMod =
                Array.isArray(m.architecture?.input_modalities) &&
                m.architecture.input_modalities.some((mod) => mod.toLowerCase() === 'image');
              const isNonChatType =
                m.type === 'image' || m.type === 'embedding' || m.type === 'audio';
              return {
                id: m.id,
                name: m.display_name || m.id,
                capabilities: {
                  ...inferred,
                  supportsVision: !isNonChatType && (hasImgMod || inferred.supportsVision),
                  contextWindow: m.context_length
                    ? `${Math.round(m.context_length / 1000)}k tokens`
                    : inferred.contextWindow,
                },
              };
            })
            .filter((m) => m.capabilities.supportsVision);

          if (discovered.length > 0) {
            return NextResponse.json({
              success: true,
              source: 'live',
              models: discovered,
            });
          }
        }
      } catch {
        // Fall through to catalog
      }
    }

    // Default: return static catalog models
    return NextResponse.json({
      success: true,
      source: 'catalog',
      models: fallbackModels,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Model discovery failed';
    return NextResponse.json({
      success: false,
      error: message,
      models: fallbackModels,
    });
  }
}

