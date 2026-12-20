import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LlmJsonResult, LlmProviderClient, LlmProviderRequest } from './llm-json.client';
import { LlmInvalidResponseError, LlmNotConfiguredError, LlmRejectedError, LlmUnavailableError } from './llm.errors';
import { defaultSleep, fetchFailure, Sleep, withRetries } from './llm-retry';
import { OllamaConfig } from './ollama.config';
import { parseJsonAnswer } from './openrouter.client';

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);
/** Cautious characters per token, so a prompt is never cut silently. */
const CHARS_PER_TOKEN = 3;

interface OllamaBody {
  model?: unknown;
  message?: { content?: unknown };
  done_reason?: unknown;
  prompt_eval_count?: unknown;
  eval_count?: unknown;
}

const count = (value: unknown): number => (typeof value === 'number' && value > 0 ? Math.round(value) : 0);

/** True when text sent there stays on this machine (Ollama "cloud" models run elsewhere). */
export function isLocalModel(baseUrl: string, model: string): boolean {
  try {
    return LOCAL_HOSTS.has(new URL(baseUrl).hostname) && !/cloud$/i.test(model);
  } catch {
    return false;
  }
}

/** Local model through Ollama: nothing leaves this machine and there are no rate limits. */
@Injectable()
export class OllamaClient extends LlmProviderClient {
  readonly name = 'ollama';
  readonly sendsDataOut = false;
  private readonly logger = new Logger(OllamaClient.name);
  private readonly config: OllamaConfig;

  constructor(configService: ConfigService, private readonly sleep: Sleep = defaultSleep) {
    super();
    this.config = configService.getOrThrow<OllamaConfig>('ollama');
    if (!this.isConfigured()) this.logger.warn('AI stays OFF: OLLAMA_MODEL is empty, or the model would not run on this machine');
  }

  isConfigured(): boolean {
    return Boolean(this.config.model && isLocalModel(this.config.baseUrl, this.config.model));
  }

  modelId(): string | null {
    return this.isConfigured() ? this.config.model ?? null : null;
  }

  /** A third of the context is kept for the answer, and some for the instructions. */
  maxInputChars(): number {
    return Math.floor(this.config.contextTokens * 0.55) * CHARS_PER_TOKEN;
  }

  async completeJson(request: LlmProviderRequest): Promise<LlmJsonResult> {
    if (!this.isConfigured()) throw new LlmNotConfiguredError();
    const { maxRetries, timeoutMs } = this.config;
    const body = JSON.stringify(this.buildBody(request));
    const { deadlineAt, onAttempt } = request;
    return withRetries({ maxRetries, timeoutMs, sleep: this.sleep, deadlineAt, onAttempt }, (no, timeout) =>
      this.attempt(body, no, timeout, request));
  }

  private answerTokens(request: LlmProviderRequest): number {
    return Math.min(request.maxTokens ?? 4_000, Math.floor(this.config.contextTokens / 3));
  }

  private buildBody(request: LlmProviderRequest): Record<string, unknown> {
    return {
      model: this.config.model,
      stream: false,
      think: false,
      format: request.schema?.schema ?? 'json',
      options: { temperature: 0, num_ctx: this.config.contextTokens, num_predict: this.answerTokens(request) },
      messages: [
        { role: 'system', content: request.system },
        { role: 'user', content: request.user },
      ],
    };
  }

  private async attempt(payload: string, attemptNo: number, timeoutMs: number, request: LlmProviderRequest): Promise<LlmJsonResult> {
    const started = Date.now();
    const { status, body } = await this.post(payload, timeoutMs);
    this.logger.log(`Ollama attempt=${attemptNo} status=${status} ms=${Date.now() - started}`);
    if (status >= 500) throw new LlmUnavailableError(`HTTP ${status}`);
    if (status !== 200) throw new LlmRejectedError(status);
    const model = typeof body?.model === 'string' ? body.model : this.config.model ?? 'unknown';
    const promptTokens = count(body?.prompt_eval_count);
    await request.onUsage?.({ promptTokens, completionTokens: count(body?.eval_count), costUsd: 0 }, model);
    if (body?.done_reason === 'length') throw new LlmInvalidResponseError('the answer was cut off at the token limit');
    if (promptTokens + this.answerTokens(request) > this.config.contextTokens) {
      throw new LlmInvalidResponseError('the text did not fit the model context');
    }
    return { data: parseJsonAnswer(body?.message?.content), model };
  }

  private async post(body: string, timeoutMs: number): Promise<{ status: number; body: OllamaBody | null }> {
    try {
      const response = await fetch(`${this.config.baseUrl}/api/chat`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body, signal: AbortSignal.timeout(timeoutMs),
      });
      const parsed: unknown = await response.json().catch((error: unknown) => {
        if (error instanceof SyntaxError) return null;
        throw error;
      });
      return { status: response.status, body: parsed && typeof parsed === 'object' ? (parsed as OllamaBody) : null };
    } catch (error) {
      throw fetchFailure(error);
    }
  }
}
