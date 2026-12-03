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
    if (!activeKey && activeProvider !== 'searxng') {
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
              return raw.map((r: { title?: string; url: string; description?: string; page_age?: string; age?: string }) => ({
                title: r.title || extractDomain(r.url),
                url: r.url,
                snippet: r.description || '',
                domain: extractDomain(r.url),
                publishedDate: r.page_age || r.age || undefined,
              })) as NormalizedSearchResultItem[];
            },
          });

          if (!exec.error && exec.result) {
            const results = exec.result;
            return {
              success: true,
              data: { query, results, count: results.length, provider: 'brave' },
              activitySummary:
                results.length > 0
                  ? `Searched web for "${query}" via Brave Search (${results.length} results)`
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
              return raw.map((r: { title?: string; url: string; content?: string; published_date?: string; score?: number }) => ({
                title: r.title || extractDomain(r.url),
                url: r.url,
                snippet: r.content || '',
                domain: extractDomain(r.url),
                publishedDate: r.published_date || undefined,
                score: r.score,
              })) as NormalizedSearchResultItem[];
            },
          });

          if (!exec.error && exec.result) {
            const results = exec.result;
            return {
              success: true,
              data: { query, results, count: results.length, provider: 'tavily' },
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
  execute: async (args) => {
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
        },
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
    const activeProvider =
      searchProvider ||
      (braveKey ? 'brave' : tavilyKey ? 'tavily' : serperKey ? 'serper' : undefined);

    if (!braveKey && !tavilyKey && !serperKey && activeProvider !== 'searxng') {
      return {
        success: false,
        error: 'Web image search requires a configured Brave, Tavily, Serper, or SearXNG search provider in Settings > AI Providers.',
      };
    }

    const candidates: Array<'brave' | 'serper' | 'tavily' | 'searxng'> = [];
    if (activeProvider === 'brave' || activeProvider === 'serper' || activeProvider === 'tavily' || activeProvider === 'searxng') {
      candidates.push(activeProvider);
    }
    for (const p of ['brave', 'serper', 'tavily'] as const) {
      if (!candidates.includes(p)) candidates.push(p);
    }

    interface ImageSearchHit {
      title: string;
      imageUrl: string;
      sourceUrl?: string;
      width?: number;
      height?: number;
    }

    const buildImageSearchBlocks = (hits: ImageSearchHit[], providerLabel: string) =>
      hits.slice(0, 4).map((hit, idx) => ({
        type: 'image' as const,
        image: {
          id: `webimg-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          url: hit.imageUrl,
          prompt: hit.title || query,
          aspectRatio:
            hit.width && hit.height
              ? hit.width > hit.height * 1.15
                ? '16:9'
                : hit.height > hit.width * 1.15
                ? '9:16'
                : '1:1'
              : '16:9',
          provider: `Web Search (${providerLabel})`,
          createdAt: new Date().toISOString(),
        },
      }));

    let lastErr = '';
    for (const p of candidates) {
      if (p === 'brave' && braveKey) {
        const exec = await executeWithKeyRotation({
          providerId: 'brave',
          rawKeys: braveKey,
          runner: async (key) => {
            const res = await fetch(
              `https://api.search.brave.com/res/v1/images/search?q=${encodeURIComponent(query)}&count=${limit}&safesearch=moderate`,
              { headers: { 'X-Subscription-Token': key }, signal: AbortSignal.timeout(9000) }
            );
            if (!res.ok) throw Object.assign(new Error(`Brave Image Search HTTP ${res.status}`), { status: res.status });
            const json = await res.json();
            return (json.results || []).map((r: any) => ({
              title: r.title || query,
              imageUrl: r.properties?.url || r.thumbnail?.src || '',
              sourceUrl: r.url,
              width: r.properties?.width,
              height: r.properties?.height,
            })).filter((h: ImageSearchHit) => /^https?:\/\//i.test(h.imageUrl));
          },
        });
        if (!exec.error && exec.result && exec.result.length > 0) {
          const hits = exec.result.slice(0, limit);
          return {
            success: true,
            data: { query, images: hits, provider: 'brave' },
            structuredBlocks: buildImageSearchBlocks(hits, 'Brave'),
            activitySummary: `Found ${hits.length} web images for "${query}"`,
          };
        }
        if (exec.error) lastErr = exec.error;
      }

      if (p === 'serper' && serperKey) {
        const exec = await executeWithKeyRotation({
          providerId: 'serper',
          rawKeys: serperKey,
          runner: async (key) => {
            const res = await fetch('https://google.serper.dev/images', {
              method: 'POST',
              headers: { 'X-API-KEY': key, 'Content-Type': 'application/json' },
              body: JSON.stringify({ q: query, num: limit }),
              signal: AbortSignal.timeout(9000),
            });
            if (!res.ok) throw Object.assign(new Error(`Serper Images HTTP ${res.status}`), { status: res.status });
            const json = await res.json();
            return (json.images || []).map((r: any) => ({
              title: r.title || query,
              imageUrl: r.imageUrl || r.thumbnailUrl || '',
              sourceUrl: r.link,
              width: r.imageWidth,
              height: r.imageHeight,
            })).filter((h: ImageSearchHit) => /^https?:\/\//i.test(h.imageUrl));
          },
        });
        if (!exec.error && exec.result && exec.result.length > 0) {
          const hits = exec.result.slice(0, limit);
          return {
            success: true,
            data: { query, images: hits, provider: 'serper' },
            structuredBlocks: buildImageSearchBlocks(hits, 'Serper'),
            activitySummary: `Found ${hits.length} web images for "${query}"`,
          };
        }
        if (exec.error) lastErr = exec.error;
      }

      if (p === 'tavily' && tavilyKey) {
        const exec = await executeWithKeyRotation({
          providerId: 'tavily',
          rawKeys: tavilyKey,
          runner: async (key) => {
            const res = await fetch('https://api.tavily.com/search', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ api_key: key, query, max_results: limit, include_images: true }),
              signal: AbortSignal.timeout(9000),
            });
            if (!res.ok) throw Object.assign(new Error(`Tavily Image Search HTTP ${res.status}`), { status: res.status });
            const json = await res.json();
            return (json.images || []).map((img: any) => {
              const url = typeof img === 'string' ? img : img?.url || '';
              return { title: typeof img === 'object' ? img?.description || query : query, imageUrl: url };
            }).filter((h: ImageSearchHit) => /^https?:\/\//i.test(h.imageUrl));
          },
        });
        if (!exec.error && exec.result && exec.result.length > 0) {
          const hits = exec.result.slice(0, limit);
          return {
            success: true,
            data: { query, images: hits, provider: 'tavily' },
            structuredBlocks: buildImageSearchBlocks(hits, 'Tavily'),
            activitySummary: `Found ${hits.length} web images for "${query}"`,
          };
        }
        if (exec.error) lastErr = exec.error;
      }

      if (p === 'searxng') {
        const base = (context.apiKeys?.['searxngBaseUrl'] || 'http://localhost:8080').replace(/\/+$/, '');
        try {
          const res = await fetch(`${base}/search?q=${encodeURIComponent(query)}&categories=images&format=json`, {
            signal: AbortSignal.timeout(9000),
          });
          if (res.ok) {
            const json = await res.json();
            const hits: ImageSearchHit[] = (json.results || [])
              .map((r: any) => ({
                title: r.title || query,
                imageUrl: r.img_src || r.thumbnail_src || r.url || '',
                sourceUrl: r.url,
              }))
              .filter((h: ImageSearchHit) => /^https?:\/\//i.test(h.imageUrl));
            if (hits.length > 0) {
              const limitedHits = hits.slice(0, limit);
              return {
                success: true,
                data: { query, images: limitedHits, provider: 'searxng' },
                structuredBlocks: buildImageSearchBlocks(limitedHits, 'SearXNG'),
                activitySummary: `Found ${limitedHits.length} web images for "${query}"`,
              };
            }
          }
        } catch {
          lastErr = `SearXNG image search failed at ${base}`;
        }
      }
    }

    return {
      success: false,
      error: lastErr || `No usable images found for "${query}".`,
    };
  },
};

export const webTools = [webSearchTool, searchWebImagesTool, openWebPageTool];

