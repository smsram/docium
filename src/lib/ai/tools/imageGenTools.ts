/**
 * Image Generation Tools
 * Generates images via configured image generation providers (Cloudflare Flux, Google Imagen,
 * Stability, fal.ai, Replicate, Together AI, and OpenAI DALL-E) and produces persistent image
 * blocks + lightweight `generated:<id>` asset references for document insertion.
 */

import { ToolDefinition } from './types';
import { GeneratedImageMetadata } from '@/lib/types';
import {
  executeWithCloudflarePairRotation,
  executeWithKeyRotation,
} from '../credentials';
import { validateUrl } from '../security/ssrfGuard';
import { readBinaryAsset, saveBinaryAsset } from '@/lib/core/workspaceCore';

function extractCloudflareErrorMessage(json: any, status: number): string {
  const firstErr = json?.errors?.[0];
  if (firstErr) {
    const codePrefix = firstErr.code !== undefined ? `[${firstErr.code}] ` : '';
    return `${codePrefix}${firstErr.message || 'Cloudflare API error'}`;
  }
  return json?.error?.message || json?.messages?.[0]?.message || `Cloudflare HTTP ${status}`;
}

const MAX_CACHED_IMAGE_ASSETS = 80;

function getGeneratedImageMap(): Map<string, string> {
  const g = globalThis as unknown as { __dociumGeneratedImageAssets?: Map<string, string> };
  if (!g.__dociumGeneratedImageAssets) {
    g.__dociumGeneratedImageAssets = new Map<string, string>();
  }
  return g.__dociumGeneratedImageAssets;
}

export function registerGeneratedImageAsset(id: string, url: string): string {
  const map = getGeneratedImageMap();
  if (map.size >= MAX_CACHED_IMAGE_ASSETS) {
    const oldestKey = map.keys().next().value;
    if (oldestKey) map.delete(oldestKey);
  }
  map.set(id, url);
  return `generated:${id}`;
}

export function resolveGeneratedImageAsset(urlOrRef: string): string {
  const map = getGeneratedImageMap();
  const trimmed = (urlOrRef || '').trim();
  if (!trimmed) return '';
  if (/^generated:\s*/i.test(trimmed)) {
    const key = trimmed.replace(/^generated:\s*/i, '').trim();
    return map.get(key) || trimmed;
  }
  return map.get(trimmed) || trimmed;
}

/**
 * Replaces any `generated:<id>` asset references inside Markdown/HTML strings
 * with their resolved URLs or local `/api/assets/<id>` paths.
 */
export function resolveGeneratedAssetRefsInText(content: string): string {
  if (!content || !content.includes('generated:')) return content;
  return content.replace(/generated:\s*[a-zA-Z0-9_-]+/g, (ref) => resolveGeneratedImageAsset(ref));
}

export function sniffImageMimeFromBuffer(buf: Buffer, headerMime?: string): string | null {
  if (!buf || buf.length < 4) return null;
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 6 && buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) return 'image/gif';
  if (buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  if (buf.length >= 12 && buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buf.subarray(8, 12).toString('ascii');
    if (brand === 'avif' || brand === 'avis') return 'image/avif';
    if (brand === 'heic' || brand === 'heix' || brand === 'mif1') return 'image/heic';
  }
  if (buf[0] === 0x42 && buf[1] === 0x4d) return 'image/bmp';
  if (buf[0] === 0x00 && buf[1] === 0x00 && buf[2] === 0x01 && buf[3] === 0x00) return 'image/x-icon';
  const headText = buf.subarray(0, 512).toString('utf8').replace(/^\uFEFF/, '').trimStart();
  if (headText.startsWith('<svg') || (headText.startsWith('<?xml') && headText.includes('<svg')) || (headText.startsWith('<!--') && headText.includes('<svg'))) {
    return 'image/svg+xml';
  }
  if (headerMime && headerMime.startsWith('image/') && !headerMime.includes('html')) {
    return headerMime.split(';')[0].trim();
  }
  return null;
}

