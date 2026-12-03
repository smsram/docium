/**
 * DOCIUM Rotating Provider Adapter
 * Wraps base provider adapters with request-local, silent API key rotation.
 * 
 * Rules:
 * 1. Standard providers: parse comma-separated keys, trim whitespace, ignore empty.
 * 2. Cloudflare: 1:1 positional pairing between Account IDs and API Keys.
 * 3. Silent rotation on qualifying errors (401, 403 invalid key, 429 quota exhaustion).
 * 4. Never rotate for non-credential errors (invalid model ID, invalid payload, network failure, 5xx).
 * 5. If partial content has already reached the user, do not restart to prevent duplicate output.
 * 6. Zero secret leakage in errors or logs.
 * 7. Request-local rotation state to avoid credential cross-talk in concurrent requests.
 */

import {
  BaseProviderAdapter,
  NormalizedMessage,
  NormalizedToolDefinition,
  AdapterOptions,
  NormalizedStreamChunk,
} from './base';
import { ProviderId } from '@/lib/types';
import {
  parseCommaSeparatedKeys,
  parseCloudflarePairs,
  orderKeysByAvailability,
  orderCloudflarePairsByAvailability,
  isCredentialError,
  setKeyCooldown,
  setCloudflarePairCooldown,
  maskSecret,
} from '../credentials';

function isTransientConnectionError(msg: string): boolean {
  const lower = (msg || '').toLowerCase();
  return (
    lower.includes('fetch failed') ||
    lower.includes('econnreset') ||
    lower.includes('econnrefused') ||
    lower.includes('etimedout') ||
    lower.includes('enotfound') ||
    lower.includes('network error') ||
    lower.includes('networkerror') ||
    lower.includes('timed out') ||
    lower.includes('timeout') ||
    lower.includes('socket') ||
    lower.includes('terminated') ||
    lower.includes('502 bad gateway') ||
    lower.includes('503 service unavailable') ||
    lower.includes('504 gateway timeout') ||
    lower.includes('failed to connect to')
  );
}

export class RotatingProviderAdapter implements BaseProviderAdapter {
  constructor(public readonly innerAdapter: BaseProviderAdapter) {}

  get providerId(): ProviderId {
    return this.innerAdapter.providerId;
  }

  supportsNativeTools(): boolean {
    return this.innerAdapter.supportsNativeTools();
  }

  supportsVision(): boolean {
    return this.innerAdapter.supportsVision();
  }

