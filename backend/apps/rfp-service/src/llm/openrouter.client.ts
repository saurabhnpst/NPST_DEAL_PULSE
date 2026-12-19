import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LlmJsonClient, LlmJsonRequest, LlmJsonResult } from './llm-json.client';
import {
  LlmError,
  LlmInvalidResponseError,
  LlmNotConfiguredError,
  LlmRejectedError,
  LlmUnavailableError,
} from './llm.errors';
import { OpenRouterConfig } from './openrouter.config';

/** 408 timeout, 409 conflict, 425 too early, 429 rate limit, and provider 5xx are worth retrying. */
const RETRYABLE_STATUS = new Set([408, 409, 425, 429, 500, 502, 503, 504]);
const BASE_BACKOFF_MS = 1_000;
/** Upper bound for rate-limit waits so retries stay predictable (no unbounded sleep). */
export const MAX_RATE_LIMIT_WAIT_MS = 120_000;

/**
 * Parses OpenRouter rate-limit hints without reading the response body (no secrets).
 * Retry-After is seconds; X-RateLimit-Reset is Unix time in milliseconds per OpenRouter docs.
 */
export function rateLimitRetryDelayMs(response: Response, nowMs = Date.now()): number | null {
  const getHeader = response.headers?.get?.bind(response.headers);
  if (!getHeader) return null;
  const retryAfter = getHeader('Retry-After');
  if (retryAfter != null && retryAfter.trim() !== '') {
    const sec = Number(retryAfter.trim());
    if (Number.isFinite(sec) && sec >= 0) {
      return Math.min(sec * 1_000, MAX_RATE_LIMIT_WAIT_MS);
    }
  }
  const reset = getHeader('X-RateLimit-Reset');
  if (reset != null && reset.trim() !== '') {
    const resetMs = Number(reset.trim());
    if (Number.isFinite(resetMs) && resetMs > nowMs) {
      return Math.min(resetMs - nowMs, MAX_RATE_LIMIT_WAIT_MS);
    }
  }
  return null;
}

function nextRetryDelayMs(headerMs: number | undefined, exponentialMs: number): number {
  if (headerMs != null && Number.isFinite(headerMs) && headerMs >= 0) {
    return Math.min(headerMs, MAX_RATE_LIMIT_WAIT_MS);
  }
  return exponentialMs;
}

type Sleep = (ms: number) => Promise<void>;
const defaultSleep: Sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Removes a ```json ... ``` wrapper some models add despite the JSON instruction. */
export function stripCodeFence(text: string): string {
  const fenced = /^\s*```(?:json)?\s*([\s\S]*?)\s*```\s*$/i.exec(text);
  return fenced ? fenced[1] : text.trim();
}

/** Reads `choices[0].message.content` and `model` from an OpenAI-compatible chat response. */
export function readChatContent(body: unknown): { content: string; model: string | null } {
  const root = body as { choices?: unknown; model?: unknown } | null;
  const choices = Array.isArray(root?.choices) ? root?.choices : [];
  const message = (choices[0] as { message?: { content?: unknown } } | undefined)?.message;
  if (typeof message?.content !== 'string' || message.content.trim() === '') {
    throw new LlmInvalidResponseError('empty completion');
  }
  return { content: message.content, model: typeof root?.model === 'string' ? root.model : null };
}

/**
 * OpenRouter chat-completions client (backend only). Asks for a JSON object,
 * retries transient failures with exponential backoff, and never logs the API
 * key, prompts or completions: only status codes, attempt numbers and timings.
 */
@Injectable()
export class OpenRouterClient extends LlmJsonClient {
  private readonly logger = new Logger(OpenRouterClient.name);
  private readonly config: OpenRouterConfig;

  constructor(configService: ConfigService, private readonly sleep: Sleep = defaultSleep) {
    super();
    this.config = configService.getOrThrow<OpenRouterConfig>('openRouter');
    if (this.credentialsPresent() && !this.llmCallsAllowed()) {
      if (this.config.production) {
        this.logger.warn(
          'OpenRouter credentials are set but OPENROUTER_PRIVACY_REVIEWED is not true: AI stays OFF in production',
        );
      } else if (!this.config.syntheticE2eEnabled) {
        this.logger.warn(
          'OpenRouter credentials are set but OPENROUTER_SYNTHETIC_E2E_ENABLED is not true: AI stays OFF (local synthetic E2E only)',
        );
      }
    }
  }

