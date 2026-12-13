/**
 * Web Research Tools
 * Searches the web, opens URLs with SSRF validation, extracts text, and generates citations.
 */

import { ToolDefinition } from './types';
import { safeFetch } from '../security/ssrfGuard';
import {
  executeWithKeyRotation,
  isCredentialError,
  parseCommaSeparatedKeys,
} from '../credentials';
import { fetchAndVerifyRemoteImageAsDataUrl } from './imageGenTools';
import { saveBinaryAsset } from '@/lib/core/workspaceCore';

export interface NormalizedSearchResultItem {
  title: string;
  url: string;
  snippet: string;
  domain: string;
  publishedDate?: string;
  score?: number;
}

function extractDomain(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return rawUrl;
  }
}

interface ExtractedWebImageHit {
  title?: string;
  imageUrl: string;
  sourceUrl?: string;
  sourceImageUrl?: string;
  width?: number;
  height?: number;
}

/**
 * Verifies candidate web image URLs on the server (retrying across Referer policies)
 * and caches valid binary images as local `/api/assets/<id>` URLs so blocked or 403/404 URLs
 * are skipped before reaching the chat UI or Document/Slide tools.
 */
async function verifyAndCacheWebImageHits<T extends ExtractedWebImageHit>(
  hits: T[],
  signal?: AbortSignal,
  maxKeep = 8
): Promise<T[]> {
  if (!hits || hits.length === 0) return [];
  const verified: T[] = [];
  const seenUrls = new Set<string>();
  const batchSize = 4;

  for (let i = 0; i < hits.length && verified.length < maxKeep; i += batchSize) {
    if (signal?.aborted) break;
    const batch = hits.slice(i, i + batchSize);
    const settled = await Promise.all(
      batch.map(async (hit) => {
        const rawUrl = (hit?.imageUrl || '').trim();
        if (!rawUrl || seenUrls.has(rawUrl)) return null;
        seenUrls.add(rawUrl);

        if (/^(\/api\/assets\/|data:image\/)/i.test(rawUrl)) {
          return hit;
        }

        const check = await fetchAndVerifyRemoteImageAsDataUrl(rawUrl, signal);
        if (!check.ok) return null;

        let resolvedUrl = check.dataUrl;
        if (check.bytes) {
          try {
            const saved = saveBinaryAsset(check.bytes, check.mimeType);
            resolvedUrl = saved.url;
          } catch {
            // Keep verified dataUrl if local disk cache cannot be written
          }
        }

        return {
          ...hit,
          imageUrl: resolvedUrl,
          sourceImageUrl: rawUrl,
        } as T;
      })
    );

    for (const item of settled) {
      if (item && verified.length < maxKeep) {
        verified.push(item);
      }
    }
  }

  return verified;
}

function buildWebImageStructuredBlocks(
  hits: ExtractedWebImageHit[],
  fallbackPrompt: string,
  providerLabel: string,
  maxBlocks = 8
) {
  const seen = new Set<string>();
  const out: Array<{
    type: 'image';
    image: {
      id: string;
      url: string;
      prompt: string;
      aspectRatio: '16:9' | '1:1' | '4:3' | '9:16';
      provider: string;
      createdAt: string;
    };
  }> = [];

  for (let i = 0; i < hits.length && out.length < maxBlocks; i++) {
    const hit = hits[i];
    const cleanUrl = (hit?.imageUrl || '').trim();
    if (!/^(?:https?:\/\/|\/api\/assets\/|data:image\/)/i.test(cleanUrl) || seen.has(cleanUrl)) continue;
    seen.add(cleanUrl);
    const aspectRatio: '16:9' | '1:1' | '4:3' | '9:16' =
      hit.width && hit.height
        ? hit.width > hit.height * 1.15
          ? '16:9'
          : hit.height > hit.width * 1.15
            ? '9:16'
            : '1:1'
        : '16:9';
    out.push({
      type: 'image',
      image: {
        id: `webimg-${Date.now()}-${out.length}-${Math.random().toString(36).slice(2, 6)}`,
        url: cleanUrl,
        prompt: (hit.title || fallbackPrompt || 'Online image').trim(),
        aspectRatio,
        provider: providerLabel,
        createdAt: new Date().toISOString(),
      },
    });
  }
  return out;
}