/**
 * Resolves a local `/api/assets/<assetId>` path or downloads an external HTTP(S) image URL on the server,
 * retrying across Referer policies, verifying genuine image magic bytes, and returning a clean data URI + Buffer.
 */
export async function fetchAndVerifyRemoteImageAsDataUrl(
  rawUrl: string,
  signal?: AbortSignal
): Promise<{ ok: true; dataUrl: string; mimeType: string; bytes?: Buffer } | { ok: false; error: string }> {
  const url = (rawUrl || '').trim();
  if (url.startsWith('data:image/')) {
    const match = url.match(/^data:(image\/[a-zA-Z0-9.+_-]+);base64,([\s\S]+)$/);
    return {
      ok: true,
      dataUrl: url,
      mimeType: match?.[1] || 'image/png',
      ...(match?.[2] ? { bytes: Buffer.from(match[2].replace(/\s+/g, ''), 'base64') } : {}),
    };
  }

  // Handle canonical Docium binary assets stored locally
  const localAssetMatch = url.match(/^\/api\/assets\/([a-zA-Z0-9_-]+)$/);
  if (localAssetMatch) {
    const asset = readBinaryAsset(localAssetMatch[1]);
    if (asset && asset.bytes.length > 0 && asset.mime.startsWith('image/')) {
      return {
        ok: true,
        dataUrl: `data:${asset.mime};base64,${asset.bytes.toString('base64')}`,
        mimeType: asset.mime,
        bytes: asset.bytes,
      };
    }
    return { ok: false, error: `Stored workspace image asset "${localAssetMatch[1]}" was not found.` };
  }

  // Unwrap local proxy URL if passed accidentally
  if (url.startsWith('/api/assets/proxy?url=')) {
    try {
      const inner = decodeURIComponent(url.slice('/api/assets/proxy?url='.length));
      if (/^https?:\/\//i.test(inner)) {
        return fetchAndVerifyRemoteImageAsDataUrl(inner, signal);
      }
    } catch {
      return { ok: false, error: 'Malformed proxy image URL.' };
    }
  }

  const validation = validateUrl(url);
  if (!validation.valid || !validation.sanitizedUrl) {
    return { ok: false, error: validation.reason || `Unsupported image URL: "${url.slice(0, 60)}".` };
  }

  const targetUrl = validation.sanitizedUrl;
  const targetOrigin = new URL(targetUrl).origin;
  const makeSignal = () =>
    signal ? AbortSignal.any([signal, AbortSignal.timeout(8000)]) : AbortSignal.timeout(8000);

  const browserHeaders: Record<string, string> = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Accept: 'image/avif,image/webp,image/apng,image/png,image/jpeg,image/svg+xml,image/*,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
  };

  try {
    let res = await fetch(targetUrl, {
      redirect: 'follow',
      headers: { ...browserHeaders, Referer: `${targetOrigin}/` },
      signal: makeSignal(),
    });

    if (res.status === 401 || res.status === 403 || res.status === 406) {
      res = await fetch(targetUrl, {
        redirect: 'follow',
        headers: browserHeaders,
        signal: makeSignal(),
      });
    }

    if (res.status === 401 || res.status === 403) {
      res = await fetch(targetUrl, {
        redirect: 'follow',
        headers: { 'User-Agent': 'Docium/1.0', Accept: '*/*' },
        signal: makeSignal(),
      });
    }

    if (!res.ok) {
      return { ok: false, error: `External image URL returned HTTP ${res.status}.` };
    }

    if (res.url) {
      const redirCheck = validateUrl(res.url);
      if (!redirCheck.valid) {
        return { ok: false, error: 'External image redirected to a blocked destination.' };
      }
    }

    const headerCt = (res.headers.get('content-type') || '').toLowerCase();
    if (headerCt.includes('text/html') || headerCt.includes('application/json')) {
      return {
        ok: false,
        error: `URL returned ${headerCt} instead of an image binary. Use another verified image URL or generate_image.`,
      };
    }

    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0) {
      return { ok: false, error: 'External image URL returned an empty body.' };
    }
    if (buf.length > 8 * 1024 * 1024) {
      return { ok: false, error: 'External image exceeds 8MB limit.' };
    }

    const sniffed = sniffImageMimeFromBuffer(buf, headerCt);
    if (!sniffed) {
      return {
        ok: false,
        error: 'Downloaded content is not a valid image file (failed binary header verification).',
      };
    }

    const dataUrl = `data:${sniffed};base64,${buf.toString('base64')}`;
    return { ok: true, dataUrl, mimeType: sniffed, bytes: buf };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Failed to download external image.' };
  }
}