  isConfigured(): boolean {
    return this.credentialsPresent() && this.llmCallsAllowed();
  }

  private credentialsPresent(): boolean {
    return Boolean(this.config.apiKey && this.config.model);
  }

  /** Production: privacy review only. Non-production: explicit synthetic E2E opt-in only. */
  private llmCallsAllowed(): boolean {
    if (!this.credentialsPresent()) return false;
    if (this.config.production) return this.config.privacyReviewed;
    return this.config.syntheticE2eEnabled;
  }

  modelId(): string | null {
    return this.isConfigured() ? this.config.model ?? null : null;
  }

  async completeJson(request: LlmJsonRequest): Promise<LlmJsonResult> {
    if (!this.isConfigured()) throw new LlmNotConfiguredError();
    const body = JSON.stringify(this.buildBody(request));
    let lastError: LlmError = new LlmUnavailableError('no attempt made');
    let rateLimitHintMs: number | undefined;
    for (let attempt = 0; attempt <= this.config.maxRetries; attempt++) {
      if (attempt > 0) {
        const exponential = BASE_BACKOFF_MS * 2 ** (attempt - 1);
        await this.sleep(nextRetryDelayMs(rateLimitHintMs, exponential));
        rateLimitHintMs = undefined;
      }
      try {
        return await this.attempt(body, attempt + 1);
      } catch (error) {
        if (!(error instanceof LlmUnavailableError)) throw error;
        lastError = error;
        rateLimitHintMs = error.retryAfterMs;
      }
    }
    throw lastError;
  }

  private buildBody(request: LlmJsonRequest): Record<string, unknown> {
    return {
      model: this.config.model,
      temperature: 0,
      max_tokens: request.maxTokens ?? 4_000,
      response_format: { type: 'json_object' },
      provider: {
        data_collection: this.config.dataCollection,
        ...(this.config.zeroDataRetention ? { zdr: true } : {}),
      },
      messages: [
        { role: 'system', content: request.system },
        { role: 'user', content: request.user },
      ],
    };
  }

  private async attempt(body: string, attemptNo: number): Promise<LlmJsonResult> {
    const started = Date.now();
    const response = await this.post(body);
    this.logger.log(`OpenRouter attempt=${attemptNo} status=${response.status} ms=${Date.now() - started}`);
    if (!response.ok) {
      if (RETRYABLE_STATUS.has(response.status)) {
        const hint = response.status === 429 || response.status === 503 ? rateLimitRetryDelayMs(response) : null;
        throw new LlmUnavailableError(
          `HTTP ${response.status}`,
          hint ?? undefined,
        );
      }
      throw new LlmRejectedError(response.status);
    }
    const parsed: unknown = await response.json().catch(() => null);
    const { content, model } = readChatContent(parsed);
    try {
      return { data: JSON.parse(stripCodeFence(content)) as unknown, model: model ?? this.config.model ?? 'unknown' };
    } catch {
      throw new LlmInvalidResponseError('completion is not JSON');
    }
  }

  private async post(body: string): Promise<Response> {
    try {
      const headers: Record<string, string> = {
        Authorization: `Bearer ${this.config.apiKey}`,
        'Content-Type': 'application/json',
      };
      if (this.config.httpReferer) headers['HTTP-Referer'] = this.config.httpReferer;
      if (this.config.xTitle) headers['X-Title'] = this.config.xTitle;
      return await fetch(`${this.config.baseUrl}/chat/completions`, {
        method: 'POST',
        headers,
        body,
        signal: AbortSignal.timeout(this.config.timeoutMs),
      });
    } catch (error) {
      const name = error instanceof Error ? error.name : 'Error';
      const reason = name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'network error';
      this.logger.warn(`OpenRouter request failed (${reason})`);
      throw new LlmUnavailableError(reason);
    }
  }
}
