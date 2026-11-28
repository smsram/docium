/**
 * Universal Context Window Budgeting, Message Compaction & Overflow Recovery
 * Works across all AI providers & models (Cloudflare, OpenAI, Anthropic, Gemini,
 * Groq, Mistral, DeepSeek, OpenRouter, Cohere, HuggingFace, Ollama, Custom).
 */

import { ProviderId } from '@/lib/types';
import { NormalizedMessage, NormalizedToolDefinition } from './adapters/base';
import { getModelById } from './providers';

export interface ParsedContextLengthError {
  isContextError: boolean;
  contextLimit?: number;
  inputTokens?: number;
  requestedOutputTokens?: number;
}

/**
 * Resolves a numeric context-window limit (in tokens) from provider catalog metadata
 * or model identifier patterns, falling back to a conservative safe limit.
 */
export function resolveModelContextLimit(
  modelId: string,
  providerId?: ProviderId
): number {
  const meta = modelId ? getModelById(modelId, providerId) : undefined;
  const rawWindow = meta?.capabilities?.contextWindow || '';

  const m = rawWindow.match(/(\d+(?:\.\d+)?)\s*(k|m)\b/i);
  if (m) {
    const num = parseFloat(m[1]);
    const unit = m[2].toLowerCase();
    if (Number.isFinite(num) && num > 0) {
      if (unit === 'm') return Math.round(num * 1_000_000);
      // Treat 256k / 262k / 128k / 200k cleanly
      if (Math.round(num) === 262) return 262_144;
      if (Math.round(num) === 131) return 131_072;
      return Math.round(num * 1000);
    }
  }

  const lower = (modelId || '').toLowerCase();
  if (lower.includes('gemini-2.') || lower.includes('gemini-1.5')) return 1_000_000;
  if (lower.includes('claude')) return 200_000;
  if (lower.includes('qwen3.8') || lower.includes('qwen3') || lower.includes('qwen-2.5')) return 262_144;
  if (lower.includes('gpt-4o') || lower.includes('gpt-4.1') || lower.includes('gpt-5') || lower.includes('o1') || lower.includes('o3') || lower.includes('o4')) return 128_000;
  if (lower.includes('llama-3.3') || lower.includes('llama-3.1') || lower.includes('llama-4')) return 128_000;
  if (lower.includes('deepseek')) return 64_000;
  if (lower.includes('mistral') || lower.includes('mixtral')) return 32_768;

  // Conservative fallback for custom/unknown open models (Ollama, local endpoints, etc.)
  return providerId === 'ollama' || providerId === 'custom' ? 32_768 : 64_000;
}

/**
 * Estimates token count conservatively for NormalizedMessages + Tool schemas.
 */
export function estimateMessageTokens(
  messages: NormalizedMessage[],
  tools: NormalizedToolDefinition[] = []
): number {
  let total = 0;

  for (const m of messages) {
    total += 8; // role / framing overhead
    if (m.content) {
      total += Math.ceil(m.content.length / 3.2);
    }
    if (m.toolCalls && m.toolCalls.length > 0) {
      total += Math.ceil(JSON.stringify(m.toolCalls).length / 3.2);
    }
    if (m.images && m.images.length > 0) {
      // Base conservative multimodal vision tile budget per attached image
      total += m.images.length * 2500;
    }
  }

  if (tools.length > 0) {
    total += Math.ceil(JSON.stringify(tools).length / 3.2);
  }

  return total;
}

/**
 * Detects context-length / max-tokens / prompt-too-long HTTP 400/413/422 errors
 * across all providers and extracts exact token figures when reported.
 */
