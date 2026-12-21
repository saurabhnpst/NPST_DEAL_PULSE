import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LlmJsonResult, LlmJsonSchema, LlmProviderClient, LlmProviderRequest, LlmUsage } from './llm-json.client';
import {
  LlmInvalidResponseError,
  LlmNotConfiguredError,
  LlmRateLimitedError,
  LlmRejectedError,
  LlmUnavailableError,
} from './llm.errors';
import { defaultSleep, fetchFailure, Sleep, withRetries } from './llm-retry';
import { OpenRouterConfig } from './openrouter.config';

/** 408 timeout, 409 conflict, 425 too early and provider 5xx are worth retrying (429 is handled apart). */
const RETRYABLE_STATUS = new Set([408, 409, 425, 500, 502, 503, 504]);
/** OpenRouter accepts at most this many models in one request. */
const MAX_MODELS = 3;
const FREE_MODEL = /^[^\s:]+\/[^\s:]+:free$/;

type HeaderReader = (name: string) => string | null;

/** Retry-After is seconds; X-RateLimit-Reset is Unix time in milliseconds per OpenRouter docs. */
export function rateLimitRetryDelayMs(header: HeaderReader, nowMs = Date.now()): number | undefined {
  const retryAfter = header('Retry-After')?.trim();
  const seconds = retryAfter ? Number(retryAfter) : Number.NaN;
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1_000;
  const reset = header('X-RateLimit-Reset')?.trim();
  const resetMs = reset ? Number(reset) : Number.NaN;
  return Number.isFinite(resetMs) && resetMs > nowMs ? resetMs - nowMs : undefined;
}

/** Removes a ```json ... ``` wrapper some models add despite the JSON instruction. */
export function stripCodeFence(text: string): string {
  const fenced = /^\s*```(?:json)?\s*([\s\S]*?)\s*```\s*$/i.exec(text);
  return fenced ? fenced[1] : text.trim();
}

export function parseJsonAnswer(content: unknown): unknown {
  if (typeof content !== 'string' || content.trim() === '') throw new LlmInvalidResponseError('empty completion');
  try {
    return JSON.parse(stripCodeFence(content)) as unknown;
  } catch {
    throw new LlmInvalidResponseError('completion is not JSON');
  }
}

interface ChatBody {
  model?: unknown;
  choices?: Array<{ finish_reason?: unknown; message?: { content?: unknown; tool_calls?: Array<{ function?: { arguments?: unknown } } | undefined> } } | undefined>;
  usage?: { prompt_tokens?: unknown; completion_tokens?: unknown; cost?: unknown };
  error?: { code?: unknown; metadata?: { headers?: Record<string, unknown> } };
}

const count = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0);

function readUsage(body: ChatBody): LlmUsage | null {
  if (!body.usage) return null;
  return {
    promptTokens: Math.round(count(body.usage.prompt_tokens)),
    completionTokens: Math.round(count(body.usage.completion_tokens)),
    costUsd: count(body.usage.cost),
  };
}

/**
 * OpenRouter chat-completions client (backend only), for free models only: the
 * model id and every fallback must end in ":free", and the maximum price is 0. Never logs the API key, prompts or completions.
 */
@Injectable()
export class OpenRouterClient extends LlmProviderClient {
  readonly name = 'openrouter';
  readonly sendsDataOut = true;
  private readonly logger = new Logger(OpenRouterClient.name);
  private readonly config: OpenRouterConfig;
  private charged = false;

  constructor(configService: ConfigService, private readonly sleep: Sleep = defaultSleep) {
    super();
    this.config = configService.getOrThrow<OpenRouterConfig>('openRouter');
    const reason = this.offReason();
    if (this.config.apiKey && reason) this.logger.warn(`AI stays OFF: ${reason}`);
  }

  isConfigured(): boolean {
    return this.offReason() === null;
  }

  private offReason(): string | null {
    const { apiKey, model, production, privacyReviewed, syntheticE2eEnabled } = this.config;
    if (!apiKey) return 'OPENROUTER_API_KEY is empty';
    if (!model) return 'OPENROUTER_MODEL is empty';
    if (!FREE_MODEL.test(model)) return 'OPENROUTER_MODEL is not a free model (it must end in ":free")';
    if (!this.config.fallbackModels.every((id) => FREE_MODEL.test(id))) return 'OPENROUTER_FALLBACK_MODELS has a model that is not free (each must end in ":free")';
    if (this.charged) return 'the provider reported a cost for a free model';
    if (production && !privacyReviewed) return 'OPENROUTER_PRIVACY_REVIEWED is not true';
    if (!production && !syntheticE2eEnabled) return 'OPENROUTER_SYNTHETIC_E2E_ENABLED is not true';
    return null;
  }

  modelId(): string | null {
    return this.isConfigured() ? this.config.model ?? null : null;
  }

  maxInputChars(): number | null {
    return null;
  }

