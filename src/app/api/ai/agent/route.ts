import { NextRequest, NextResponse } from 'next/server';
import { AgentRunParams, AgentSSEEvent } from '@/lib/ai/agent/orchestrator';
import {
  cancelActiveRun,
  createSSEReplayAndLiveStream,
  getActiveRun,
  getLatestRunForConversation,
  startTrackedAgentRun,
} from '@/lib/ai/agent/activeRunStore';
import { parseCloudflarePairs } from '@/lib/ai/credentials';
import { verifyLocalApiRequest } from '@/lib/core/localSecurity';
import {
  getCloudflareSecret,
  getIntegrationSecret,
  getProviderSecret,
  isMaskedSecret,
} from '@/lib/core/secretsStore';
import { parseStoredIntegrationCredential } from '@/lib/integrations/oauthConfig';

function resolveProviderApiKey(providerId: string, clientKey?: string): string {
  if (clientKey && clientKey.trim() && !isMaskedSecret(clientKey)) return clientKey.trim();
  const storedKey = getProviderSecret(providerId);
  if (storedKey) return storedKey;
  if (providerId === 'cloudflare' || providerId === 'cloudflare-flux') {
    const cf = getCloudflareSecret();
    if (cf.apiToken) return cf.apiToken;
  }
  switch (providerId) {
    case 'openai':
      return process.env.OPENAI_API_KEY || '';
    case 'anthropic':
      return process.env.ANTHROPIC_API_KEY || '';
    case 'gemini':
      return process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
    case 'groq':
      return process.env.GROQ_API_KEY || '';
    case 'mistral':
      return process.env.MISTRAL_API_KEY || '';
    case 'xai':
      return process.env.XAI_API_KEY || '';
    case 'fireworks':
      return process.env.FIREWORKS_API_KEY || '';
    case 'together-chat':
      return process.env.TOGETHER_API_KEY || '';
    case 'deepseek':
      return process.env.DEEPSEEK_API_KEY || '';
    case 'openrouter':
      return process.env.OPENROUTER_API_KEY || '';
    case 'cohere':
      return process.env.COHERE_API_KEY || '';
    case 'cloudflare':
      return process.env.CLOUDFLARE_API_KEY || process.env.CLOUDFLARE_API_TOKEN || '';
    case 'huggingface':
      return process.env.HUGGINGFACE_API_KEY || process.env.HF_TOKEN || '';
    default:
      return '';
  }
}

function resolveProviderAccountId(providerId: string, clientAccountId?: string): string {
  if (clientAccountId && clientAccountId.trim()) return clientAccountId.trim();
  if (providerId === 'cloudflare' || providerId === 'cloudflare-flux') {
    const cf = getCloudflareSecret();
    if (cf.accountId) return cf.accountId;
    return process.env.CLOUDFLARE_ACCOUNT_ID || '';
  }
  return '';
}

function resolveProviderDefaultModel(providerId: string, requestedModel?: string): string {
  if (requestedModel && requestedModel.trim()) {
    if (providerId === 'anthropic') {
      if (requestedModel === 'claude-3-5-sonnet') return 'claude-3-5-sonnet-20241022';
      if (requestedModel.startsWith('claude-')) return requestedModel;
    } else if (providerId === 'openai') {
      if (!requestedModel.startsWith('claude-') && !requestedModel.startsWith('gemini-')) return requestedModel;
    } else if (providerId === 'gemini') {
      if (requestedModel.startsWith('gemini-')) return requestedModel;
    } else if (providerId === 'groq') {
      if (!requestedModel.startsWith('claude-') && !requestedModel.startsWith('gemini-') && !requestedModel.startsWith('gpt-')) return requestedModel;
    } else {
      return requestedModel;
    }
  }

  switch (providerId) {
    case 'anthropic':
      return 'claude-sonnet-5-5';
    case 'openai':
      return 'gpt-4.1';
    case 'gemini':
      return 'gemini-2.5-flash';
    case 'groq':
      return 'meta-llama/llama-4-scout-17b-16e-instruct';
    case 'openrouter':
      return 'openai/gpt-4.1';
    case 'mistral':
      return 'mistral-medium-2508';
    case 'xai':
      return 'grok-4';
    case 'fireworks':
      return 'accounts/fireworks/models/qwen3-vl-235b-a22b-instruct';
    case 'together-chat':
      return 'Qwen/Qwen3.8-27B';
    case 'github-models':
      return 'openai/gpt-4o';
    case 'nvidia':
      return 'nvidia/nemotron-nano-12b-v2-vl';
    case 'ollama':
      return 'qwen3-vl:8b';
    case 'cloudflare':
      return '@cf/qwen/qwen3.8-27b';
    case 'huggingface':
      return 'Qwen/Qwen3.8-27B';
    case 'custom':
      return 'custom-model';
    default:
      return 'gpt-4.1';
  }
}