export function parseContextLengthError(errorText: string): ParsedContextLengthError {
  if (!errorText) return { isContextError: false };
  const lower = errorText.toLowerCase();

  const isContextPattern =
    lower.includes('maximum context length') ||
    lower.includes('context length') ||
    lower.includes('context_length_exceeded') ||
    lower.includes('context window') ||
    lower.includes('prompt is too long') ||
    lower.includes('prompt contains at least') ||
    lower.includes('reduce the length of the input') ||
    lower.includes('reduce the length of the messages') ||
    lower.includes('exceeds the maximum number of tokens') ||
    lower.includes('input_tokens') && lower.includes('tokens') ||
    lower.includes('max_tokens') && (lower.includes('exceed') || lower.includes('too large') || lower.includes('reduce')) ||
    lower.includes('too many tokens') ||
    lower.includes('token limit exceeded') ||
    lower.includes('tokens_limit_reached') ||
    lower.includes('input length and max_tokens exceed') ||
    lower.includes('payload too large') ||
    lower.includes('(413)');

  if (!isContextPattern) {
    return { isContextError: false };
  }

  let contextLimit: number | undefined;
  let inputTokens: number | undefined;
  let requestedOutputTokens: number | undefined;

  // Cloudflare / vLLM / OpenAI pattern:
  // "maximum context length is 262144 tokens. However, you requested 8192 output tokens and your prompt contains at least 253953 input tokens"
  const cfMaxMatch = errorText.match(/maximum context length(?:\s+is)?\s*[:\s]+(\d[\d,]*)\s*tokens/i);
  if (cfMaxMatch) contextLimit = parseInt(cfMaxMatch[1].replace(/,/g, ''), 10);

  const cfOutMatch = errorText.match(/requested\s+(\d[\d,]*)\s*output\s*tokens/i);
  if (cfOutMatch) requestedOutputTokens = parseInt(cfOutMatch[1].replace(/,/g, ''), 10);

  const cfInMatch = errorText.match(/contains(?:\s+at\s+least)?\s*(\d[\d,]*)\s*input\s*tokens/i);
  if (cfInMatch) inputTokens = parseInt(cfInMatch[1].replace(/,/g, ''), 10);

  // OpenAI messages resulted in X tokens
  if (!inputTokens) {
    const oaiInMatch = errorText.match(/messages\s+resulted\s+in\s+(\d[\d,]*)\s*tokens/i);
    if (oaiInMatch) inputTokens = parseInt(oaiInMatch[1].replace(/,/g, ''), 10);
  }

  // Anthropic pattern: "prompt is too long: 215432 tokens > 200000 maximum"
  if (!inputTokens || !contextLimit) {
    const antMatch = errorText.match(/(\d[\d,]*)\s*tokens\s*>\s*(\d[\d,]*)\s*maximum/i);
    if (antMatch) {
      inputTokens = inputTokens || parseInt(antMatch[1].replace(/,/g, ''), 10);
      contextLimit = contextLimit || parseInt(antMatch[2].replace(/,/g, ''), 10);
    }
  }

  // Anthropic + max_tokens pattern: "198000 + 4096 > 200000"
  if (!inputTokens || !contextLimit) {
    const sumMatch = errorText.match(/(\d[\d,]*)\s*\+\s*(\d[\d,]*)\s*>\s*(\d[\d,]*)/);
    if (sumMatch) {
      inputTokens = inputTokens || parseInt(sumMatch[1].replace(/,/g, ''), 10);
      requestedOutputTokens = requestedOutputTokens || parseInt(sumMatch[2].replace(/,/g, ''), 10);
      contextLimit = contextLimit || parseInt(sumMatch[3].replace(/,/g, ''), 10);
    }
  }

  // Gemini pattern: "input token count (1050000) exceeds the maximum number of tokens allowed (1048576)"
  if (!inputTokens || !contextLimit) {
    const gemMatch = errorText.match(/token count\s*\((\d[\d,]*)\)[^)]*maximum[^(]*\((\d[\d,]*)\)/i);
    if (gemMatch) {
      inputTokens = inputTokens || parseInt(gemMatch[1].replace(/,/g, ''), 10);
      contextLimit = contextLimit || parseInt(gemMatch[2].replace(/,/g, ''), 10);
    }
  }

  return {
    isContextError: true,
    contextLimit: contextLimit && Number.isFinite(contextLimit) ? contextLimit : undefined,
    inputTokens: inputTokens && Number.isFinite(inputTokens) ? inputTokens : undefined,
    requestedOutputTokens:
      requestedOutputTokens && Number.isFinite(requestedOutputTokens) ? requestedOutputTokens : undefined,
  };
}