  async completeJson(request: LlmProviderRequest): Promise<LlmJsonResult> {
    if (!this.isConfigured()) throw new LlmNotConfiguredError();
    const body = JSON.stringify(this.buildBody(request));
    const { maxRetries, timeoutMs } = this.config;
    const { deadlineAt, onAttempt } = request;
    return withRetries({ maxRetries, timeoutMs, sleep: this.sleep, deadlineAt, onAttempt }, (no, timeout) =>
      this.attempt(body, no, timeout, request));
  }

  private buildBody(request: LlmProviderRequest): Record<string, unknown> {
    const { config } = this;
    const models = [...new Set([config.model, ...config.fallbackModels])].slice(0, MAX_MODELS);
    return {
      ...(models.length > 1 ? { models } : { model: config.model }),
      temperature: 0,
      max_tokens: request.maxTokens ?? 4_000,
      ...this.answerFormat(request.schema),
      provider: {
        data_collection: config.dataCollection,
        max_price: { prompt: 0, completion: 0 },
        ...(config.zeroDataRetention ? { zdr: true } : {}),
      },
      messages: [
        { role: 'system', content: request.system },
        { role: 'user', content: request.user },
      ],
    };
  }

  private answerFormat(schema: LlmJsonSchema | undefined): Record<string, unknown> {
    const { config } = this;
    if (config.toolAnswers && schema) {
      const { name, description, schema: parameters } = schema;
      return { tools: [{ type: 'function', function: { name, description, parameters } }], tool_choice: { type: 'function', function: { name } } };
    }
    return {
      response_format: config.jsonSchema && schema
        ? { type: 'json_schema', json_schema: { ...schema, strict: true } }
        : { type: 'json_object' },
      ...(config.reasoningEffort ? { reasoning: { effort: config.reasoningEffort, exclude: true } } : {}),
    };
  }

  private async attempt(payload: string, attemptNo: number, timeoutMs: number, request: LlmProviderRequest): Promise<LlmJsonResult> {
    const started = Date.now();
    const { response, body } = await this.post(payload, timeoutMs);
    this.logger.log(`OpenRouter attempt=${attemptNo} status=${response.status} ms=${Date.now() - started}`);
    this.throwOnError(response, body);
    const model = typeof body?.model === 'string' ? body.model : this.config.model ?? 'unknown';
    await this.reportUsage(body, model, request);
    const choice = Array.isArray(body?.choices) ? body.choices[0] : undefined;
    if (choice?.finish_reason === 'length') throw new LlmInvalidResponseError('the answer was cut off at the token limit');
    return { data: parseJsonAnswer(choice?.message?.tool_calls?.[0]?.function?.arguments ?? choice?.message?.content), model };
  }

  private async reportUsage(body: ChatBody | null, model: string, request: LlmProviderRequest): Promise<void> {
    const usage = body ? readUsage(body) : null;
    if (!usage) return;
    if (usage.costUsd > 0) {
      this.charged = true;
      this.logger.error('OpenRouter reported a cost for a free model; AI is switched off until restart');
    }
    await request.onUsage?.(usage, model);
  }

  /** OpenRouter can also report an upstream failure inside an HTTP 200 answer. */
  private throwOnError(response: Response, body: ChatBody | null): void {
    const status = response.ok ? Number(body?.error?.code ?? (body?.error ? 502 : 200)) : response.status;
    if (status === 200) return;
    if (status === 429) {
      const inBody = body?.error?.metadata?.headers ?? {};
      const header: HeaderReader = (name) => response.headers?.get(name) ?? (inBody[name] == null ? null : String(inBody[name]));
      throw new LlmRateLimitedError(rateLimitRetryDelayMs(header));
    }
    if (RETRYABLE_STATUS.has(status)) {
      throw new LlmUnavailableError(`HTTP ${status}`, rateLimitRetryDelayMs((name) => response.headers?.get(name) ?? null));
    }
    throw new LlmRejectedError(status);
  }

  /** The time limit also covers reading the answer. */
  private async post(body: string, timeoutMs: number): Promise<{ response: Response; body: ChatBody | null }> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.config.apiKey}`,
      'Content-Type': 'application/json',
    };
    if (this.config.httpReferer) headers['HTTP-Referer'] = this.config.httpReferer;
    if (this.config.xTitle) headers['X-Title'] = this.config.xTitle;
    try {
      const response = await fetch(`${this.config.baseUrl}/chat/completions`, {
        method: 'POST', headers, body, signal: AbortSignal.timeout(timeoutMs),
      });
      const parsed: unknown = await response.json().catch((error: unknown) => {
        if (error instanceof SyntaxError) return null;
        throw error;
      });
      return { response, body: parsed && typeof parsed === 'object' ? (parsed as ChatBody) : null };
    } catch (error) {
      const failure = fetchFailure(error);
      this.logger.warn(`OpenRouter request failed (${failure.message})`);
      throw failure;
    }
  }
}