  async *generateStream(
    messages: NormalizedMessage[],
    tools: NormalizedToolDefinition[],
    options: AdapterOptions
  ): AsyncIterable<NormalizedStreamChunk> {
    const providerId = this.innerAdapter.providerId;

    // 1. Cloudflare 1:1 Account ID + API Key positional pairing
    if (providerId === 'cloudflare') {
      const { pairs, error: pairError } = parseCloudflarePairs(options.accountId, options.apiKey);
      if (pairError) {
        yield { type: 'error', error: pairError };
        return;
      }
      if (pairs.length === 0) {
        yield {
          type: 'error',
          error: 'Cloudflare Account ID and API Token are required.',
        };
        return;
      }

      const orderedPairs = orderCloudflarePairsByAvailability(pairs, options.preferredPairIndex);

      let lastError = '';
      let hasYieldedVisibleContent = false;
      let hasNoticeActive = false;

      for (let i = 0; i < orderedPairs.length; i++) {
        const pair = orderedPairs[i];
        let streamError: string | null = null;
        let yieldedInThisAttempt = false;
        let netRetries = 0;
        const maxNetRetries = 2;

        while (true) {
          streamError = null;
          yieldedInThisAttempt = false;

          try {
            const stream = this.innerAdapter.generateStream(messages, tools, {
              ...options,
              accountId: pair.accountId,
              apiKey: pair.apiToken,
              fastFailOn429: i < orderedPairs.length - 1,
            });

            for await (const chunk of stream) {
              if (options.signal?.aborted) {
                return;
              }

              if (chunk.type === 'delta' || chunk.type === 'tool_call') {
                if (hasNoticeActive) {
                  hasNoticeActive = false;
                  yield {
                    type: 'connection_status',
                    connectionNotice: { kind: 'recovered', message: '' },
                  };
                }
                hasYieldedVisibleContent = true;
                yieldedInThisAttempt = true;
                options.onCredentialActive?.({
                  providerId: 'cloudflare',
                  index: pairs.findIndex((p) => p.accountId === pair.accountId && p.apiToken === pair.apiToken),
                  accountId: pair.accountId,
                });
                yield chunk;
              } else if (chunk.type === 'error' && chunk.error) {
                streamError = chunk.error;
                break;
              } else {
                if (chunk.type === 'reasoning' && hasNoticeActive) {
                  hasNoticeActive = false;
                  yield {
                    type: 'connection_status',
                    connectionNotice: { kind: 'recovered', message: '' },
                  };
                }
                yield chunk;
              }
            }
          } catch (err: unknown) {
            streamError = err instanceof Error ? err.message : String(err);
          }

          if (
            streamError &&
            !hasYieldedVisibleContent &&
            !yieldedInThisAttempt &&
            isTransientConnectionError(streamError) &&
            netRetries < maxNetRetries &&
            !options.signal?.aborted
          ) {
            netRetries++;
            hasNoticeActive = true;
            yield {
              type: 'connection_status',
              connectionNotice: {
                kind: 'reconnecting',
                message: 'Reconnecting to response...',
                providerId: 'cloudflare',
              },
            };
            await new Promise((r) => setTimeout(r, 900 * netRetries));
            continue;
          }
          break;
        }

        if (!streamError) {
          // Stream completed successfully with this credential
          if (hasNoticeActive) {
            hasNoticeActive = false;
            yield { type: 'connection_status', connectionNotice: { kind: 'recovered', message: '' } };
          }
          options.onCredentialActive?.({
            providerId: 'cloudflare',
            index: pairs.findIndex((p) => p.accountId === pair.accountId && p.apiToken === pair.apiToken),
            accountId: pair.accountId,
          });
          return;
        }

        lastError = streamError;

        // If visible content was already streamed to the user, do not restart
        if (hasYieldedVisibleContent || yieldedInThisAttempt) {
          yield { type: 'error', error: streamError };
          return;
        }

        // Check if qualifying credential error that allows rotation
        const isCred = isCredentialError(undefined, streamError);
        if (isCred && i < orderedPairs.length - 1) {
          const lowerErr = streamError.toLowerCase();
          const isAccountQuota =
            lowerErr.includes('quota') ||
            lowerErr.includes('limit') ||
            lowerErr.includes('neuron') ||
            lowerErr.includes('daily free allocation') ||
            lowerErr.includes('free allocation') ||
            lowerErr.includes('4006') ||
            lowerErr.includes('insufficient') ||
            lowerErr.includes('billing') ||
            lowerErr.includes('credit');
          setCloudflarePairCooldown(pair, isAccountQuota ? 3600 : 120, isAccountQuota);

          const nextPair = orderedPairs[i + 1];
          const nextOrigIdx = pairs.findIndex(
            (p) => p.accountId === nextPair.accountId && p.apiToken === nextPair.apiToken
          );
          const displayNum = nextOrigIdx >= 0 ? nextOrigIdx + 1 : i + 2;
          hasNoticeActive = true;
          yield {
            type: 'connection_status',
            connectionNotice: {
              kind: 'switching_key',
              message: `Switching API key (Pair ${displayNum}/${pairs.length})...`,
              providerId: 'cloudflare',
              keyIndex: displayNum,
              totalKeys: pairs.length,
              isPair: true,
            },
          };

          if (process.env.NODE_ENV !== 'production') {
            console.warn(
              `[Cloudflare] Pair ${i + 1}/${orderedPairs.length} (Account: ${maskSecret(pair.accountId)}, Token: ${maskSecret(pair.apiToken)}) failed with credential/quota error. Rotating silently to pair ${i + 2}...`
            );
          }
          continue; // Rotate to next pair
        }

        // Non-credential error (e.g. 400 Bad Request, payload/image error, invalid model, network failure)
        // Immediately halt without credential rotation and without misleading "All credentials failed" message
        if (!isCred) {
          yield { type: 'error', error: streamError };
          return;
        }

        // Last credential reached and all attempts were genuine credential failures
        const finalMsg = orderedPairs.length > 1
          ? `All ${orderedPairs.length} configured Cloudflare credentials failed authentication/quota checks. ${streamError}`
          : streamError;
        yield { type: 'error', error: finalMsg };
        return;
      }

      yield {
        type: 'error',
        error: `All ${orderedPairs.length} configured Cloudflare credentials failed. Most recent error: ${lastError}`,
      };
      return;
    }

    // 2. Standard Providers (OpenAI, Anthropic, Gemini, Groq, OpenRouter, HuggingFace, etc.)
    const rawKeys = parseCommaSeparatedKeys(options.apiKey);
    if (rawKeys.length === 0) {
      // Fallback for providers that may not require a key (e.g. local Ollama)
      let netRetries = 0;
      const maxNetRetries = 2;
      while (true) {
        let streamError: string | null = null;
        let yieldedVisible = false;
        try {
          for await (const chunk of this.innerAdapter.generateStream(messages, tools, options)) {
            if (options.signal?.aborted) return;
            if (chunk.type === 'delta' || chunk.type === 'tool_call') {
              yieldedVisible = true;
              yield chunk;
            } else if (chunk.type === 'error' && chunk.error) {
              streamError = chunk.error;
              break;
            } else {
              yield chunk;
            }
          }
        } catch (err: unknown) {
          streamError = err instanceof Error ? err.message : String(err);
        }
        if (!streamError) return;
        if (!yieldedVisible && isTransientConnectionError(streamError) && netRetries < maxNetRetries && !options.signal?.aborted) {
          netRetries++;
          yield {
            type: 'connection_status',
            connectionNotice: { kind: 'reconnecting', message: 'Reconnecting to response...', providerId },
          };
          await new Promise((r) => setTimeout(r, 900 * netRetries));
          continue;
        }
        yield { type: 'error', error: streamError };
        return;
      }
    }

    const orderedKeys = orderKeysByAvailability(providerId, rawKeys);
    let lastError = '';
    let hasYieldedVisibleContent = false;
    let hasNoticeActive = false;

    for (let i = 0; i < orderedKeys.length; i++) {
      const activeKey = orderedKeys[i];
      let streamError: string | null = null;
      let yieldedInThisAttempt = false;
      let netRetries = 0;
      const maxNetRetries = 2;

      while (true) {
        streamError = null;
        yieldedInThisAttempt = false;
        try {
          const stream = this.innerAdapter.generateStream(messages, tools, {
            ...options,
            apiKey: activeKey,
          });

          for await (const chunk of stream) {
            if (options.signal?.aborted) {
              return;
            }

            if (chunk.type === 'delta' || chunk.type === 'tool_call') {
              if (hasNoticeActive) {
                hasNoticeActive = false;
                yield { type: 'connection_status', connectionNotice: { kind: 'recovered', message: '' } };
              }
              hasYieldedVisibleContent = true;
              yieldedInThisAttempt = true;
              yield chunk;
            } else if (chunk.type === 'error' && chunk.error) {
              streamError = chunk.error;
              break;
            } else {
              if (chunk.type === 'reasoning' && hasNoticeActive) {
                hasNoticeActive = false;
                yield { type: 'connection_status', connectionNotice: { kind: 'recovered', message: '' } };
              }
              yield chunk;
            }
          }
        } catch (err: unknown) {
          streamError = err instanceof Error ? err.message : String(err);
        }

        if (
          streamError &&
          !hasYieldedVisibleContent &&
          !yieldedInThisAttempt &&
          isTransientConnectionError(streamError) &&
          netRetries < maxNetRetries &&
          !options.signal?.aborted
        ) {
          netRetries++;
          hasNoticeActive = true;
          yield {
            type: 'connection_status',
            connectionNotice: {
              kind: 'reconnecting',
              message: 'Reconnecting to response...',
              providerId,
            },
          };
          await new Promise((r) => setTimeout(r, 900 * netRetries));
          continue;
        }
        break;
      }

      if (!streamError) {
        if (hasNoticeActive) {
          hasNoticeActive = false;
          yield { type: 'connection_status', connectionNotice: { kind: 'recovered', message: '' } };
        }
        // Stream completed successfully with this key
        options.onCredentialActive?.({
          providerId,
          index: rawKeys.indexOf(activeKey),
        });
        return;
      }

      lastError = streamError;

      // If visible content was already streamed to the user, do not restart
      if (hasYieldedVisibleContent || yieldedInThisAttempt) {
        yield { type: 'error', error: streamError };
        return;
      }

      // Check if qualifying credential error that allows rotation
      const isCred = isCredentialError(undefined, streamError);
      if (isCred && i < orderedKeys.length - 1) {
        const lowerErr = streamError.toLowerCase();
        const isHardQuota =
          lowerErr.includes('quota') ||
          lowerErr.includes('daily') ||
          lowerErr.includes('credit') ||
          lowerErr.includes('billing') ||
          lowerErr.includes('insufficient') ||
          lowerErr.includes('exhaust');
        setKeyCooldown(providerId, activeKey, isHardQuota ? 1800 : 60);

        const nextKey = orderedKeys[i + 1];
        const nextOrigIdx = rawKeys.indexOf(nextKey);
        const displayNum = nextOrigIdx >= 0 ? nextOrigIdx + 1 : i + 2;
        hasNoticeActive = true;
        yield {
          type: 'connection_status',
          connectionNotice: {
            kind: 'switching_key',
            message: `Switching API key (Key ${displayNum}/${rawKeys.length})...`,
            providerId,
            keyIndex: displayNum,
            totalKeys: rawKeys.length,
            isPair: false,
          },
        };
        if (process.env.NODE_ENV !== 'production') {
          console.warn(
            `[${providerId}] Key ${i + 1}/${orderedKeys.length} (${maskSecret(activeKey)}) failed with auth/quota error. Rotating silently to key ${i + 2}...`
          );
        }
        continue; // Rotate to next key
      }

      // Non-credential error: halt immediately without misleading "All keys failed" message
      if (!isCred) {
        yield { type: 'error', error: streamError };
        return;
      }

      const finalMsg = orderedKeys.length > 1
        ? `All ${orderedKeys.length} configured API keys for ${providerId} failed authentication/quota checks. ${streamError}`
        : streamError;
      yield { type: 'error', error: finalMsg };
      return;
    }

    yield {
      type: 'error',
      error: `All ${orderedKeys.length} configured API keys for ${providerId} failed. Most recent error: ${lastError}`,
    };
  }
}