function getDimensionsForAspectRatio(aspectRatio: string): { width: number; height: number; openaiSize: string } {
  switch (aspectRatio) {
    case '1:1':
      return { width: 1024, height: 1024, openaiSize: '1024x1024' };
    case '4:3':
      return { width: 1024, height: 768, openaiSize: '1024x1024' };
    case '9:16':
      return { width: 768, height: 1344, openaiSize: '1024x1792' };
    case '16:9':
    default:
      return { width: 1344, height: 768, openaiSize: '1792x1024' };
  }
}

async function toDataUrlIfRemote(url: string, signal?: AbortSignal): Promise<string> {
  if (!url || url.startsWith('data:')) return url;
  try {
    const res = await fetch(url, { signal });
    if (!res.ok) return url;
    const ct = res.headers.get('content-type') || 'image/png';
    if (!ct.startsWith('image/')) return url;
    const buf = Buffer.from(await res.arrayBuffer());
    return `data:${ct.split(';')[0]};base64,${buf.toString('base64')}`;
  } catch {
    return url;
  }
}

const PROVIDER_LABELS: Record<string, string> = {
  'cloudflare-flux': 'Cloudflare Workers AI (FLUX)',
  'google-imagen': 'Google Imagen',
  stability: 'Stability AI',
  fal: 'fal.ai',
  replicate: 'Replicate',
  together: 'Together AI',
  openai: 'OpenAI DALL-E',
};