function truncateMiddleWithNotice(text: string, maxChars: number, label = 'content'): string {
  if (!text || text.length <= maxChars) return text;
  if (maxChars <= 200) return text.slice(0, maxChars);
  const headChars = Math.floor(maxChars * 0.65);
  const tailChars = Math.floor(maxChars * 0.25);
  const omitted = text.length - headChars - tailChars;
  return `${text.slice(0, headChars)}\n\n...[${omitted} chars of ${label} omitted to fit model context limit]...\n\n${text.slice(-tailChars)}`;
}

export interface FitBudgetOptions {
  contextLimit: number;
  preferredMaxTokens?: number;
  /** Higher levels (1, 2, 3...) apply progressively stronger pruning after a provider overflow rejection */
  compactionLevel?: number;
  /** Optional observed server input token count from last error to scale down more accurately */
  observedOverflowInputTokens?: number;
  hasExtraTurnsInRound?: boolean;
}

export interface FitBudgetResult {
  messages: NormalizedMessage[];
  maxTokens: number;
  estimatedInputTokens: number;
  wasCompacted: boolean;
}

/**
 * Fits messages and output `maxTokens` safely within the target model's context window,
 * pruning oversized tool outputs, old history, bulky system evidence, and redundant images
 * while preserving the system directives, task ledger, and active user request.
 */