export async function GET(req: NextRequest) {
  const secErr = verifyLocalApiRequest(req);
  if (secErr) return secErr;

  const requestId = req.nextUrl.searchParams.get('requestId');
  const conversationId = req.nextUrl.searchParams.get('conversationId');
  const afterSeq = Number(req.nextUrl.searchParams.get('afterSeq') || '0') || 0;
  const probe = req.nextUrl.searchParams.get('probe') === '1';

  const rec = getActiveRun(requestId) || getLatestRunForConversation(conversationId);

  if (probe) {
    if (!rec) {
      return NextResponse.json({ ok: true, found: false });
    }
    return NextResponse.json({
      ok: true,
      found: true,
      requestId: rec.requestId,
      workspaceId: rec.workspaceId,
      conversationId: rec.conversationId,
      status: rec.status,
      latestSeq: rec.latestSeq,
      partialContent: rec.partialContent,
      error: rec.error,
    });
  }

  if (!rec) {
    return NextResponse.json({ ok: false, error: 'Active agent run not found' }, { status: 404 });
  }

  const stream = createSSEReplayAndLiveStream(rec, afterSeq);
  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}

export async function POST(req: NextRequest) {
  const secErr = verifyLocalApiRequest(req);
  if (secErr) return secErr;

  try {
    const body = await req.json();

    if (body?.action === 'cancel') {
      const cancelled = cancelActiveRun(typeof body.requestId === 'string' ? body.requestId : null);
      return NextResponse.json({ ok: true, cancelled });
    }

    const {
      requestId,
      workspaceId,
      workspaceType = 'doc',
      conversationId,
      userPrompt,
      attachments = [],
      attachedSources = [],
      explicitSourceIds = [],
      conversationHistory = [],
      scratchpad = '',
      providerId = 'openai',
      modelId,
      apiKey = '',
      baseUrl,
      accountId,
      enabledTools = { internetSearch: false, imageGeneration: false, chartsAndData: true },
      workspaceFiles = [],
      activeDocument,
      timeZone,
    } = body;

    if (!userPrompt || !workspaceId) {
      return new Response(JSON.stringify({ error: 'userPrompt and workspaceId are required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const resolvedApiKey = resolveProviderApiKey(providerId, apiKey);
    const resolvedModelId = resolveProviderDefaultModel(providerId, modelId);
    const resolvedAccountId = resolveProviderAccountId(providerId, accountId);

    // If cloud provider is missing an API key, yield a descriptive SSE error immediately
    if (!resolvedApiKey && providerId !== 'ollama' && providerId !== 'custom') {
      const envName = providerId === 'cloudflare' ? 'CLOUDFLARE_API_TOKEN' : providerId.toUpperCase() + '_API_KEY';
      const providerLabel = providerId === 'cloudflare' ? 'Cloudflare Workers AI' : providerId.charAt(0).toUpperCase() + providerId.slice(1);
      const errMsg = `No API key configured for ${providerLabel}. Please add your API key in Settings > AI Providers or set ${envName} in your environment variables.`;

      const stream = new ReadableStream({
        start(controller) {
          const encoder = new TextEncoder();
          const errEvent: AgentSSEEvent = { type: 'error', message: errMsg };
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(errEvent)}\n\n`));
          controller.close();
        },
      });

      return new Response(stream, {
        headers: {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        },
      });
    }

    // Cloudflare requires an Account ID in addition to the API Token
    if (providerId === 'cloudflare' && !resolvedAccountId) {
      const errMsg =
        'Cloudflare Account ID is required. Please add your 32-character Account ID in Settings > AI Providers or set CLOUDFLARE_ACCOUNT_ID in your environment variables.';

      const stream = new ReadableStream({
        start(controller) {
          const encoder = new TextEncoder();
          const errEvent: AgentSSEEvent = { type: 'error', message: errMsg };
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(errEvent)}\n\n`));
          controller.close();
        },
      });

      return new Response(stream, {
        headers: {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        },
      });
    }

    // Cloudflare 1:1 Account ID to API Token count verification
    if (providerId === 'cloudflare' && resolvedAccountId && resolvedApiKey) {
      const cfCheck = parseCloudflarePairs(resolvedAccountId, resolvedApiKey);
      if (cfCheck.error) {
        const stream = new ReadableStream({
          start(controller) {
            const encoder = new TextEncoder();
            const errEvent: AgentSSEEvent = { type: 'error', message: cfCheck.error! };
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(errEvent)}\n\n`));
            controller.close();
          },
        });

        return new Response(stream, {
          headers: {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive',
            'X-Accel-Buffering': 'no',
          },
        });
      }
    }

    let searchProvider = body.searchConfig?.provider;
    let searchApiKey =
      body.searchConfig?.apiKey && !isMaskedSecret(body.searchConfig.apiKey)
        ? body.searchConfig.apiKey
        : '';

    const searchEnvMap: Record<string, string | undefined> = {
      brave: process.env.BRAVE_API_KEY,
      tavily: process.env.TAVILY_API_KEY,
      serper: process.env.SERPER_API_KEY,
      serpapi: process.env.SERPAPI_API_KEY,
      exa: process.env.EXA_API_KEY,
      jina: process.env.JINA_API_KEY,
    };

    if (!searchApiKey && searchProvider) {
      searchApiKey = getProviderSecret(searchProvider);
    }

    if (!searchApiKey && searchProvider !== 'searxng') {
      if (searchProvider && searchEnvMap[searchProvider]) {
        searchApiKey = searchEnvMap[searchProvider] || '';
      } else {
        for (const pCandidate of ['tavily', 'brave', 'serper', 'serpapi', 'exa', 'jina'] as const) {
          const sec = getProviderSecret(pCandidate) || searchEnvMap[pCandidate];
          if (sec) {
            searchProvider = pCandidate;
            searchApiKey = sec;
            break;
          }
        }
      }
    }

    const resolvedSearchFallbacks = Array.isArray(body.searchConfig?.fallbacks)
      ? body.searchConfig.fallbacks
          .map((fb: { provider?: string; apiKey?: string; baseUrl?: string }) => {
            if (!fb?.provider) return null;
            const rawKey =
              fb.apiKey && !isMaskedSecret(fb.apiKey)
                ? fb.apiKey
                : getProviderSecret(fb.provider) || searchEnvMap[fb.provider] || '';
            if (fb.provider !== 'searxng' && !rawKey) return null;
            return {
              provider: fb.provider,
              apiKey: rawKey,
              ...(fb.baseUrl ? { baseUrl: fb.baseUrl } : {}),
            };
          })
          .filter(Boolean)
      : undefined;

    const resolvedSearchConfig =
      searchProvider || searchApiKey || (resolvedSearchFallbacks && resolvedSearchFallbacks.length > 0)
        ? {
            provider: searchProvider,
            apiKey: searchApiKey || '',
            baseUrl: body.searchConfig?.baseUrl,
            fallbacks: resolvedSearchFallbacks,
          }
        : undefined;

    const imageGenProvider = body.imageGenConfig?.provider;
    let imageGenApiKey =
      body.imageGenConfig?.apiKey && !isMaskedSecret(body.imageGenConfig.apiKey)
        ? body.imageGenConfig.apiKey
        : '';
    const resolveImageSecretFor = (pid: string): string => {
      const stored = getProviderSecret(pid);
      if (stored) return stored;
      if (pid === 'cloudflare-flux') {
        return (
          getCloudflareSecret().apiToken ||
          getProviderSecret('cloudflare') ||
          process.env.CLOUDFLARE_API_KEY ||
          process.env.CLOUDFLARE_API_TOKEN ||
          ''
        );
      }
      if (pid === 'google-imagen') return process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
      if (pid === 'openai' || pid === 'openai-images') return process.env.OPENAI_API_KEY || '';
      if (pid === 'bfl') return process.env.BFL_API_KEY || '';
      if (pid === 'stability') return process.env.STABILITY_API_KEY || '';
      if (pid === 'fal') return process.env.FAL_KEY || process.env.FAL_API_KEY || '';
      if (pid === 'replicate') return process.env.REPLICATE_API_TOKEN || '';
      if (pid === 'together') return process.env.TOGETHER_API_KEY || '';
      return '';
    };

    if (!imageGenApiKey && imageGenProvider) {
      imageGenApiKey = resolveImageSecretFor(imageGenProvider);
    }
    const imageGenAccountId =
      body.imageGenConfig?.accountId ||
      (imageGenProvider === 'cloudflare-flux'
        ? getCloudflareSecret().accountId || process.env.CLOUDFLARE_ACCOUNT_ID || ''
        : '');

    const resolvedImageFallbacks = Array.isArray(body.imageGenConfig?.fallbacks)
      ? body.imageGenConfig.fallbacks
          .map((fb: { provider?: string; apiKey?: string; accountId?: string; model?: string; baseUrl?: string }) => {
            if (!fb?.provider) return null;
            const rawKey =
              fb.apiKey && !isMaskedSecret(fb.apiKey) ? fb.apiKey : resolveImageSecretFor(fb.provider);
            if (!rawKey) return null;
            const accId =
              fb.accountId ||
              (fb.provider === 'cloudflare-flux'
                ? getCloudflareSecret().accountId || process.env.CLOUDFLARE_ACCOUNT_ID || ''
                : undefined);
            return {
              provider: fb.provider,
              apiKey: rawKey,
              ...(accId ? { accountId: accId } : {}),
              ...(fb.model ? { model: fb.model } : {}),
              ...(fb.baseUrl ? { baseUrl: fb.baseUrl } : {}),
            };
          })
          .filter(Boolean)
      : undefined;

    const resolvedImageGenConfig = imageGenProvider
      ? {
          provider: imageGenProvider,
          apiKey: imageGenApiKey,
          accountId: imageGenAccountId,
          model: body.imageGenConfig?.model,
          baseUrl: body.imageGenConfig?.baseUrl,
          fallbacks: resolvedImageFallbacks,
        }
      : undefined;

    // Strict Backend Workspace Boundary Authorization:
    // Drop any files or sources from external workspaces before passing to orchestrator
    const safeWorkspaceFiles = (workspaceFiles as any[]).filter(
      (wf) => !wf.id || wf.id === workspaceId || (activeDocument && wf.id === activeDocument.id)
    );
    const safeAttachedSources = (attachedSources as any[]).filter(
      (s) => !s.workspaceId || s.workspaceId === workspaceId
    );
    const safeExplicitSourceIds = (explicitSourceIds as string[]).filter(
      (sid) =>
        safeAttachedSources.some((s) => s.id === sid) ||
        safeWorkspaceFiles.some((wf) => wf.id === sid) ||
        (attachments && (attachments as any[]).some((a) => a.id === sid))
    );

    const hasGithubSecret = Boolean(parseStoredIntegrationCredential(getIntegrationSecret('github'))?.accessToken);
    const hasGdriveSecret = Boolean(parseStoredIntegrationCredential(getIntegrationSecret('gdrive'))?.accessToken);
    const verifiedEnabledTools = {
      ...(enabledTools || {}),
      github: hasGithubSecret && enabledTools?.github !== false && Boolean(enabledTools?.github),
      gdrive: hasGdriveSecret && enabledTools?.gdrive !== false && Boolean(enabledTools?.gdrive),
    };

    const params: Omit<AgentRunParams, 'signal'> = {
      requestId,
      workspaceId,
      workspaceType,
      conversationId: conversationId || `conv-${workspaceId}-1`,
      userPrompt,
      attachments,
      attachedSources: safeAttachedSources,
      explicitSourceIds: safeExplicitSourceIds,
      conversationHistory,
      scratchpad,
      providerId,
      modelId: resolvedModelId,
      apiKey: resolvedApiKey,
      baseUrl,
      accountId: resolvedAccountId,
      searchConfig: resolvedSearchConfig,
      imageGenConfig: resolvedImageGenConfig,
      enabledTools: verifiedEnabledTools,
      workspaceFiles: safeWorkspaceFiles,
      activeDocument,
      timeZone,
    };

    const runRec = startTrackedAgentRun(params);
    const stream = createSSEReplayAndLiveStream(runRec, 0);

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