export const generateImageTool: ToolDefinition = {
  name: 'generate_image',
  label: 'Generate Image',
  description:
    'Generate a visual illustration, diagram, or artwork from a prompt using the configured image provider. Returns an `assetRef` (e.g. `generated:...`) that can be passed directly to `insert_image` to place the image into a document.',
  activityLabel: 'Generating an image',
  parameters: {
    type: 'object',
    properties: {
      prompt: {
        type: 'string',
        description: 'Detailed visual description of the image to generate.',
      },
      aspectRatio: {
        type: 'string',
        enum: ['1:1', '16:9', '4:3', '9:16'],
        description: 'Aspect ratio of the generated image (defaults to 16:9).',
      },
    },
    required: ['prompt'],
  },
  execute: async (args, context) => {
    const prompt = String(args.prompt || '').trim();
    if (!prompt) return { success: false, error: 'Prompt is required.' };

    const aspectRatio = (args.aspectRatio as string) || '16:9';
    const primaryProvider = context.imageGenProvider || '';
    const primaryApiKey = (primaryProvider ? context.apiKeys?.[primaryProvider] : '') || '';
    const dims = getDimensionsForAspectRatio(aspectRatio);

    interface ImageProviderCandidate {
      provider: string;
      apiKey: string;
      accountId?: string;
      model?: string;
    }

    const candidates: ImageProviderCandidate[] = [];
    if (primaryProvider && primaryApiKey.trim()) {
      candidates.push({
        provider: primaryProvider,
        apiKey: primaryApiKey,
        accountId: (context.imageGenAccountId || context.apiKeys?.['cloudflare-account'] || '').trim(),
        model: context.imageGenModel,
      });
    }
    if (Array.isArray(context.imageGenFallbacks)) {
      for (const fb of context.imageGenFallbacks) {
        if (!fb?.provider || !fb?.apiKey?.trim()) continue;
        if (candidates.some((c) => c.provider === fb.provider && c.apiKey === fb.apiKey && c.accountId === fb.accountId)) {
          continue;
        }
        candidates.push({
          provider: fb.provider,
          apiKey: fb.apiKey,
          accountId: fb.accountId,
          model: fb.model,
        });
      }
    }

    if (candidates.length === 0) {
      return {
        success: false,
        error: 'Image generation requires a configured provider and API key in Settings → AI Providers.',
      };
    }

    const createHttpError = (msg: string, status: number): Error & { status: number } =>
      Object.assign(new Error(msg), { status });

    const tryGenerateWithCandidate = async (
      cand: ImageProviderCandidate
    ): Promise<{ ok: true; url: string; revisedPrompt?: string } | { ok: false; error: string }> => {
      const { provider, apiKey } = cand;
      let revPrompt: string | undefined;

      if (provider === 'cloudflare-flux') {
        const accountIds = (cand.accountId || context.apiKeys?.['cloudflare-account'] || '').trim();
        if (!accountIds) {
          return {
            ok: false,
            error: 'Cloudflare Workers AI (FLUX) requires both an Account ID and an API Token in Settings → AI Providers.',
          };
        }
        const model = (cand.model || '@cf/black-forest-labs/flux-1-schnell').trim();
        const cfResult = await executeWithCloudflarePairRotation({
          rawAccountIds: accountIds,
          rawApiTokens: apiKey,
          runner: async (pair) => {
            const endpoint = `https://api.cloudflare.com/client/v4/accounts/${pair.accountId}/ai/run/${model}`;
            const res = await fetch(endpoint, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${pair.apiToken}`,
              },
              body: JSON.stringify({ prompt, steps: 4 }),
              signal: context.abortSignal,
            });
            const ct = res.headers.get('content-type') || '';
            if (!res.ok) {
              const errJson = ct.includes('application/json') ? await res.json().catch(() => null) : null;
              const rawFallback = !errJson ? await res.text().catch(() => '') : '';
              const msg = errJson
                ? extractCloudflareErrorMessage(errJson, res.status)
                : rawFallback || `HTTP ${res.status}`;
              throw createHttpError(msg, res.status);
            }
            if (ct.includes('application/json')) {
              const json = await res.json();
              const b64 = json?.result?.image;
              if (!b64) {
                throw createHttpError(
                  extractCloudflareErrorMessage(json, res.status) || 'Cloudflare FLUX returned no image.',
                  res.status
                );
              }
              const trimmedB64 = String(b64).trim();
              const mimeFromMagic = trimmedB64.startsWith('/9j/')
                ? 'image/jpeg'
                : trimmedB64.startsWith('UklGR')
                  ? 'image/webp'
                  : trimmedB64.startsWith('R0lGOD')
                    ? 'image/gif'
                    : 'image/png';
              return `data:${mimeFromMagic};base64,${trimmedB64}`;
            }
            const buf = Buffer.from(await res.arrayBuffer());
            const mime = ct.startsWith('image/') ? ct.split(';')[0] : 'image/png';
            return `data:${mime};base64,${buf.toString('base64')}`;
          },
        });
        if (cfResult.error || !cfResult.result) {
          return { ok: false, error: cfResult.error || 'Cloudflare FLUX image generation failed.' };
        }
        return { ok: true, url: cfResult.result };
      }

      if (provider === 'google-imagen') {
        const model = (cand.model || 'imagen-3.0-generate-002').trim();
        const exec = await executeWithKeyRotation({
          providerId: 'google-imagen',
          rawKeys: apiKey,
          runner: async (key) => {
            const res = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/${model}:predict?key=${encodeURIComponent(key)}`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  instances: [{ prompt }],
                  parameters: { sampleCount: 1, aspectRatio },
                }),
                signal: context.abortSignal,
              }
            );
            const json = await res.json().catch(() => ({}));
            if (!res.ok) {
              throw createHttpError(json?.error?.message || `Google Imagen HTTP ${res.status}`, res.status);
            }
            const pred = json?.predictions?.[0];
            if (!pred?.bytesBase64Encoded) {
              throw new Error('Google Imagen returned no image bytes.');
            }
            const mime = pred.mimeType || 'image/png';
            return `data:${mime};base64,${pred.bytesBase64Encoded}`;
          },
        });
        if (exec.error || !exec.result) {
          return { ok: false, error: exec.error || 'Google Imagen generation failed.' };
        }
        return { ok: true, url: exec.result };
      }

      if (provider === 'stability') {
        const model = (cand.model || 'sd3.5-large').trim();
        const exec = await executeWithKeyRotation({
          providerId: 'stability',
          rawKeys: apiKey,
          runner: async (key) => {
            const isSd3 = model.startsWith('sd3');
            const endpoint = isSd3
              ? 'https://api.stability.ai/v2beta/stable-image/generate/sd3'
              : 'https://api.stability.ai/v2beta/stable-image/generate/core';
            const form = new FormData();
            form.append('prompt', prompt);
            form.append('aspect_ratio', aspectRatio);
            form.append('output_format', 'png');
            if (isSd3) form.append('model', model);

            const res = await fetch(endpoint, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${key}`,
                Accept: 'application/json',
              },
              body: form,
              signal: context.abortSignal,
            });
            const ct = res.headers.get('content-type') || '';
            if (!res.ok) {
              const errJson = ct.includes('application/json') ? await res.json().catch(() => ({})) : {};
              throw createHttpError(
                errJson?.errors?.[0] || errJson?.message || `Stability AI HTTP ${res.status}`,
                res.status
              );
            }
            if (ct.includes('application/json')) {
              const json = await res.json();
              if (!json?.image) throw new Error('Stability AI returned no image payload.');
              return `data:image/png;base64,${json.image}`;
            }
            const buf = Buffer.from(await res.arrayBuffer());
            return `data:image/png;base64,${buf.toString('base64')}`;
          },
        });
        if (exec.error || !exec.result) {
          return { ok: false, error: exec.error || 'Stability AI generation failed.' };
        }
        return { ok: true, url: exec.result };
      }

      if (provider === 'fal') {
        const model = (cand.model || 'fal-ai/flux/dev').trim();
        const falSize =
          aspectRatio === '1:1'
            ? 'square_hd'
            : aspectRatio === '9:16'
            ? 'portrait_16_9'
            : aspectRatio === '4:3'
            ? 'landscape_4_3'
            : 'landscape_16_9';
        const exec = await executeWithKeyRotation({
          providerId: 'fal',
          rawKeys: apiKey,
          runner: async (key) => {
            const res = await fetch(`https://fal.run/${model}`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Key ${key}`,
              },
              body: JSON.stringify({ prompt, image_size: falSize }),
              signal: context.abortSignal,
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok) {
              throw createHttpError(json?.detail || json?.error || `fal.ai HTTP ${res.status}`, res.status);
            }
            const url = json?.images?.[0]?.url;
            if (!url) throw new Error('fal.ai returned no image URL.');
            return await toDataUrlIfRemote(url, context.abortSignal);
          },
        });
        if (exec.error || !exec.result) {
          return { ok: false, error: exec.error || 'fal.ai generation failed.' };
        }
        return { ok: true, url: exec.result };
      }

      if (provider === 'replicate') {
        const model = (cand.model || 'black-forest-labs/flux-1.1-pro').trim();
        const exec = await executeWithKeyRotation({
          providerId: 'replicate',
          rawKeys: apiKey,
          runner: async (key) => {
            const res = await fetch(`https://api.replicate.com/v1/models/${model}/predictions`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${key}`,
                Prefer: 'wait=60',
              },
              body: JSON.stringify({ input: { prompt, aspect_ratio: aspectRatio } }),
              signal: context.abortSignal,
            });
            let json = await res.json().catch(() => ({}));
            if (!res.ok) {
              throw createHttpError(json?.detail || json?.error || `Replicate HTTP ${res.status}`, res.status);
            }
            const getUrl = json?.urls?.get;
            let tries = 0;
            while (
              getUrl &&
              json?.status !== 'succeeded' &&
              json?.status !== 'failed' &&
              json?.status !== 'canceled' &&
              tries < 15
            ) {
              await new Promise((r) => setTimeout(r, 2000));
              const pollRes = await fetch(getUrl, {
                headers: { Authorization: `Bearer ${key}` },
                signal: context.abortSignal,
              });
              json = await pollRes.json().catch(() => json);
              tries++;
            }
            if (json?.status === 'failed') {
              throw new Error(json?.error || 'Replicate prediction failed.');
            }
            const output = Array.isArray(json?.output) ? json.output[0] : json?.output;
            if (!output || typeof output !== 'string') {
              throw new Error('Replicate returned no image output.');
            }
            return await toDataUrlIfRemote(output, context.abortSignal);
          },
        });
        if (exec.error || !exec.result) {
          return { ok: false, error: exec.error || 'Replicate generation failed.' };
        }
        return { ok: true, url: exec.result };
      }

      if (provider === 'together') {
        const model = (cand.model || 'black-forest-labs/FLUX.1-schnell-Free').trim();
        const exec = await executeWithKeyRotation({
          providerId: 'together',
          rawKeys: apiKey,
          runner: async (key) => {
            const res = await fetch('https://api.together.xyz/v1/images/generations', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${key}`,
              },
              body: JSON.stringify({
                model,
                prompt,
                width: dims.width,
                height: dims.height,
                steps: 4,
                n: 1,
                response_format: 'b64_json',
              }),
              signal: context.abortSignal,
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok) {
              throw createHttpError(json?.error?.message || `Together AI HTTP ${res.status}`, res.status);
            }
            const item = json?.data?.[0];
            if (item?.b64_json) return `data:image/png;base64,${item.b64_json}`;
            if (item?.url) return await toDataUrlIfRemote(item.url, context.abortSignal);
            throw new Error('Together AI returned no image data.');
          },
        });
        if (exec.error || !exec.result) {
          return { ok: false, error: exec.error || 'Together AI generation failed.' };
        }
        return { ok: true, url: exec.result };
      }

      if (provider === 'openai' || provider === 'openai-images') {
        const model = (cand.model || 'gpt-image-1').trim();
        const exec = await executeWithKeyRotation({
          providerId: provider,
          rawKeys: apiKey,
          runner: async (key) => {
            const payload: Record<string, unknown> = {
              model,
              prompt,
              n: 1,
              size: dims.openaiSize,
            };
            if (model !== 'gpt-image-1') {
              payload.response_format = 'b64_json';
            }
            const res = await fetch('https://api.openai.com/v1/images/generations', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${key}`,
              },
              body: JSON.stringify(payload),
              signal: context.abortSignal,
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok) {
              throw createHttpError(json?.error?.message || `OpenAI Images HTTP ${res.status}`, res.status);
            }
            const item = json?.data?.[0];
            revPrompt = item?.revised_prompt || revPrompt;
            if (item?.b64_json) return `data:image/png;base64,${item.b64_json}`;
            if (item?.url) return await toDataUrlIfRemote(item.url, context.abortSignal);
            throw new Error('OpenAI Images returned no image data.');
          },
        });
        if (exec.error || !exec.result) {
          return { ok: false, error: exec.error || 'OpenAI image generation failed.' };
        }
        return { ok: true, url: exec.result, revisedPrompt: revPrompt };
      }

      if (provider === 'bfl') {
        const model = (cand.model || 'flux-pro-1.1').trim();
        const exec = await executeWithKeyRotation({
          providerId: 'bfl',
          rawKeys: apiKey,
          runner: async (key) => {
            const res = await fetch(`https://api.bfl.ai/v1/${model}`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-key': key,
              },
              body: JSON.stringify({ prompt, width: dims.width, height: dims.height }),
              signal: context.abortSignal,
            });
            const initJson = await res.json().catch(() => ({}));
            if (!res.ok) {
              throw createHttpError(initJson?.detail || initJson?.message || `BFL HTTP ${res.status}`, res.status);
            }
            const pollingUrl = initJson?.polling_url;
            const reqId = initJson?.id;
            const pollTarget = pollingUrl || (reqId ? `https://api.bfl.ai/v1/get_result?id=${reqId}` : '');
            if (!pollTarget) throw new Error('Black Forest Labs returned no polling URL.');

            let tries = 0;
            while (tries < 25) {
              await new Promise((r) => setTimeout(r, 1500));
              const pollRes = await fetch(pollTarget, {
                headers: { 'x-key': key },
                signal: context.abortSignal,
              });
              const pollJson = await pollRes.json().catch(() => ({}));
              if (pollJson?.status === 'Ready' && pollJson?.result?.sample) {
                return await toDataUrlIfRemote(pollJson.result.sample, context.abortSignal);
              }
              if (pollJson?.status === 'Error' || pollJson?.status === 'Failed') {
                throw new Error(pollJson?.error || 'BFL generation failed.');
              }
              tries++;
            }
            throw new Error('Black Forest Labs generation timed out.');
          },
        });
        if (exec.error || !exec.result) {
          return { ok: false, error: exec.error || 'Black Forest Labs generation failed.' };
        }
        return { ok: true, url: exec.result };
      }

      return { ok: false, error: `Unsupported image generation provider: ${provider}` };
    };

    try {
      let resolvedUrl = '';
      let revisedPrompt: string | undefined;
      let usedProvider = primaryProvider;
      const attemptErrors: string[] = [];

      for (const cand of candidates) {
        const outcome = await tryGenerateWithCandidate(cand);
        if (outcome.ok) {
          resolvedUrl = outcome.url;
          revisedPrompt = outcome.revisedPrompt;
          usedProvider = cand.provider;
          break;
        }
        attemptErrors.push(`${PROVIDER_LABELS[cand.provider] || cand.provider}: ${outcome.error}`);
      }

      if (!resolvedUrl) {
        return {
          success: false,
          error: attemptErrors.join(' | ') || 'Image generation failed across all configured providers.',
        };
      }

      // Persist generated image to canonical local asset storage so Docs, Slides, Artifacts,
      // and follow-up turns never depend on huge inline base64 strings or expiring remote URLs.
      const cachedCheck = await fetchAndVerifyRemoteImageAsDataUrl(resolvedUrl, context.abortSignal);
      if (cachedCheck.ok && cachedCheck.bytes) {
        try {
          resolvedUrl = saveBinaryAsset(cachedCheck.bytes, cachedCheck.mimeType).url;
        } catch {
          resolvedUrl = cachedCheck.dataUrl || resolvedUrl;
        }
      } else if (cachedCheck.ok && cachedCheck.dataUrl) {
        resolvedUrl = cachedCheck.dataUrl;
      }

      const imageId = `gen-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const assetRef = registerGeneratedImageAsset(imageId, resolvedUrl);

      const imageMeta: GeneratedImageMetadata = {
        id: imageId,
        url: resolvedUrl,
        prompt,
        revisedPrompt,
        aspectRatio,
        provider: PROVIDER_LABELS[usedProvider] || usedProvider,
        createdAt: new Date().toISOString(),
      };

      return {
        success: true,
        data: {
          id: imageId,
          assetRef,
          url: assetRef,
          prompt,
          revisedPrompt,
          aspectRatio,
          provider: imageMeta.provider,
          note: 'Pass assetRef (e.g. generated:...) directly to insert_image, insert_slide_image, set_slide_background (bgImage), or insert_cell_image.',
        },
        structuredBlock: {
          type: 'image',
          image: imageMeta,
        },
        activitySummary: `Generated image via ${imageMeta.provider}: "${prompt.slice(0, 36)}..."`,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Image generation failed';
      return { success: false, error: msg };
    }
  },
};

export const imageGenTools = [generateImageTool];