function extractHtmlImages(html: string, baseUrl: string, maxCount = 8): ExtractedWebImageHit[] {
  const results: ExtractedWebImageHit[] = [];
  const seen = new Set<string>();
  const skipRe = /(favicon|sprite|pixel|spacer|1x1|blank\.gif|loader|spinner|\.ico(?:\?|$))/i;

  const pushCandidate = (rawSrc: string, rawAlt = '') => {
    const s = (rawSrc || '').trim().replace(/&amp;/g, '&');
    if (!s || s.startsWith('data:') || s.startsWith('javascript:') || skipRe.test(s)) return;
    let abs = s;
    try {
      abs = new URL(s, baseUrl).toString();
    } catch {
      return;
    }
    if (!/^https?:\/\//i.test(abs) || seen.has(abs)) return;
    seen.add(abs);
    results.push({ title: rawAlt.trim() || extractDomain(abs), imageUrl: abs, sourceUrl: baseUrl });
  };

  // 1. OpenGraph / Twitter image metadata
  const metaRe = /<meta\b[^>]*?(?:property|name)=["'](?:og:image|twitter:image(?::src)?)["'][^>]*?\bcontent=["']([^"']+)["'][^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = metaRe.exec(html)) !== null && results.length < maxCount) {
    pushCandidate(m[1], 'Featured page image');
  }
  const metaRevRe = /<meta\b[^>]*?\bcontent=["']([^"']+)["'][^>]*?(?:property|name)=["'](?:og:image|twitter:image(?::src)?)["'][^>]*>/gi;
  while ((m = metaRevRe.exec(html)) !== null && results.length < maxCount) {
    pushCandidate(m[1], 'Featured page image');
  }

  // 2. Visible <img> tags
  const imgTagRe = /<img\b([^>]+)>/gi;
  while ((m = imgTagRe.exec(html)) !== null && results.length < maxCount) {
    const attrs = m[1];
    const srcMatch = attrs.match(/\b(?:src|data-src|data-original)=["']([^"']+)["']/i);
    if (!srcMatch) continue;
    const altMatch = attrs.match(/\balt=["']([^"']*)["']/i);
    const widthMatch = attrs.match(/\bwidth=["']?(\d+)/i);
    const heightMatch = attrs.match(/\bheight=["']?(\d+)/i);
    const w = widthMatch ? Number(widthMatch[1]) : undefined;
    const h = heightMatch ? Number(heightMatch[1]) : undefined;
    if ((w && w < 32) || (h && h < 32)) continue;
    pushCandidate(srcMatch[1], altMatch?.[1] || '');
  }

  return results.slice(0, maxCount);
}

export const webSearchTool: ToolDefinition = {
  name: 'web_search',
  label: 'Web Search',
  description: 'Search the live web for recent information, technical documentation, citations, or data.',
  activityLabel: 'Searching the web',
  parameters: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: 'Web search query.',
      },
      numResults: {
        type: 'number',
        description: 'Number of search results to return (defaults to 5, max 8).',
      },
    },
    required: ['query'],
  },
  execute: async (args, context) => {
    const query = String(args.query || '').trim();
    if (!query) return { success: false, error: 'Query is required' };

    const limit = typeof args.numResults === 'number' ? Math.min(args.numResults, 8) : 5;

    // Check configured search provider and keys
    const searchProvider = context.searchProvider;
    const tavilyKey = context.apiKeys?.['tavily'];
    const braveKey = context.apiKeys?.['brave'];
    const serperKey = context.apiKeys?.['serper'];
    const serpapiKey = context.apiKeys?.['serpapi'];
    const exaKey = context.apiKeys?.['exa'];
    const jinaKey = context.apiKeys?.['jina'];
    const searxngBaseUrl = context.apiKeys?.['searxngBaseUrl'];

    const activeProvider =
      searchProvider ||
      (braveKey
        ? 'brave'
        : tavilyKey
          ? 'tavily'
          : serperKey
            ? 'serper'
            : serpapiKey
              ? 'serpapi'
              : exaKey
                ? 'exa'
                : jinaKey
                  ? 'jina'
                  : searxngBaseUrl
                    ? 'searxng'
                    : undefined);

    const activeKey =
      (activeProvider ? context.apiKeys?.[activeProvider] : undefined) ||
      braveKey ||
      tavilyKey ||
      serperKey ||
      serpapiKey ||
      exaKey ||
      jinaKey;

    // If web search is not configured, do NOT fabricate results or search unauthenticated
    if (!activeKey && activeProvider !== 'searxng' && !searxngBaseUrl) {
      return {
        success: false,
        error:
          'Web search is not configured. Please add an API key for Brave Search, Tavily, Serper, SerpApi, Exa, or Jina in Settings > AI Providers to enable live web research.',
        activitySummary: 'Web search is unconfigured',
      };
    }

    const createHttpError = (msg: string, status: number): Error & { status: number } =>
      Object.assign(new Error(msg), { status });

    // Order providers so the selected provider is tried first, and other configured providers act as fallbacks on quota/auth failures
    type SearchCandidate = 'brave' | 'tavily' | 'serper' | 'serpapi' | 'exa' | 'jina' | 'searxng';
    const candidateProviders: SearchCandidate[] = [];
    if (
      activeProvider === 'brave' ||
      activeProvider === 'tavily' ||
      activeProvider === 'serper' ||
      activeProvider === 'serpapi' ||
      activeProvider === 'exa' ||
      activeProvider === 'jina' ||
      activeProvider === 'searxng'
    ) {
      candidateProviders.push(activeProvider);
    }
    for (const p of ['brave', 'tavily', 'serper', 'serpapi', 'exa', 'jina'] as const) {
      if (!candidateProviders.includes(p)) candidateProviders.push(p);
    }
    if (searxngBaseUrl && !candidateProviders.includes('searxng')) {
      candidateProviders.push('searxng');
    }

    let lastSearchError: string | null = null;

    try {
      for (const providerName of candidateProviders) {
        if (providerName === 'brave') {
          const rawBrave = (activeProvider === 'brave' ? activeKey : '') || braveKey || '';
          if (parseCommaSeparatedKeys(rawBrave).length === 0) continue;

          const exec = await executeWithKeyRotation({
            providerId: 'brave',
            rawKeys: rawBrave,
            runner: async (key) => {
              const res = await fetch(
                `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=${limit}`,
                {
                  headers: { 'X-Subscription-Token': key },
                  signal: AbortSignal.timeout(9000),
                }
              );
              if (!res.ok) {
                const detail = await res.text().catch(() => '');
                throw createHttpError(
                  res.status === 429
                    ? 'Brave Search rate limit or quota exceeded (HTTP 429).'
                    : res.status === 401 || res.status === 403
                      ? `Brave Search API credentials are invalid (HTTP ${res.status}).`
                      : `Brave Search failed (HTTP ${res.status}): ${detail.slice(0, 160)}`,
                  res.status
                );
              }
              const json = await res.json();
              const raw = json.web?.results || [];
              const mapped = raw.map((r: { title?: string; url: string; description?: string; page_age?: string; age?: string; thumbnail?: { src?: string } }) => ({
                title: r.title || extractDomain(r.url),
                url: r.url,
                snippet: r.description || '',
                domain: extractDomain(r.url),
                publishedDate: r.page_age || r.age || undefined,
                thumbUrl: r.thumbnail?.src,
              }));
              return mapped as Array<NormalizedSearchResultItem & { thumbUrl?: string }>;
            },
          });

          if (!exec.error && exec.result) {
            const results = exec.result;
            const rawImgHits: ExtractedWebImageHit[] = results
              .filter((r) => Boolean(r.thumbUrl && /^https?:\/\//i.test(r.thumbUrl)))
              .map((r) => ({ title: r.title, imageUrl: r.thumbUrl!, sourceUrl: r.url }));
            const imgHits = await verifyAndCacheWebImageHits(rawImgHits, context.abortSignal, 4);
            const cleanResults = results.map(({ thumbUrl: _t, ...rest }) => rest);
            const blocks = buildWebImageStructuredBlocks(imgHits, query, 'Web Search (Brave)', 4);
            return {
              success: true,
              data: {
                query,
                results: cleanResults,
                ...(imgHits.length > 0 ? { images: imgHits } : {}),
                count: cleanResults.length,
                provider: 'brave',
              },
              ...(blocks.length > 0 ? { structuredBlocks: blocks } : {}),
              activitySummary:
                cleanResults.length > 0
                  ? `Searched web for "${query}" via Brave Search (${cleanResults.length} results)`
                  : `No results found for "${query}" on Brave Search`,
            };
          }
          lastSearchError = exec.error || 'Brave Search failed';
          if (isCredentialError(undefined, lastSearchError)) continue; // Try next configured search provider
          continue;
        }

        if (providerName === 'tavily') {
          const rawTavily = (activeProvider === 'tavily' ? activeKey : '') || tavilyKey || '';
          if (parseCommaSeparatedKeys(rawTavily).length === 0) continue;

          const exec = await executeWithKeyRotation({
            providerId: 'tavily',
            rawKeys: rawTavily,
            runner: async (key) => {
              const res = await fetch('https://api.tavily.com/search', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  api_key: key,
                  query,
                  max_results: limit,
                  include_snippets: true,
                  include_images: true,
                }),
                signal: AbortSignal.timeout(9000),
              });
              if (!res.ok) {
                const detail = await res.text().catch(() => '');
                throw createHttpError(
                  res.status === 429
                    ? 'Tavily Search rate limit or quota exceeded (HTTP 429).'
                    : res.status === 401 || res.status === 403
                      ? `Tavily Search API key is invalid (HTTP ${res.status}).`
                      : `Tavily Search failed (HTTP ${res.status}): ${detail.slice(0, 160)}`,
                  res.status
                );
              }
              const json = await res.json();
              const raw = json.results || [];
              const results = raw.map((r: { title?: string; url: string; content?: string; published_date?: string; score?: number }) => ({
                title: r.title || extractDomain(r.url),
                url: r.url,
                snippet: r.content || '',
                domain: extractDomain(r.url),
                publishedDate: r.published_date || undefined,
                score: r.score,
              })) as NormalizedSearchResultItem[];
              const images: ExtractedWebImageHit[] = (json.images || [])
                .map((img: unknown) => {
                  const u = typeof img === 'string' ? img : (img as { url?: string })?.url || '';
                  const desc = typeof img === 'object' && img ? (img as { description?: string }).description || query : query;
                  return { title: desc, imageUrl: u };
                })
                .filter((h: ExtractedWebImageHit) => /^https?:\/\//i.test(h.imageUrl));
              return { results, images };
            },
          });

          if (!exec.error && exec.result) {
            const { results, images: rawImages } = exec.result;
            const images = await verifyAndCacheWebImageHits(rawImages, context.abortSignal, 4);
            const blocks = buildWebImageStructuredBlocks(images, query, 'Web Search (Tavily)', 4);
            return {
              success: true,
              data: {
                query,
                results,
                ...(images.length > 0 ? { images } : {}),
                count: results.length,
                provider: 'tavily',
              },
              ...(blocks.length > 0 ? { structuredBlocks: blocks } : {}),
              activitySummary:
                results.length > 0
                  ? `Searched web for "${query}" via Tavily (${results.length} results)`
                  : `No results found for "${query}" on Tavily`,
            };
          }
          lastSearchError = exec.error || 'Tavily Search failed';
          if (isCredentialError(undefined, lastSearchError)) continue;
          continue;
        }

        if (providerName === 'serper') {
          const rawSerper = (activeProvider === 'serper' ? activeKey : '') || serperKey || '';
          if (parseCommaSeparatedKeys(rawSerper).length === 0) continue;

          const exec = await executeWithKeyRotation({
            providerId: 'serper',
            rawKeys: rawSerper,
            runner: async (key) => {
              const res = await fetch('https://google.serper.dev/search', {
                method: 'POST',
                headers: {
                  'X-API-KEY': key,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({ q: query, num: limit }),
                signal: AbortSignal.timeout(9000),
              });
              if (!res.ok) {
                const detail = await res.text().catch(() => '');
                throw createHttpError(
                  res.status === 429
                    ? 'Serper rate limit or credit quota exceeded (HTTP 429).'
                    : res.status === 401 || res.status === 403
                      ? `Serper API key is invalid (HTTP ${res.status}).`
                      : `Serper Search failed (HTTP ${res.status}): ${detail.slice(0, 160)}`,
                  res.status
                );
              }
              const json = await res.json();
              const raw = json.organic || [];
              return raw.map((r: { title?: string; link: string; snippet?: string; date?: string }) => ({
                title: r.title || extractDomain(r.link),
                url: r.link,
                snippet: r.snippet || '',
                domain: extractDomain(r.link),
                publishedDate: r.date || undefined,
              })) as NormalizedSearchResultItem[];
            },
          });

          if (!exec.error && exec.result) {
            const results = exec.result;
            return {
              success: true,
              data: { query, results, count: results.length, provider: 'serper' },
              activitySummary:
                results.length > 0
                  ? `Searched web for "${query}" via Serper (${results.length} results)`
                  : `No results found for "${query}" on Serper`,
            };
          }
          lastSearchError = exec.error || 'Serper Search failed';
          if (isCredentialError(undefined, lastSearchError)) continue;
          continue;
        }

        if (providerName === 'serpapi') {
          const rawSerpApi = (activeProvider === 'serpapi' ? activeKey : '') || serpapiKey || '';
          if (parseCommaSeparatedKeys(rawSerpApi).length === 0) continue;

          const exec = await executeWithKeyRotation({
            providerId: 'serpapi',
            rawKeys: rawSerpApi,
            runner: async (key) => {
              const res = await fetch(
                `https://serpapi.com/search.json?engine=google&q=${encodeURIComponent(query)}&num=${limit}&api_key=${encodeURIComponent(key)}`,
                { signal: AbortSignal.timeout(9000) }
              );
              const json = await res.json().catch(() => ({}));
              if (!res.ok) {
                throw createHttpError(json?.error || `SerpApi returned HTTP ${res.status}`, res.status);
              }
              const raw = (json.organic_results || []).slice(0, limit);
              return raw.map((r: { title?: string; link: string; snippet?: string; date?: string }) => ({
                title: r.title || extractDomain(r.link),
                url: r.link,
                snippet: r.snippet || '',
                domain: extractDomain(r.link),
                publishedDate: r.date || undefined,
              })) as NormalizedSearchResultItem[];
            },
          });

          if (!exec.error && exec.result) {
            const results = exec.result;
            return {
              success: true,
              data: { query, results, count: results.length, provider: 'serpapi' },
              activitySummary:
                results.length > 0
                  ? `Searched web for "${query}" via SerpApi (${results.length} results)`
                  : `No results found for "${query}" on SerpApi`,
            };
          }
          lastSearchError = exec.error || 'SerpApi Search failed';
          if (isCredentialError(undefined, lastSearchError)) continue;
          continue;
        }

        if (providerName === 'exa') {
          const rawExa = (activeProvider === 'exa' ? activeKey : '') || exaKey || '';
          if (parseCommaSeparatedKeys(rawExa).length === 0) continue;

          const exec = await executeWithKeyRotation({
            providerId: 'exa',
            rawKeys: rawExa,
            runner: async (key) => {
              const res = await fetch('https://api.exa.ai/search', {
                method: 'POST',
                headers: {
                  'x-api-key': key,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  query,
                  numResults: limit,
                  contents: { text: { maxCharacters: 400 } },
                }),
                signal: AbortSignal.timeout(9000),
              });
              const json = await res.json().catch(() => ({}));
              if (!res.ok) {
                throw createHttpError(json?.error || json?.message || `Exa returned HTTP ${res.status}`, res.status);
              }
              const raw = (json.results || []).slice(0, limit);
              return raw.map((r: { title?: string; url: string; text?: string; publishedDate?: string; score?: number }) => ({
                title: r.title || extractDomain(r.url),
                url: r.url,
                snippet: r.text || '',
                domain: extractDomain(r.url),
                publishedDate: r.publishedDate || undefined,
                score: r.score,
              })) as NormalizedSearchResultItem[];
            },
          });

          if (!exec.error && exec.result) {
            const results = exec.result;
            return {
              success: true,
              data: { query, results, count: results.length, provider: 'exa' },
              activitySummary:
                results.length > 0
                  ? `Searched web for "${query}" via Exa (${results.length} results)`
                  : `No results found for "${query}" on Exa`,
            };
          }
          lastSearchError = exec.error || 'Exa Search failed';
          if (isCredentialError(undefined, lastSearchError)) continue;
          continue;
        }

        if (providerName === 'jina') {
          const rawJina = (activeProvider === 'jina' ? activeKey : '') || jinaKey || '';
          if (parseCommaSeparatedKeys(rawJina).length === 0) continue;

          const exec = await executeWithKeyRotation({
            providerId: 'jina',
            rawKeys: rawJina,
            runner: async (key) => {
              const res = await fetch(`https://s.jina.ai/?q=${encodeURIComponent(query)}`, {
                headers: {
                  Authorization: `Bearer ${key}`,
                  Accept: 'application/json',
                },
                signal: AbortSignal.timeout(10000),
              });
              const json = await res.json().catch(() => ({}));
              if (!res.ok) {
                throw createHttpError(json?.message || `Jina Search returned HTTP ${res.status}`, res.status);
              }
              const raw = (json.data || []).slice(0, limit);
              return raw.map((r: { title?: string; url: string; description?: string; content?: string }) => ({
                title: r.title || extractDomain(r.url),
                url: r.url,
                snippet: r.description || (r.content ? r.content.slice(0, 320) : ''),
                domain: extractDomain(r.url),
              })) as NormalizedSearchResultItem[];
            },
          });

          if (!exec.error && exec.result) {
            const results = exec.result;
            return {
              success: true,
              data: { query, results, count: results.length, provider: 'jina' },
              activitySummary:
                results.length > 0
                  ? `Searched web for "${query}" via Jina (${results.length} results)`
                  : `No results found for "${query}" on Jina`,
            };
          }
          lastSearchError = exec.error || 'Jina Search failed';
          if (isCredentialError(undefined, lastSearchError)) continue;
          continue;
        }

        if (providerName === 'searxng') {
          const url = (context.apiKeys?.['searxngBaseUrl'] || 'http://localhost:8080').replace(/\/+$/, '');
          try {
            const res = await fetch(`${url}/search?q=${encodeURIComponent(query)}&format=json`, {
              signal: AbortSignal.timeout(9000),
            });
            if (res.ok) {
              const json = await res.json();
              const raw = (json.results || []).slice(0, limit);
              const results: NormalizedSearchResultItem[] = raw.map((r: { title?: string; url: string; content?: string; publishedDate?: string }) => ({
                title: r.title || extractDomain(r.url),
                url: r.url,
                snippet: r.content || '',
                domain: extractDomain(r.url),
                publishedDate: r.publishedDate || undefined,
              }));

              return {
                success: true,
                data: { query, results, count: results.length, provider: 'searxng' },
                activitySummary: `Searched web for "${query}" via SearXNG (${results.length} results)`,
              };
            }
            lastSearchError = `SearXNG returned HTTP ${res.status}`;
          } catch {
            lastSearchError = `Could not connect to SearXNG at ${url}. Check your instance settings.`;
          }
        }
      }

      return {
        success: false,
        error:
          lastSearchError ||
          `Live search for "${query}" returned no results. Verify your search provider API key in Settings > AI Providers.`,
        activitySummary: lastSearchError ? 'Search failed' : `No search results for "${query}"`,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Search error';
      return {
        success: false,
        error: `Search failed: ${msg}. Normal AI reasoning will continue without live web data.`,
        activitySummary: `Search failed for "${query}"`,
      };
    }
  },
};

export const openWebPageTool: ToolDefinition = {
  name: 'open_web_page',
  label: 'Open Web Page',
  description: 'Securely open a web page URL, validate it against SSRF vulnerabilities, and extract readable text content.',
  activityLabel: 'Opening a web page',
  parameters: {
    type: 'object',
    properties: {
      url: {
        type: 'string',
        description: 'The HTTP or HTTPS URL to fetch and read.',
      },
      maxCharacters: {
        type: 'number',
        description: 'Maximum characters of text to return (defaults to 3500).',
      },
    },
    required: ['url'],
  },
  execute: async (args, context) => {
    const rawUrl = String(args.url || '').trim();
    if (!rawUrl) return { success: false, error: 'URL is required' };

    const maxChars = typeof args.maxCharacters === 'number' ? Math.min(args.maxCharacters, 6000) : 3500;

    try {
      const fetchResult = await safeFetch(rawUrl, { maxSizeBytes: 1024 * 1024, timeoutMs: 7000 });
      if (!fetchResult.ok) {
        return {
          success: false,
          error: `Failed to fetch page. HTTP status: ${fetchResult.status}`,
        };
      }

      const rawPageImages = extractHtmlImages(fetchResult.text, rawUrl, 10);
      const pageImages = await verifyAndCacheWebImageHits(rawPageImages, context?.abortSignal, 6);
      const imageBlocks = buildWebImageStructuredBlocks(pageImages, rawUrl, 'Web Page Image', 6);

      let cleanText = fetchResult.text;
      // Strip script, style, and svg tags
      cleanText = cleanText.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ');
      cleanText = cleanText.replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ');
      cleanText = cleanText.replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, ' ');
      // Strip all HTML tags
      cleanText = cleanText.replace(/<[^>]+>/g, ' ');
      // Condense whitespace
      cleanText = cleanText.replace(/\s+/g, ' ').trim();

      const truncated = cleanText.slice(0, maxChars);

      return {
        success: true,
        data: {
          url: rawUrl,
          title: rawUrl.split('/').pop() || rawUrl,
          content: truncated,
          length: cleanText.length,
          ...(pageImages.length > 0 ? { images: pageImages } : {}),
        },
        ...(imageBlocks.length > 0 ? { structuredBlocks: imageBlocks } : {}),
        activitySummary: `Read content from ${rawUrl.slice(0, 40)}...`,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to fetch page';
      return { success: false, error: msg };
    }
  },
};

export const searchWebImagesTool: ToolDefinition = {
  name: 'search_web_images',
  label: 'Search Web Images',
  description:
    'Search the live web for direct, high-resolution photograph, diagram, or illustration URLs (suitable for slide elements, slide backgrounds, or documents). Always prefer verified imageUrl results from this tool rather than guessing URLs.',
  activityLabel: 'Searching for web images',
  parameters: {
    type: 'object',
    properties: {
      query: { type: 'string', description: 'Image search query (e.g. "modern minimal tech background abstract 16:9").' },
      numResults: { type: 'number', description: 'Number of image results (default 6, max 10).' },
    },
    required: ['query'],
  },
  execute: async (args, context) => {
    const query = String(args.query || '').trim();
    if (!query) return { success: false, error: 'Query is required' };
    const limit = typeof args.numResults === 'number' ? Math.min(10, Math.max(1, args.numResults)) : 6;

    const searchProvider = context.searchProvider;
    const tavilyKey = context.apiKeys?.['tavily'];
    const braveKey = context.apiKeys?.['brave'];
    const serperKey = context.apiKeys?.['serper'];
    const serpapiKey = context.apiKeys?.['serpapi'];
    const searxngBaseUrl = context.apiKeys?.['searxngBaseUrl'];
    const activeProvider =
      searchProvider ||
      (braveKey
        ? 'brave'
        : tavilyKey
          ? 'tavily'
          : serperKey
            ? 'serper'
            : serpapiKey
              ? 'serpapi'
              : searxngBaseUrl
                ? 'searxng'
                : undefined);

    if (!braveKey && !tavilyKey && !serperKey && !serpapiKey && !searxngBaseUrl && activeProvider !== 'searxng') {
      return {
        success: false,
        error: 'Web image search requires a configured Brave, Tavily, Serper, SerpApi, or SearXNG search provider in Settings > AI Providers.',
      };
    }

    const candidates: Array<'brave' | 'serper' | 'serpapi' | 'tavily' | 'searxng'> = [];
    if (
      activeProvider === 'brave' ||
      activeProvider === 'serper' ||
      activeProvider === 'serpapi' ||
      activeProvider === 'tavily' ||
      activeProvider === 'searxng'
    ) {
      candidates.push(activeProvider);
    }
    for (const p of ['brave', 'serper', 'serpapi', 'tavily'] as const) {
      if (!candidates.includes(p)) candidates.push(p);
    }
    if (searxngBaseUrl && !candidates.includes('searxng')) {
      candidates.push('searxng');
    }

    interface ImageSearchHit {
      title?: string;
      imageUrl: string;
      sourceUrl?: string;
      sourceImageUrl?: string;
      width?: number;
      height?: number;
    }

    const candidateLimit = Math.min(14, Math.max(limit * 2 + 2, 10));
    let lastErr = '';

    const runImageSearchPass = async (
      searchQuery: string
    ): Promise<{
      hits: ImageSearchHit[];
      provider: 'brave' | 'serper' | 'serpapi' | 'tavily' | 'searxng';
      providerLabel: string;
    } | null> => {
      for (const p of candidates) {
        if (context.abortSignal?.aborted) break;

        if (p === 'brave' && braveKey) {
          const exec = await executeWithKeyRotation({
            providerId: 'brave',
            rawKeys: braveKey,
            runner: async (key) => {
              const res = await fetch(
                `https://api.search.brave.com/res/v1/images/search?q=${encodeURIComponent(searchQuery)}&count=${candidateLimit}&safesearch=moderate`,
                { headers: { 'X-Subscription-Token': key }, signal: AbortSignal.timeout(9000) }
              );
              if (!res.ok) throw Object.assign(new Error(`Brave Image Search HTTP ${res.status}`), { status: res.status });
              const json = await res.json();
              return (json.results || []).map((r: any) => ({
                title: r.title || searchQuery,
                imageUrl: r.properties?.url || r.thumbnail?.src || '',
                sourceUrl: r.url,
                width: r.properties?.width,
                height: r.properties?.height,
              })).filter((h: ImageSearchHit) => /^https?:\/\//i.test(h.imageUrl));
            },
          });
          if (!exec.error && exec.result && exec.result.length > 0) {
            const verified = await verifyAndCacheWebImageHits(exec.result, context.abortSignal, limit);
            if (verified.length > 0) {
              return { hits: verified, provider: 'brave', providerLabel: 'Brave' };
            }
            lastErr = `All candidate images from Brave were blocked or unreachable for "${searchQuery}".`;
          } else if (exec.error) {
            lastErr = exec.error;
          }
        }

        if (p === 'serper' && serperKey) {
          const exec = await executeWithKeyRotation({
            providerId: 'serper',
            rawKeys: serperKey,
            runner: async (key) => {
              const res = await fetch('https://google.serper.dev/images', {
                method: 'POST',
                headers: { 'X-API-KEY': key, 'Content-Type': 'application/json' },
                body: JSON.stringify({ q: searchQuery, num: candidateLimit }),
                signal: AbortSignal.timeout(9000),
              });
              if (!res.ok) throw Object.assign(new Error(`Serper Images HTTP ${res.status}`), { status: res.status });
              const json = await res.json();
              return (json.images || []).map((r: any) => ({
                title: r.title || searchQuery,
                imageUrl: r.imageUrl || r.thumbnailUrl || '',
                sourceUrl: r.link,
                width: r.imageWidth,
                height: r.imageHeight,
              })).filter((h: ImageSearchHit) => /^https?:\/\//i.test(h.imageUrl));
            },
          });
          if (!exec.error && exec.result && exec.result.length > 0) {
            const verified = await verifyAndCacheWebImageHits(exec.result, context.abortSignal, limit);
            if (verified.length > 0) {
              return { hits: verified, provider: 'serper', providerLabel: 'Serper' };
            }
            lastErr = `All candidate images from Serper were blocked or unreachable for "${searchQuery}".`;
          } else if (exec.error) {
            lastErr = exec.error;
          }
        }

        if (p === 'serpapi' && serpapiKey) {
          const exec = await executeWithKeyRotation({
            providerId: 'serpapi',
            rawKeys: serpapiKey,
            runner: async (key) => {
              const res = await fetch(
                `https://serpapi.com/search.json?engine=google_images&q=${encodeURIComponent(searchQuery)}&api_key=${encodeURIComponent(key)}`,
                { signal: AbortSignal.timeout(9000) }
              );
              const json = await res.json().catch(() => ({}));
              if (!res.ok) {
                throw Object.assign(new Error(json?.error || `SerpApi Images HTTP ${res.status}`), { status: res.status });
              }
              return (json.images_results || [])
                .slice(0, candidateLimit)
                .map((r: any) => ({
                  title: r.title || searchQuery,
                  imageUrl: r.original || r.thumbnail || '',
                  sourceUrl: r.link,
                  width: r.original_width,
                  height: r.original_height,
                }))
                .filter((h: ImageSearchHit) => /^https?:\/\//i.test(h.imageUrl));
            },
          });
          if (!exec.error && exec.result && exec.result.length > 0) {
            const verified = await verifyAndCacheWebImageHits(exec.result, context.abortSignal, limit);
            if (verified.length > 0) {
              return { hits: verified, provider: 'serpapi', providerLabel: 'SerpApi' };
            }
            lastErr = `All candidate images from SerpApi were blocked or unreachable for "${searchQuery}".`;
          } else if (exec.error) {
            lastErr = exec.error;
          }
        }

        if (p === 'tavily' && tavilyKey) {
          const exec = await executeWithKeyRotation({
            providerId: 'tavily',
            rawKeys: tavilyKey,
            runner: async (key) => {
              const res = await fetch('https://api.tavily.com/search', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ api_key: key, query: searchQuery, max_results: candidateLimit, include_images: true }),
                signal: AbortSignal.timeout(9000),
              });
              if (!res.ok) throw Object.assign(new Error(`Tavily Image Search HTTP ${res.status}`), { status: res.status });
              const json = await res.json();
              return (json.images || []).map((img: any) => {
                const url = typeof img === 'string' ? img : img?.url || '';
                return { title: typeof img === 'object' ? img?.description || searchQuery : searchQuery, imageUrl: url };
              }).filter((h: ImageSearchHit) => /^https?:\/\//i.test(h.imageUrl));
            },
          });
          if (!exec.error && exec.result && exec.result.length > 0) {
            const verified = await verifyAndCacheWebImageHits(exec.result, context.abortSignal, limit);
            if (verified.length > 0) {
              return { hits: verified, provider: 'tavily', providerLabel: 'Tavily' };
            }
            lastErr = `All candidate images from Tavily were blocked or unreachable for "${searchQuery}".`;
          } else if (exec.error) {
            lastErr = exec.error;
          }
        }

        if (p === 'searxng') {
          const base = (context.apiKeys?.['searxngBaseUrl'] || 'http://localhost:8080').replace(/\/+$/, '');
          try {
            const res = await fetch(`${base}/search?q=${encodeURIComponent(searchQuery)}&categories=images&format=json`, {
              signal: AbortSignal.timeout(9000),
            });
            if (res.ok) {
              const json = await res.json();
              const rawHits: ImageSearchHit[] = (json.results || [])
                .slice(0, candidateLimit)
                .map((r: any) => ({
                  title: r.title || searchQuery,
                  imageUrl: r.img_src || r.thumbnail_src || r.url || '',
                  sourceUrl: r.url,
                }))
                .filter((h: ImageSearchHit) => /^https?:\/\//i.test(h.imageUrl));
              if (rawHits.length > 0) {
                const verified = await verifyAndCacheWebImageHits(rawHits, context.abortSignal, limit);
                if (verified.length > 0) {
                  return { hits: verified, provider: 'searxng', providerLabel: 'SearXNG' };
                }
                lastErr = `All candidate images from SearXNG were blocked or unreachable for "${searchQuery}".`;
              }
            }
          } catch {
            lastErr = `SearXNG image search failed at ${base}`;
          }
        }
      }

      return null;
    };

    let matched = await runImageSearchPass(query);
    if (!matched && !context.abortSignal?.aborted) {
      const simplifiedWords = query
        .replace(/["'():]+/g, ' ')
        .trim()
        .split(/\s+/)
        .filter((w) => w.length > 1 && !w.includes(':'));
      const simplifiedQuery = simplifiedWords.slice(0, 3).join(' ');
      if (simplifiedQuery && simplifiedQuery.toLowerCase() !== query.trim().toLowerCase()) {
        matched = await runImageSearchPass(simplifiedQuery);
      }
    }

    if (matched) {
      return {
        success: true,
        data: { query, images: matched.hits, provider: matched.provider },
        structuredBlocks: buildWebImageStructuredBlocks(matched.hits, query, `Web Search (${matched.providerLabel})`, 8),
        activitySummary: `Found ${matched.hits.length} verified web images for "${query}"`,
      };
    }

    return {
      success: false,
      error: lastErr || `No usable images found for "${query}".`,
    };
  },
};

export const webTools = [webSearchTool, searchWebImagesTool, openWebPageTool];