export function fitMessagesToTokenBudget(
  rawMessages: NormalizedMessage[],
  tools: NormalizedToolDefinition[],
  options: FitBudgetOptions
): FitBudgetResult {
  const contextLimit = Math.max(4096, options.contextLimit || 64_000);
  const level = Math.max(0, options.compactionLevel || 0);

  // Desired output token allocation scaled by context size and compaction level
  const basePreferredOut = options.preferredMaxTokens ?? (contextLimit >= 65_536 ? 8192 : 4096);
  const levelMaxOut =
    level === 0
      ? basePreferredOut
      : level === 1
      ? Math.min(basePreferredOut, 4096)
      : Math.min(basePreferredOut, 2048);

  const safetyReserve = level === 0 ? Math.min(2048, Math.floor(contextLimit * 0.04)) : Math.min(4096, Math.floor(contextLimit * 0.08));
  let maxInputBudget = Math.max(1500, Math.floor(contextLimit * (level >= 2 ? 0.68 : level === 1 ? 0.8 : 0.88)) - levelMaxOut - safetyReserve);

  // If the server literally told us how many input tokens we actually sent (e.g. 253,953 vs limit 262,144),
  // compute our local-char-to-remote-token scale factor so compaction trims enough chars for real!
  const rawEstimate = estimateMessageTokens(rawMessages, tools);
  if (options.observedOverflowInputTokens && options.observedOverflowInputTokens > rawEstimate) {
    const scaleFactor = rawEstimate / options.observedOverflowInputTokens;
    maxInputBudget = Math.max(1500, Math.floor(maxInputBudget * Math.max(0.35, scaleFactor)));
  }

  let working: NormalizedMessage[] = rawMessages.map((m) => ({
    ...m,
    images: m.images ? [...m.images] : undefined,
    toolCalls: m.toolCalls ? [...m.toolCalls] : undefined,
  }));
  let wasCompacted = false;

  // Step 0: Always cap individual huge tool results & single-message anomalies cleanly
  const perToolCap =
    level === 0 ? 18_000 : level === 1 ? 7_500 : level === 2 ? 3_000 : 1_200;
  working = working.map((m) => {
    if (m.role === 'tool' && m.content && m.content.length > perToolCap) {
      wasCompacted = true;
      return { ...m, content: truncateMiddleWithNotice(m.content, perToolCap, 'tool output') };
    }
    return m;
  });

  // Step 1: Compact older tool messages (beyond last 4 messages)
  const recentCutoff = Math.max(1, working.length - 4);
  const oldToolCap = level === 0 ? 900 : level === 1 ? 450 : 220;
  working = working.map((m, idx) => {
    if (idx < recentCutoff && m.role === 'tool' && m.content && m.content.length > oldToolCap) {
      wasCompacted = true;
      return { ...m, content: truncateMiddleWithNotice(m.content, oldToolCap, 'earlier tool output') };
    }
    return m;
  });

  // Step 2: Strip images from non-latest user messages (and all images at level >= 2 if still over budget)
  const lastUserIdx = (() => {
    for (let i = working.length - 1; i >= 0; i--) {
      if (working[i].role === 'user') return i;
    }
    return -1;
  })();

  working = working.map((m, idx) => {
    if (m.images && m.images.length > 0 && idx !== lastUserIdx) {
      wasCompacted = true;
      return { ...m, images: undefined };
    }
    return m;
  });

  if (estimateMessageTokens(working, tools) <= maxInputBudget && level === 0) {
    const est = estimateMessageTokens(working, tools);
    const headroom = Math.max(1024, contextLimit - est - 512);
    return {
      messages: working,
      maxTokens: Math.max(1024, Math.min(levelMaxOut, headroom)),
      estimatedInputTokens: est,
      wasCompacted,
    };
  }

  // Step 3: Drop oldest historical turns cleanly (keep index 0 system, keep latest user turn + any subsequent tool round messages)
  const preserveFromIdx = Math.max(1, lastUserIdx !== -1 ? lastUserIdx : working.length - 2);
  while (estimateMessageTokens(working, tools) > maxInputBudget && preserveFromIdx > 1 && working.length > 2) {
    // Drop the oldest non-system message before preserveFromIdx
    // If removing an assistant with toolCalls, also remove immediately following tool replies to keep valid tool_call/tool pairing!
    const victim = working[1];
    if (victim.role === 'assistant' && victim.toolCalls && victim.toolCalls.length > 0) {
      let removeCount = 1;
      while (1 + removeCount < preserveFromIdx && working[1 + removeCount]?.role === 'tool') {
        removeCount++;
      }
      working.splice(1, removeCount);
    } else {
      working.splice(1, 1);
    }
    wasCompacted = true;
    // Update lastUserIdx tracker cleanly
    if (working.length <= 2) break;
  }

  // Step 4: If STILL over budget, compact system prompt evidence/scratchpad sections while keeping core instructions
  if (estimateMessageTokens(working, tools) > maxInputBudget && working[0]?.role === 'system') {
    const sysBudgetChars = Math.max(3000, Math.floor(maxInputBudget * 0.45 * 3.2));
    if (working[0].content.length > sysBudgetChars) {
      wasCompacted = true;
      working[0] = {
        ...working[0],
        content: truncateMiddleWithNotice(working[0].content, sysBudgetChars, 'system/source context'),
      };
    }
  }

  // Step 5: If STILL over budget (e.g. a gigantic pasted prompt or huge current-round tool output),
  // proportionally shrink all non-system messages and trim images if needed
  if (estimateMessageTokens(working, tools) > maxInputBudget && level >= 2) {
    for (let i = 1; i < working.length; i++) {
      if (working[i].images && working[i].images!.length > 0) {
        working[i] = { ...working[i], images: undefined };
        wasCompacted = true;
      }
    }
  }

  let guard = 0;
  while (estimateMessageTokens(working, tools) > maxInputBudget && guard < 4) {
    guard++;
    const currentEst = estimateMessageTokens(working, tools);
    const ratio = Math.max(0.25, (maxInputBudget / Math.max(1, currentEst)) * 0.88);
    working = working.map((m, idx) => {
      const minKeep = idx === 0 ? 1800 : 800;
      if (!m.content || m.content.length <= minKeep) return m;
      const targetLen = Math.max(minKeep, Math.floor(m.content.length * ratio));
      if (targetLen < m.content.length) {
        wasCompacted = true;
        return {
          ...m,
          content: truncateMiddleWithNotice(m.content, targetLen, idx === 0 ? 'context' : 'prompt/tool content'),
        };
      }
      return m;
    });
  }

  const finalEst = estimateMessageTokens(working, tools);
  const finalHeadroom = Math.max(512, contextLimit - finalEst - 512);
  const adjustedMaxTokens = Math.max(512, Math.min(levelMaxOut, finalHeadroom));

  return {
    messages: working,
    maxTokens: adjustedMaxTokens,
    estimatedInputTokens: finalEst,
    wasCompacted,
  };
}

