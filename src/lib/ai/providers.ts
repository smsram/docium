import { ProviderId, ModelOption, ModelCapability, ProviderConfig, IntegrationCategory } from '@/lib/types';

export interface ProviderCatalogItem {
  id: ProviderId;
  name: string;
  category: IntegrationCategory;
  description: string;
  defaultBaseUrl?: string;
  models: ModelOption[];
  requiresApiKey: boolean;
  supportsCustomBaseUrl: boolean;
  docsUrl: string;
}

export const PROVIDER_CATALOG: ProviderCatalogItem[] = [
  // ==========================================
  // AI REASONING PROVIDERS
  // ==========================================
  {
    id: 'anthropic',
    name: 'Anthropic Claude',
    category: 'ai',
    description: 'Premier reasoning, nuanced long-form prose synthesis, and vision-capable Messages API models.',
    requiresApiKey: true,
    supportsCustomBaseUrl: false,
    docsUrl: 'https://console.anthropic.com/settings/keys',
    models: [
      {
        id: 'claude-opus-5-5',
        name: 'Claude Opus 5.5',
        capabilities: {
          contextWindow: '1M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
        description: 'Frontier Claude Opus 5.5 with native image input, extended thinking, and tool use.',
      },
      {
        id: 'claude-opus-5',
        name: 'Claude Opus 5',
        capabilities: {
          contextWindow: '1M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'claude-opus-4-8',
        name: 'Claude Opus 4.8',
        capabilities: {
          contextWindow: '200k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'claude-opus-4-7',
        name: 'Claude Opus 4.7',
        capabilities: {
          contextWindow: '200k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'claude-opus-4-6',
        name: 'Claude Opus 4.6',
        capabilities: {
          contextWindow: '200k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'claude-sonnet-5-5',
        name: 'Claude Sonnet 5.5 (Recommended)',
        capabilities: {
          contextWindow: '1M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
        description: 'Latest workhorse Claude Sonnet with native vision, deep reasoning, and tool calling.',
      },
      {
        id: 'claude-sonnet-5',
        name: 'Claude Sonnet 5',
        capabilities: {
          contextWindow: '1M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'claude-sonnet-4-6',
        name: 'Claude Sonnet 4.6',
        capabilities: {
          contextWindow: '200k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'claude-haiku-5-5',
        name: 'Claude Haiku 5.5',
        capabilities: {
          contextWindow: '1M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: false,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'claude-haiku-4-5',
        name: 'Claude Haiku 4.5',
        capabilities: {
          contextWindow: '200k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: false,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
    ],
  },
  {
    id: 'openai',
    name: 'OpenAI',
    category: 'ai',
    description: 'Multimodal GPT-6, GPT-5, GPT-4.1, and GPT-4o models with native vision and tool use.',
    defaultBaseUrl: 'https://api.openai.com/v1',
    requiresApiKey: true,
    supportsCustomBaseUrl: true,
    docsUrl: 'https://platform.openai.com/api-keys',
    models: [
      {
        id: 'gpt-6',
        name: 'GPT-6',
        capabilities: {
          contextWindow: '1M+ tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'gpt-5.6',
        name: 'GPT-5.6',
        capabilities: {
          contextWindow: '1M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'gpt-5.5',
        name: 'GPT-5.5',
        capabilities: {
          contextWindow: '1M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'gpt-5.4',
        name: 'GPT-5.4',
        capabilities: {
          contextWindow: '1M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'gpt-5.3',
        name: 'GPT-5.3',
        capabilities: {
          contextWindow: '1M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'gpt-4.1',
        name: 'GPT-4.1 (Flagship)',
        capabilities: {
          contextWindow: '1M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'gpt-4.1-mini',
        name: 'GPT-4.1 Mini',
        capabilities: {
          contextWindow: '1M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: false,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'gpt-4.1-nano',
        name: 'GPT-4.1 Nano',
        capabilities: {
          contextWindow: '1M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: false,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'gpt-4o',
        name: 'GPT-4o Omnimodal',
        capabilities: {
          contextWindow: '128k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'gpt-4o-mini',
        name: 'GPT-4o Mini',
        capabilities: {
          contextWindow: '128k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: false,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
    ],
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    category: 'ai',
    description: '1M+ token context window across Gemini 3.x and 2.x multimodal models.',
    requiresApiKey: true,
    supportsCustomBaseUrl: false,
    docsUrl: 'https://aistudio.google.com/app/apikey',
    models: [
      {
        id: 'gemini-3.1-pro',
        name: 'Gemini 3.1 Pro',
        capabilities: {
          contextWindow: '2M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'gemini-3.8-flash',
        name: 'Gemini 3.8 Flash',
        capabilities: {
          contextWindow: '1M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'gemini-3.5-flash-lite',
        name: 'Gemini 3.5 Flash-Lite',
        capabilities: {
          contextWindow: '1M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: false,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'gemini-3-pro',
        name: 'Gemini 3 Pro',
        capabilities: {
          contextWindow: '2M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'gemini-3-flash',
        name: 'Gemini 3 Flash',
        capabilities: {
          contextWindow: '1M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'gemini-2.5-pro',
        name: 'Gemini 2.5 Pro',
        capabilities: {
          contextWindow: '1M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'gemini-2.5-flash',
        name: 'Gemini 2.5 Flash (Recommended)',
        capabilities: {
          contextWindow: '1M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'gemini-2.5-flash-lite',
        name: 'Gemini 2.5 Flash-Lite',
        capabilities: {
          contextWindow: '1M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: false,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'gemini-2.0-flash',
        name: 'Gemini 2.0 Flash',
        capabilities: {
          contextWindow: '1M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
    ],
  },
  {
    id: 'groq',
    name: 'Groq (Ultra-Fast LPU)',
    category: 'ai',
    description: 'Hardware-accelerated multimodal vision models at 500+ tokens/sec.',
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    requiresApiKey: true,
    supportsCustomBaseUrl: false,
    docsUrl: 'https://console.groq.com/keys',
    models: [
      {
        id: 'qwen/qwen3.8-27b',
        name: 'Qwen 3.8 27B (Vision)',
        capabilities: {
          contextWindow: '131k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'meta-llama/llama-4-scout-17b-16e-instruct',
        name: 'Llama 4 Scout 17B (Vision)',
        capabilities: {
          contextWindow: '128k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
    ],
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    category: 'ai',
    description: 'Live image-capable vision catalogue across OpenAI, Anthropic, Google, Meta, and Qwen (https://openrouter.ai/models?modality=image).',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    requiresApiKey: true,
    supportsCustomBaseUrl: false,
    docsUrl: 'https://openrouter.ai/models?modality=image',
    models: [
      {
        id: 'openai/gpt-4.1',
        name: 'OpenAI GPT-4.1',
        capabilities: {
          contextWindow: '1M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'openai/gpt-4.1-mini',
        name: 'OpenAI GPT-4.1 Mini',
        capabilities: {
          contextWindow: '1M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: false,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'openai/gpt-4o',
        name: 'OpenAI GPT-4o',
        capabilities: {
          contextWindow: '128k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'anthropic/claude-opus-5-5',
        name: 'Anthropic Claude Opus 5.5',
        capabilities: {
          contextWindow: '1M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'anthropic/claude-sonnet-5-5',
        name: 'Anthropic Claude Sonnet 5.5',
        capabilities: {
          contextWindow: '1M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'google/gemini-3.1-pro',
        name: 'Google Gemini 3.1 Pro',
        capabilities: {
          contextWindow: '2M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'google/gemini-3.8-flash',
        name: 'Google Gemini 3.8 Flash',
        capabilities: {
          contextWindow: '1M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'meta-llama/llama-4-scout',
        name: 'Meta Llama 4 Scout',
        capabilities: {
          contextWindow: '1M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: false,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'qwen/qwen3.8-27b',
        name: 'Qwen 3.8 27B',
        capabilities: {
          contextWindow: '262k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
    ],
  },
  {
    id: 'cloudflare',
    name: 'Cloudflare Workers AI',
    category: 'ai',
    description: 'Serverless global GPU network running Qwen, DeepSeek, Inkling, Llama 4, Gemma 4, Mistral, and Kimi.',
    defaultBaseUrl: 'https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/v1',
    requiresApiKey: true,
    supportsCustomBaseUrl: true,
    docsUrl: 'https://dash.cloudflare.com/profile/api-tokens',
    models: [
      {
        id: '@cf/qwen/qwen3.8-27b',
        name: 'Qwen 3.8 27B',
        capabilities: {
          contextWindow: '262k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: '@cf/deepseek-ai/deepseek-v4.1-flash-1017',
        name: 'DeepSeek v4.1 Flash 1017',
        capabilities: {
          contextWindow: '128k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: '@cf/think-machines/inkling-2-small',
        name: 'Inkling 2 Small',
        capabilities: {
          contextWindow: '128k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: '@cf/meta/llama-4-scout-17b-16e-instruct',
        name: 'Llama 4 Scout 17B 16E Instruct',
        capabilities: {
          contextWindow: '131k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: '@cf/meta/llama-3.2-11b-vision-instruct',
        name: 'Llama 3.2 11B Vision Instruct',
        capabilities: {
          contextWindow: '128k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: false,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: '@cf/google/gemma-4-26b-a4b-it',
        name: 'Gemma 4 26B A4B IT',
        capabilities: {
          contextWindow: '128k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: '@cf/mistralai/mistral-small-3.1-24b-instruct',
        name: 'Mistral Small 3.1 24B Instruct',
        capabilities: {
          contextWindow: '128k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: '@cf/moonshotai/kimi-k2.6',
        name: 'Kimi K2.6',
        capabilities: {
          contextWindow: '256k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: '@cf/moonshotai/kimi-k2.7-code',
        name: 'Kimi K2.7 Code',
        capabilities: {
          contextWindow: '256k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
    ],
  },
  {
    id: 'mistral',
    name: 'Mistral AI',
    category: 'ai',
    description: 'Frontier multimodal Mistral Large, Medium, Small, and Ministral 3 vision models.',
    defaultBaseUrl: 'https://api.mistral.ai/v1',
    requiresApiKey: true,
    supportsCustomBaseUrl: true,
    docsUrl: 'https://console.mistral.ai/api-keys/',
    models: [
      {
        id: 'mistral-large-4-0',
        name: 'Mistral Large 4.0',
        capabilities: {
          contextWindow: '256k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'mistral-large-2512',
        name: 'Mistral Large (2512)',
        capabilities: {
          contextWindow: '256k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'mistral-medium-2508',
        name: 'Mistral Medium (2508)',
        capabilities: {
          contextWindow: '128k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'mistral-small-2506',
        name: 'Mistral Small (2506)',
        capabilities: {
          contextWindow: '128k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'ministral-14b-2512',
        name: 'Ministral 14B (2512)',
        capabilities: {
          contextWindow: '128k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: false,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'ministral-8b-2512',
        name: 'Ministral 8B (2512)',
        capabilities: {
          contextWindow: '128k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: false,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'ministral-3b-2512',
        name: 'Ministral 3B (2512)',
        capabilities: {
          contextWindow: '128k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: false,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
    ],
  },
  {
    id: 'xai',
    name: 'xAI (Grok)',
    category: 'ai',
    description: 'High-speed Grok 4.x and Grok 3 multimodal models with real-time visual reasoning.',
    defaultBaseUrl: 'https://api.x.ai/v1',
    requiresApiKey: true,
    supportsCustomBaseUrl: true,
    docsUrl: 'https://console.x.ai/',
    models: [
      {
        id: 'grok-4.7',
        name: 'Grok 4.7',
        capabilities: {
          contextWindow: '256k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'grok-4.6',
        name: 'Grok 4.6',
        capabilities: {
          contextWindow: '256k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'grok-4.5',
        name: 'Grok 4.5',
        capabilities: {
          contextWindow: '256k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'grok-4',
        name: 'Grok 4',
        capabilities: {
          contextWindow: '256k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'grok-4-fast',
        name: 'Grok 4 Fast',
        capabilities: {
          contextWindow: '256k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'grok-4.1-fast',
        name: 'Grok 4.1 Fast',
        capabilities: {
          contextWindow: '256k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'grok-3',
        name: 'Grok 3',
        capabilities: {
          contextWindow: '131k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'grok-3-mini',
        name: 'Grok 3 Mini',
        capabilities: {
          contextWindow: '131k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
    ],
  },
  {
    id: 'fireworks',
    name: 'Fireworks AI',
    category: 'ai',
    description: 'Ultra-fast serverless vision inference across Qwen VL, Llama 4, Kimi multimodal, and GLM vision.',
    defaultBaseUrl: 'https://api.fireworks.ai/inference/v1',
    requiresApiKey: true,
    supportsCustomBaseUrl: true,
    docsUrl: 'https://fireworks.ai/account/api-keys',
    models: [
      {
        id: 'accounts/fireworks/models/qwen3-vl-235b-a22b-instruct',
        name: 'Qwen3 VL 235B Instruct',
        capabilities: {
          contextWindow: '128k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'accounts/fireworks/models/qwen3-vl-8b-instruct',
        name: 'Qwen3 VL 8B Instruct',
        capabilities: {
          contextWindow: '128k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: false,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'accounts/fireworks/models/qwen2p5-vl-32b-instruct',
        name: 'Qwen2.5 VL 32B Instruct',
        capabilities: {
          contextWindow: '32k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'accounts/fireworks/models/llama4-scout-instruct-basic',
        name: 'Llama 4 Scout (Vision)',
        capabilities: {
          contextWindow: '1M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'accounts/fireworks/models/llama4-maverick-instruct-basic',
        name: 'Llama 4 Maverick (Vision)',
        capabilities: {
          contextWindow: '1M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'accounts/fireworks/models/kimi-k2p5',
        name: 'Kimi K2.5 (Multimodal)',
        capabilities: {
          contextWindow: '256k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'accounts/fireworks/models/glm-4p5v',
        name: 'GLM-4.5V (Vision)',
        capabilities: {
          contextWindow: '64k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
    ],
  },
  {
    id: 'together-chat',
    name: 'Together AI (Chat & Vision)',
    category: 'ai',
    description: 'Serverless vision inference across Qwen VL, Llama 4, Kimi multimodal, GLM vision, and Gemma vision.',
    defaultBaseUrl: 'https://api.together.xyz/v1',
    requiresApiKey: true,
    supportsCustomBaseUrl: true,
    docsUrl: 'https://api.together.xyz/settings/api-keys',
    models: [
      {
        id: 'Qwen/Qwen3.8-27B',
        name: 'Qwen 3.8 27B (Vision)',
        capabilities: {
          contextWindow: '262k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'Qwen/Qwen2.5-VL-72B-Instruct',
        name: 'Qwen 2.5 VL 72B Instruct',
        capabilities: {
          contextWindow: '32k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'meta-llama/Llama-4-Scout-17B-16E-Instruct',
        name: 'Llama 4 Scout 17B (Vision)',
        capabilities: {
          contextWindow: '1M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: false,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'meta-llama/Llama-4-Maverick-17B-128E-Instruct-FP8',
        name: 'Llama 4 Maverick 17B (Vision)',
        capabilities: {
          contextWindow: '1M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'moonshotai/Kimi-K2.5',
        name: 'Kimi K2.5 (Multimodal)',
        capabilities: {
          contextWindow: '256k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'zai-org/GLM-4.5V',
        name: 'GLM-4.5V (Vision)',
        capabilities: {
          contextWindow: '64k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'google/gemma-4-31B-it',
        name: 'Gemma 4 31B IT (Vision)',
        capabilities: {
          contextWindow: '128k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
    ],
  },
  {
    id: 'huggingface',
    name: 'Hugging Face Inference',
    category: 'ai',
    description: 'Unified Hugging Face Inference Providers router for open multimodal vision models.',
    defaultBaseUrl: 'https://router.huggingface.co/v1',
    requiresApiKey: true,
    supportsCustomBaseUrl: true,
    docsUrl: 'https://huggingface.co/settings/tokens',
    models: [
      {
        id: 'Qwen/Qwen3.8-27B',
        name: 'Qwen 3.8 27B',
        capabilities: {
          contextWindow: '262k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'Qwen/Qwen2.5-VL-3B-Instruct',
        name: 'Qwen 2.5 VL 3B Instruct',
        capabilities: {
          contextWindow: '32k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: false,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'Qwen/Qwen2.5-VL-7B-Instruct',
        name: 'Qwen 2.5 VL 7B Instruct',
        capabilities: {
          contextWindow: '32k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'meta-llama/Llama-4-Scout-17B-16E-Instruct',
        name: 'Llama 4 Scout 17B 16E Instruct',
        capabilities: {
          contextWindow: '128k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'google/gemma-4-31B-it',
        name: 'Gemma 4 31B IT',
        capabilities: {
          contextWindow: '128k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'CohereLabs/aya-vision-32b',
        name: 'Aya Vision 32B (Cohere Labs)',
        capabilities: {
          contextWindow: '32k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: false,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'swiss-ai/Apertus-v1.5-8B',
        name: 'Apertus v1.5 8B (Swiss AI)',
        capabilities: {
          contextWindow: '64k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: false,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
    ],
  },
  {
    id: 'github-models',
    name: 'GitHub Models',
    category: 'ai',
    description: 'Dynamically loads only image-input-capable models currently listed in the GitHub Models catalogue.',
    defaultBaseUrl: 'https://models.github.ai/inference',
    requiresApiKey: true,
    supportsCustomBaseUrl: true,
    docsUrl: 'https://github.com/marketplace/models',
    models: [],
  },
  {
    id: 'nvidia',
    name: 'NVIDIA NIM',
    category: 'ai',
    description: 'GPU-accelerated NVIDIA NIM API for Nemotron VL, Meta Llama 4 Scout, Qwen VL, and Mistral vision models.',
    defaultBaseUrl: 'https://integrate.api.nvidia.com/v1',
    requiresApiKey: true,
    supportsCustomBaseUrl: true,
    docsUrl: 'https://build.nvidia.com/',
    models: [
      {
        id: 'nvidia/nemotron-nano-12b-v2-vl',
        name: 'NVIDIA Nemotron Nano 12B v2 VL',
        capabilities: {
          contextWindow: '128k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'nvidia/llama-3.1-nemotron-nano-vl-8b-v1',
        name: 'NVIDIA Nemotron Nano VL 8B',
        capabilities: {
          contextWindow: '32k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: false,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'nvidia/nvidia-nemotron-3.5-super-vl-120b-a12b',
        name: 'NVIDIA Nemotron 3.5 Super VL 120B',
        capabilities: {
          contextWindow: '256k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'meta/llama-4-scout-17b-16e-instruct',
        name: 'Meta Llama 4 Scout 17B (NIM)',
        capabilities: {
          contextWindow: '1M tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'qwen/qwen3.6-35b-a3b',
        name: 'Qwen 3.6 35B A3B (NIM)',
        capabilities: {
          contextWindow: '128k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'mistralai/mistral-large-4-1t-a52b',
        name: 'Mistral Large 4 (NIM)',
        capabilities: {
          contextWindow: '256k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'mistralai/mistral-medium-3.5-128b',
        name: 'Mistral Medium 3.5 (NIM)',
        capabilities: {
          contextWindow: '128k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
    ],
  },
  {
    id: 'ollama',
    name: 'Ollama (Local & Air-Gapped)',
    category: 'ai',
    description: 'Run completely private vision-capable open-source models locally without internet access.',
    defaultBaseUrl: 'http://localhost:11434',
    requiresApiKey: false,
    supportsCustomBaseUrl: true,
    docsUrl: 'https://ollama.com/',
    models: [
      {
        id: 'qwen3-vl:2b',
        name: 'Qwen 3 VL 2B',
        capabilities: {
          contextWindow: '128k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'qwen3-vl:4b',
        name: 'Qwen 3 VL 4B',
        capabilities: {
          contextWindow: '128k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'qwen3-vl:8b',
        name: 'Qwen 3 VL 8B',
        capabilities: {
          contextWindow: '128k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'qwen3-vl:30b',
        name: 'Qwen 3 VL 30B',
        capabilities: {
          contextWindow: '256k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'qwen3-vl:32b',
        name: 'Qwen 3 VL 32B',
        capabilities: {
          contextWindow: '256k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'qwen2.5vl:3b',
        name: 'Qwen 2.5 VL 3B',
        capabilities: {
          contextWindow: '32k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: false,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'qwen2.5vl:7b',
        name: 'Qwen 2.5 VL 7B',
        capabilities: {
          contextWindow: '32k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'qwen2.5vl:32b',
        name: 'Qwen 2.5 VL 32B',
        capabilities: {
          contextWindow: '32k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'llama4:scout',
        name: 'Llama 4 Scout (Local)',
        capabilities: {
          contextWindow: '128k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'llava',
        name: 'LLaVA (Visual Assistant)',
        capabilities: {
          contextWindow: '32k tokens',
          supportsVision: true,
          supportsTools: false,
          supportsStreaming: true,
          reasoning: false,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'granite3.2-vision',
        name: 'IBM Granite 3.2 Vision',
        capabilities: {
          contextWindow: '128k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: false,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'gemma4',
        name: 'Gemma 4 (Local Vision)',
        capabilities: {
          contextWindow: '128k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
      {
        id: 'mistral-small3.1',
        name: 'Mistral Small 3.1 (Local Vision)',
        capabilities: {
          contextWindow: '128k tokens',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
    ],
  },
  {
    id: 'custom',
    name: 'Custom OpenAI-Compatible Endpoint',
    category: 'ai',
    description: 'Connect any OpenAI-standard endpoint: vLLM, LM Studio, LocalAI, Jan, or LiteLLM proxy.',
    defaultBaseUrl: 'http://localhost:8000/v1',
    requiresApiKey: false,
    supportsCustomBaseUrl: true,
    docsUrl: 'https://github.com/vllm-project/vllm',
    models: [
      {
        id: 'custom-model',
        name: 'Custom Defined Model',
        capabilities: {
          contextWindow: 'Custom',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: true,
          reasoning: true,
          supportsText: true,
          supportsStructuredOutput: true,
        },
      },
    ],
  },

  // ==========================================
  // INTERNET SEARCH PROVIDERS
  // ==========================================
  {
    id: 'brave',
    name: 'Brave Search',
    category: 'search',
    description: 'Independent, privacy-first search index with high freshness and clean markdown extracts.',
    defaultBaseUrl: 'https://api.search.brave.com/res/v1/web/search',
    requiresApiKey: true,
    supportsCustomBaseUrl: false,
    docsUrl: 'https://brave.com/search/api/',
    models: [
      {
        id: 'brave-web',
        name: 'Brave Web Search API',
        capabilities: {
          contextWindow: 'N/A',
          supportsVision: false,
          supportsTools: true,
          supportsStreaming: false,
          reasoning: false,
        },
      },
    ],
  },
  {
    id: 'tavily',
    name: 'Tavily Search',
    category: 'search',
    description: 'AI-native search engine designed specifically for LLM research, summaries, and fact extraction.',
    defaultBaseUrl: 'https://api.tavily.com',
    requiresApiKey: true,
    supportsCustomBaseUrl: false,
    docsUrl: 'https://tavily.com/',
    models: [
      {
        id: 'tavily-search',
        name: 'Tavily Search & Research',
        capabilities: {
          contextWindow: 'N/A',
          supportsVision: false,
          supportsTools: true,
          supportsStreaming: false,
          reasoning: false,
        },
      },
    ],
  },
  {
    id: 'serper',
    name: 'Serper (Google Search)',
    category: 'search',
    description: 'Fast, structured Google Search and Google Images results API.',
    defaultBaseUrl: 'https://google.serper.dev',
    requiresApiKey: true,
    supportsCustomBaseUrl: false,
    docsUrl: 'https://serper.dev/',
    models: [
      {
        id: 'serper-google',
        name: 'Google Search & Images',
        capabilities: {
          contextWindow: 'N/A',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: false,
          reasoning: false,
        },
      },
    ],
  },
  {
    id: 'serpapi',
    name: 'SerpApi',
    category: 'search',
    description: 'Real-time search scraping engine covering Google, Bing, Yahoo, and DuckDuckGo.',
    defaultBaseUrl: 'https://serpapi.com',
    requiresApiKey: true,
    supportsCustomBaseUrl: false,
    docsUrl: 'https://serpapi.com/',
    models: [
      {
        id: 'serpapi-universal',
        name: 'Universal Search Engine',
        capabilities: {
          contextWindow: 'N/A',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: false,
          reasoning: false,
        },
      },
    ],
  },
  {
    id: 'exa',
    name: 'Exa AI Search',
    category: 'search',
    description: 'Neural semantic web search built for AI research, citations, and full-text extraction.',
    defaultBaseUrl: 'https://api.exa.ai',
    requiresApiKey: true,
    supportsCustomBaseUrl: false,
    docsUrl: 'https://dashboard.exa.ai/api-keys',
    models: [
      {
        id: 'exa-search',
        name: 'Exa Neural Search',
        capabilities: {
          contextWindow: 'N/A',
          supportsVision: false,
          supportsTools: true,
          supportsStreaming: false,
          reasoning: false,
        },
      },
    ],
  },
  {
    id: 'jina',
    name: 'Jina Search',
    category: 'search',
    description: 'LLM-ready web search and markdown extraction via s.jina.ai.',
    defaultBaseUrl: 'https://s.jina.ai',
    requiresApiKey: true,
    supportsCustomBaseUrl: false,
    docsUrl: 'https://jina.ai/api-dashboard/key-manager',
    models: [
      {
        id: 'jina-search',
        name: 'Jina Reader Search',
        capabilities: {
          contextWindow: 'N/A',
          supportsVision: false,
          supportsTools: true,
          supportsStreaming: false,
          reasoning: false,
        },
      },
    ],
  },
  {
    id: 'searxng',
    name: 'SearXNG (Self-Hosted Privacy)',
    category: 'search',
    description: 'Open-source metasearch engine combining results from 70+ search services without tracking.',
    defaultBaseUrl: 'http://localhost:8080',
    requiresApiKey: false,
    supportsCustomBaseUrl: true,
    docsUrl: 'https://docs.searxng.org/',
    models: [
      {
        id: 'searxng-local',
        name: 'Local SearXNG Instance',
        capabilities: {
          contextWindow: 'N/A',
          supportsVision: true,
          supportsTools: true,
          supportsStreaming: false,
          reasoning: false,
        },
      },
    ],
  },

  // ==========================================
  // IMAGE GENERATION PROVIDERS
  // ==========================================
  {
    id: 'google-imagen',
    name: 'Google AI Studio (Imagen 3)',
    category: 'image',
    description: "Google's highest quality text-to-image model with photorealism and crisp typography.",
    requiresApiKey: true,
    supportsCustomBaseUrl: false,
    docsUrl: 'https://aistudio.google.com/',
    models: [
      {
        id: 'imagen-3.0-generate-002',
        name: 'Imagen 3 (Photorealistic)',
        capabilities: {
          contextWindow: 'N/A',
          supportsVision: true,
          supportsTools: false,
          supportsStreaming: false,
          reasoning: false,
        },
      },
    ],
  },
  {
    id: 'openai-images',
    name: 'OpenAI Images (GPT Image / DALL-E)',
    category: 'image',
    description: 'High-precision text rendering, diagrams, and photorealistic visuals via OpenAI Images API.',
    defaultBaseUrl: 'https://api.openai.com/v1',
    requiresApiKey: true,
    supportsCustomBaseUrl: true,
    docsUrl: 'https://platform.openai.com/api-keys',
    models: [
      {
        id: 'gpt-image-1',
        name: 'GPT Image 1 (Latest)',
        capabilities: {
          contextWindow: 'N/A',
          supportsVision: true,
          supportsTools: false,
          supportsStreaming: false,
          reasoning: false,
        },
      },
      {
        id: 'dall-e-3',
        name: 'DALL-E 3',
        capabilities: {
          contextWindow: 'N/A',
          supportsVision: true,
          supportsTools: false,
          supportsStreaming: false,
          reasoning: false,
        },
      },
    ],
  },
  {
    id: 'bfl',
    name: 'Black Forest Labs (FLUX)',
    category: 'image',
    description: 'Official FLUX Pro 1.1 and FLUX Dev image generation API from Black Forest Labs.',
    defaultBaseUrl: 'https://api.bfl.ai/v1',
    requiresApiKey: true,
    supportsCustomBaseUrl: false,
    docsUrl: 'https://api.bfl.ai/',
    models: [
      {
        id: 'flux-pro-1.1',
        name: 'FLUX 1.1 Pro',
        capabilities: {
          contextWindow: 'N/A',
          supportsVision: true,
          supportsTools: false,
          supportsStreaming: false,
          reasoning: false,
        },
      },
      {
        id: 'flux-dev',
        name: 'FLUX.1 [dev]',
        capabilities: {
          contextWindow: 'N/A',
          supportsVision: true,
          supportsTools: false,
          supportsStreaming: false,
          reasoning: false,
        },
      },
    ],
  },
  {
    id: 'cloudflare-flux',
    name: 'Cloudflare Workers AI (FLUX)',
    category: 'image',
    description: 'Serverless FLUX.1 Schnell image generation running on Cloudflare global GPU network.',
    defaultBaseUrl: 'https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/run',
    requiresApiKey: true,
    supportsCustomBaseUrl: true,
    docsUrl: 'https://dash.cloudflare.com/',
    models: [
      {
        id: '@cf/black-forest-labs/flux-1-schnell',
        name: 'FLUX.1 Schnell (Fast Edge)',
        capabilities: {
          contextWindow: 'N/A',
          supportsVision: true,
          supportsTools: false,
          supportsStreaming: false,
          reasoning: false,
        },
      },
    ],
  },
  {
    id: 'stability',
    name: 'Stability AI',
    category: 'image',
    description: 'Creators of Stable Diffusion 3.5 Large and SDXL for high-resolution document visuals.',
    defaultBaseUrl: 'https://api.stability.ai/v2beta/stable-image/generate/core',
    requiresApiKey: true,
    supportsCustomBaseUrl: false,
    docsUrl: 'https://platform.stability.ai/',
    models: [
      {
        id: 'sd3.5-large',
        name: 'Stable Diffusion 3.5 Large',
        capabilities: {
          contextWindow: 'N/A',
          supportsVision: true,
          supportsTools: false,
          supportsStreaming: false,
          reasoning: false,
        },
      },
      {
        id: 'sdxl-1.0',
        name: 'SDXL 1.0',
        capabilities: {
          contextWindow: 'N/A',
          supportsVision: true,
          supportsTools: false,
          supportsStreaming: false,
          reasoning: false,
        },
      },
    ],
  },
  {
    id: 'fal',
    name: 'fal.ai',
    category: 'image',
    description: 'Sub-second inference platform for state-of-the-art FLUX.1 and Recraft generation.',
    defaultBaseUrl: 'https://queue.fal.run',
    requiresApiKey: true,
    supportsCustomBaseUrl: false,
    docsUrl: 'https://fal.ai/dashboard/keys',
    models: [
      {
        id: 'fal-ai/flux/dev',
        name: 'FLUX.1 [dev]',
        capabilities: {
          contextWindow: 'N/A',
          supportsVision: true,
          supportsTools: false,
          supportsStreaming: false,
          reasoning: false,
        },
      },
      {
        id: 'fal-ai/recraft-v3',
        name: 'Recraft v3 (Vector & Graphic Art)',
        capabilities: {
          contextWindow: 'N/A',
          supportsVision: true,
          supportsTools: false,
          supportsStreaming: false,
          reasoning: false,
        },
      },
    ],
  },
  {
    id: 'replicate',
    name: 'Replicate',
    category: 'image',
    description: 'Run open-source machine learning models with a cloud API, featuring FLUX and SDXL.',
    defaultBaseUrl: 'https://api.replicate.com/v1',
    requiresApiKey: true,
    supportsCustomBaseUrl: false,
    docsUrl: 'https://replicate.com/account/api-tokens',
    models: [
      {
        id: 'black-forest-labs/flux-1.1-pro',
        name: 'FLUX 1.1 Pro',
        capabilities: {
          contextWindow: 'N/A',
          supportsVision: true,
          supportsTools: false,
          supportsStreaming: false,
          reasoning: false,
        },
      },
      {
        id: 'stability-ai/sdxl',
        name: 'SDXL',
        capabilities: {
          contextWindow: 'N/A',
          supportsVision: true,
          supportsTools: false,
          supportsStreaming: false,
          reasoning: false,
        },
      },
    ],
  },
  {
    id: 'together',
    name: 'Together AI',
    category: 'image',
    description: 'Fast cloud compute for open source image generation and fine-tuned models.',
    defaultBaseUrl: 'https://api.together.xyz/v1',
    requiresApiKey: true,
    supportsCustomBaseUrl: false,
    docsUrl: 'https://api.together.ai/settings/api-keys',
    models: [
      {
        id: 'black-forest-labs/FLUX.1-schnell-Free',
        name: 'FLUX.1 Schnell',
        capabilities: {
          contextWindow: 'N/A',
          supportsVision: true,
          supportsTools: false,
          supportsStreaming: false,
          reasoning: false,
        },
      },
      {
        id: 'stabilityai/stable-diffusion-xl-base-1.0',
        name: 'SDXL Base 1.0',
        capabilities: {
          contextWindow: 'N/A',
          supportsVision: true,
          supportsTools: false,
          supportsStreaming: false,
          reasoning: false,
        },
      },
    ],
  },
];

export const INITIAL_PROVIDER_CONFIGS: Record<ProviderId, ProviderConfig> = {
  // AI
  anthropic: {
    id: 'anthropic',
    name: 'Anthropic Claude',
    category: 'ai',
    enabled: false,
    apiKey: '',
    selectedModel: 'claude-sonnet-5-5',
    status: 'unconfigured',
    isAdded: false,
  },
  openai: {
    id: 'openai',
    name: 'OpenAI',
    category: 'ai',
    enabled: false,
    apiKey: '',
    baseUrl: 'https://api.openai.com/v1',
    selectedModel: 'gpt-4.1',
    status: 'unconfigured',
    isAdded: false,
  },
  gemini: {
    id: 'gemini',
    name: 'Google Gemini',
    category: 'ai',
    enabled: false,
    apiKey: '',
    selectedModel: 'gemini-2.5-flash',
    status: 'unconfigured',
    isAdded: false,
  },
  groq: {
    id: 'groq',
    name: 'Groq',
    category: 'ai',
    enabled: false,
    apiKey: '',
    baseUrl: 'https://api.groq.com/openai/v1',
    selectedModel: 'meta-llama/llama-4-scout-17b-16e-instruct',
    status: 'unconfigured',
    isAdded: false,
  },
  openrouter: {
    id: 'openrouter',
    name: 'OpenRouter',
    category: 'ai',
    enabled: false,
    apiKey: '',
    baseUrl: 'https://openrouter.ai/api/v1',
    selectedModel: 'openai/gpt-4.1',
    status: 'unconfigured',
    isAdded: false,
  },
  cloudflare: {
    id: 'cloudflare',
    name: 'Cloudflare Workers AI',
    category: 'ai',
    enabled: false,
    apiKey: '',
    baseUrl: '',
    selectedModel: '@cf/qwen/qwen3.8-27b',
    status: 'unconfigured',
    isAdded: false,
  },
  huggingface: {
    id: 'huggingface',
    name: 'Hugging Face Inference',
    category: 'ai',
    enabled: false,
    apiKey: '',
    baseUrl: 'https://router.huggingface.co/v1',
    selectedModel: 'Qwen/Qwen3.8-27B',
    status: 'unconfigured',
    isAdded: false,
  },
  'github-models': {
    id: 'github-models',
    name: 'GitHub Models',
    category: 'ai',
    enabled: false,
    apiKey: '',
    baseUrl: 'https://models.github.ai/inference',
    selectedModel: '',
    status: 'unconfigured',
    isAdded: false,
  },
  nvidia: {
    id: 'nvidia',
    name: 'NVIDIA NIM',
    category: 'ai',
    enabled: false,
    apiKey: '',
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    selectedModel: 'nvidia/nemotron-nano-12b-v2-vl',
    status: 'unconfigured',
    isAdded: false,
  },
  ollama: {
    id: 'ollama',
    name: 'Ollama (Local)',
    category: 'ai',
    enabled: false,
    apiKey: '',
    baseUrl: 'http://localhost:11434',
    selectedModel: 'qwen3-vl:8b',
    status: 'unconfigured',
    isAdded: false,
  },
  custom: {
    id: 'custom',
    name: 'Custom Endpoint',
    category: 'ai',
    enabled: false,
    apiKey: '',
    baseUrl: 'http://localhost:8000/v1',
    selectedModel: 'custom-model',
    status: 'unconfigured',
    isAdded: false,
  },
  mistral: {
    id: 'mistral',
    name: 'Mistral AI',
    category: 'ai',
    enabled: false,
    apiKey: '',
    baseUrl: 'https://api.mistral.ai/v1',
    selectedModel: 'mistral-medium-2508',
    status: 'unconfigured',
    isAdded: false,
  },
  xai: {
    id: 'xai',
    name: 'xAI (Grok)',
    category: 'ai',
    enabled: false,
    apiKey: '',
    baseUrl: 'https://api.x.ai/v1',
    selectedModel: 'grok-4',
    status: 'unconfigured',
    isAdded: false,
  },
  fireworks: {
    id: 'fireworks',
    name: 'Fireworks AI',
    category: 'ai',
    enabled: false,
    apiKey: '',
    baseUrl: 'https://api.fireworks.ai/inference/v1',
    selectedModel: 'accounts/fireworks/models/llama4-maverick-instruct-basic',
    status: 'unconfigured',
    isAdded: false,
  },
  'together-chat': {
    id: 'together-chat',
    name: 'Together AI (Chat & Vision)',
    category: 'ai',
    enabled: false,
    apiKey: '',
    baseUrl: 'https://api.together.xyz/v1',
    selectedModel: 'meta-llama/Llama-4-Maverick-17B-128E-Instruct-FP8',
    status: 'unconfigured',
    isAdded: false,
  },

  // Search
  brave: {
    id: 'brave',
    name: 'Brave Search',
    category: 'search',
    enabled: false,
    apiKey: '',
    baseUrl: 'https://api.search.brave.com/res/v1/web/search',
    selectedModel: 'brave-web',
    status: 'unconfigured',
    isAdded: false,
  },
  tavily: {
    id: 'tavily',
    name: 'Tavily Search',
    category: 'search',
    enabled: false,
    apiKey: '',
    baseUrl: 'https://api.tavily.com',
    selectedModel: 'tavily-search',
    status: 'unconfigured',
    isAdded: false,
  },
  serper: {
    id: 'serper',
    name: 'Serper (Google Search)',
    category: 'search',
    enabled: false,
    apiKey: '',
    baseUrl: 'https://google.serper.dev',
    selectedModel: 'serper-google',
    status: 'unconfigured',
    isAdded: false,
  },
  serpapi: {
    id: 'serpapi',
    name: 'SerpApi',
    category: 'search',
    enabled: false,
    apiKey: '',
    baseUrl: 'https://serpapi.com',
    selectedModel: 'serpapi-universal',
    status: 'unconfigured',
    isAdded: false,
  },
  exa: {
    id: 'exa',
    name: 'Exa AI Search',
    category: 'search',
    enabled: false,
    apiKey: '',
    baseUrl: 'https://api.exa.ai',
    selectedModel: 'exa-search',
    status: 'unconfigured',
    isAdded: false,
  },
  jina: {
    id: 'jina',
    name: 'Jina Search',
    category: 'search',
    enabled: false,
    apiKey: '',
    baseUrl: 'https://s.jina.ai',
    selectedModel: 'jina-search',
    status: 'unconfigured',
    isAdded: false,
  },
  searxng: {
    id: 'searxng',
    name: 'SearXNG',
    category: 'search',
    enabled: false,
    apiKey: '',
    baseUrl: 'http://localhost:8080',
    selectedModel: 'searxng-local',
    status: 'unconfigured',
    isAdded: false,
  },

  // Image
  'google-imagen': {
    id: 'google-imagen',
    name: 'Google AI Studio (Imagen 3)',
    category: 'image',
    enabled: false,
    apiKey: '',
    selectedModel: 'imagen-3.0-generate-002',
    status: 'unconfigured',
    isAdded: false,
  },
  'openai-images': {
    id: 'openai-images',
    name: 'OpenAI Images (GPT Image / DALL-E)',
    category: 'image',
    enabled: false,
    apiKey: '',
    baseUrl: 'https://api.openai.com/v1',
    selectedModel: 'gpt-image-1',
    status: 'unconfigured',
    isAdded: false,
  },
  bfl: {
    id: 'bfl',
    name: 'Black Forest Labs (FLUX)',
    category: 'image',
    enabled: false,
    apiKey: '',
    baseUrl: 'https://api.bfl.ai/v1',
    selectedModel: 'flux-pro-1.1',
    status: 'unconfigured',
    isAdded: false,
  },
  'cloudflare-flux': {
    id: 'cloudflare-flux',
    name: 'Cloudflare Workers AI (FLUX)',
    category: 'image',
    enabled: false,
    apiKey: '',
    baseUrl: 'https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/run',
    selectedModel: '@cf/black-forest-labs/flux-1-schnell',
    status: 'unconfigured',
    isAdded: false,
  },
  stability: {
    id: 'stability',
    name: 'Stability AI',
    category: 'image',
    enabled: false,
    apiKey: '',
    baseUrl: 'https://api.stability.ai/v2beta/stable-image/generate/core',
    selectedModel: 'sd3.5-large',
    status: 'unconfigured',
    isAdded: false,
  },
  fal: {
    id: 'fal',
    name: 'fal.ai',
    category: 'image',
    enabled: false,
    apiKey: '',
    baseUrl: 'https://queue.fal.run',
    selectedModel: 'fal-ai/flux/dev',
    status: 'unconfigured',
    isAdded: false,
  },
  replicate: {
    id: 'replicate',
    name: 'Replicate',
    category: 'image',
    enabled: false,
    apiKey: '',
    baseUrl: 'https://api.replicate.com/v1',
    selectedModel: 'black-forest-labs/flux-1.1-pro',
    status: 'unconfigured',
    isAdded: false,
  },
  together: {
    id: 'together',
    name: 'Together AI',
    category: 'image',
    enabled: false,
    apiKey: '',
    baseUrl: 'https://api.together.xyz/v1',
    selectedModel: 'black-forest-labs/FLUX.1-schnell-Free',
    status: 'unconfigured',
    isAdded: false,
  },
};

/**
 * Returns the catalog item for a given provider ID.
 */
export function getProviderCatalogItem(providerId: ProviderId): ProviderCatalogItem | undefined {
  return PROVIDER_CATALOG.find((p) => p.id === providerId);
}

/**
 * Resolves all models available for a provider:
 * Static catalog models + manually entered customModels + dynamically discoveredModels.
 */
export function getProviderModels(providerId: ProviderId, providerConfig?: ProviderConfig): ModelOption[] {
  const catalogItem = getProviderCatalogItem(providerId);
  const catalogModels = catalogItem?.models || [];
  const customModels = providerConfig?.customModels || [];
  const discoveredModels = providerConfig?.discoveredModels || [];

  // For live-catalogue providers, prefer live discovered models when available
  const sourceModels =
    (providerId === 'openrouter' || providerId === 'github-models') && discoveredModels.length > 0
      ? [...discoveredModels, ...customModels]
      : [...catalogModels, ...customModels, ...discoveredModels];

  const seenIds = new Set<string>();
  const combined: ModelOption[] = [];

  for (const m of sourceModels) {
    if (!seenIds.has(m.id)) {
      seenIds.add(m.id);
      combined.push(m);
    }
  }

  return combined;
}

/**
 * Resolves vision-capable chat models strictly for Docium AI conversations.
 * Filters out text-only, embedding-only, and non-vision models.
 */
export function getChatVisionModels(providerId?: ProviderId, providerConfig?: ProviderConfig): ModelOption[] {
  if (providerId) {
    const models = getProviderModels(providerId, providerConfig);
    return models.filter(
      (m) =>
        m.capabilities.supportsVision === true &&
        !m.capabilities.supportsEmbeddings &&
        m.capabilities.supportsText !== false
    );
  }

  const allVisionModels: ModelOption[] = [];
  for (const p of PROVIDER_CATALOG) {
    if (p.category !== 'ai') continue;
    for (const m of p.models) {
      if (
        m.capabilities.supportsVision === true &&
        !m.capabilities.supportsEmbeddings &&
        m.capabilities.supportsText !== false
      ) {
        allVisionModels.push(m);
      }
    }
  }
  return allVisionModels;
}

/**
 * Checks if a specific model supports vision/image input.
 */
export function isVisionCapableModel(
  modelId: string,
  providerId?: ProviderId,
  providerConfig?: ProviderConfig
): boolean {
  const meta = getModelById(modelId, providerId, providerConfig);
  if (meta) {
    return Boolean(meta.capabilities?.supportsVision);
  }
  // Fall back to capability inference
  const inferred = inferModelCapabilities(modelId);
  return inferred.supportsVision;
}

/**
 * Finds a model by ID across catalog, custom, and discovered sets.
 */
export function getModelById(
  modelId: string,
  providerId?: ProviderId,
  providerConfig?: ProviderConfig
): ModelOption | undefined {
  if (providerId) {
    const list = getProviderModels(providerId, providerConfig);
    const found = list.find((m) => m.id === modelId);
    if (found) return found;
  }

  for (const item of PROVIDER_CATALOG) {
    const found = item.models.find((m) => m.id === modelId);
    if (found) return found;
  }

  return undefined;
}

/**
 * Automatically infers reasonable capabilities for dynamically discovered models.
 */
export function inferModelCapabilities(modelId: string, name?: string): ModelCapability {
  const lower = `${modelId} ${name || ''}`.toLowerCase();
  const isEmbedding = lower.includes('embed') || lower.includes('bge-') || lower.includes('e5-');
  const isVision =
    !isEmbedding &&
    !lower.includes('o3-mini') &&
    (lower.includes('vision') ||
      lower.includes('qwen3.8') ||
      lower.includes('qwen3.6') ||
      lower.includes('qwen3.5') ||
      lower.includes('qwen-vl') ||
      lower.includes('qwen2-vl') ||
      lower.includes('qwen2.5-vl') ||
      lower.includes('qwen2.5vl') ||
      lower.includes('qwen3-vl') ||
      lower.includes('qwen2p5-vl') ||
      lower.includes('-vl') ||
      lower.includes('vl-') ||
      lower.includes('nemotron') && lower.includes('vl') ||
      lower.includes('omni') ||
      lower.includes('4o') ||
      lower.includes('gpt-4.1') ||
      lower.includes('gpt-4.5') ||
      lower.includes('gpt-5') ||
      lower.includes('gpt-6') ||
      lower.includes('o4') ||
      /\bo3\b/.test(lower) ||
      lower.includes('gemini') ||
      lower.includes('claude-') ||
      lower.includes('llava') ||
      lower.includes('minicpm-v') ||
      lower.includes('pixtral') ||
      lower.includes('bakllava') ||
      lower.includes('moondream') ||
      lower.includes('internvl') ||
      lower.includes('grok-2-vision') ||
      lower.includes('grok-3') ||
      lower.includes('grok-4') ||
      lower.includes('llama-4') ||
      lower.includes('llama4') ||
      lower.includes('gemma-3') ||
      lower.includes('gemma3') ||
      lower.includes('gemma-4') ||
      lower.includes('gemma4') ||
      lower.includes('kimi-k2') ||
      lower.includes('kimi-k3') ||
      lower.includes('glm-4.5v') ||
      lower.includes('glm-4p5v') ||
      lower.includes('glm-5') ||
      lower.includes('deepseek-v4') ||
      lower.includes('inkling') ||
      lower.includes('aya-vision') ||
      lower.includes('apertus') ||
      lower.includes('ministral') ||
      lower.includes('mistral-large-4') ||
      lower.includes('mistral-large-2512') ||
      lower.includes('mistral-small-3') ||
      lower.includes('mistral-small3') ||
      lower.includes('mistral-small-25') ||
      lower.includes('mistral-medium'));
  const isReasoning =
    lower.includes('r1') ||
    lower.includes('reason') ||
    lower.includes('o1') ||
    lower.includes('o3') ||
    lower.includes('thinking');

  return {
    contextWindow: lower.includes('1m') || lower.includes('2m') ? '1M+ tokens' : lower.includes('128k') ? '128k tokens' : '32k-128k tokens',
    supportsVision: isVision,
    supportsTools: !isEmbedding,
    supportsStreaming: !isEmbedding,
    reasoning: isReasoning,
    supportsText: !isEmbedding,
    supportsEmbeddings: isEmbedding,
    supportsStructuredOutput: !isEmbedding,
  };
}
