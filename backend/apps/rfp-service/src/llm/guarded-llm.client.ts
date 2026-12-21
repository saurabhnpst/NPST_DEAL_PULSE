import { createHash } from 'node:crypto';
import { Logger } from '@nestjs/common';
import {
  LlmCallContext,
  LlmJsonClient,
  LlmJsonRequest,
  LlmJsonResult,
  LlmProviderClient,
  LlmPurpose,
  LlmUsage,
} from './llm-json.client';
import { LlmLimitsConfig } from './llm-limits.config';
import {
  LlmCallLimitError,
  llmErrorCode,
  LlmNotConfiguredError,
  LlmRateLimitedError,
  LlmRequestTooLargeError,
  LlmRfpNotAllowedError,
  LlmUnavailableError,
} from './llm.errors';
import { LlmUsageStore } from './llm-usage.store';
import { isSyntheticRfp } from './synthetic-rfp.allowlist';

const CHARS_PER_TOKEN = 4;
const DEFAULT_PAUSE_MS = 60_000;
const MAX_PAUSE_MS = 24 * 60 * 60 * 1_000;

/**
 * The only way to the AI provider. Keeps real RFPs on this machine, limits calls
 * and size, pauses after a rate limit, and reuses a finished answer instead of
 * asking twice (job retries). Logs counts only: never RFP text, answers or keys.
 */
export class GuardedLlmClient extends LlmJsonClient {
  private readonly logger = new Logger(GuardedLlmClient.name);

  constructor(
    private readonly provider: LlmProviderClient,
    private readonly store: LlmUsageStore,
    private readonly limits: LlmLimitsConfig,
  ) {
    super();
  }

  isConfigured(purpose: LlmPurpose): boolean {
    return this.limits.features[purpose] && this.provider.isConfigured();
  }

  modelId(): string | null {
    return this.provider.modelId();
  }

  providerId(): string {
    return `${this.provider.name}-llm-v1`;
  }

  inputChars(wanted: number): number {
    return Math.min(wanted, this.provider.maxInputChars() ?? wanted);
  }

  newDeadline(): number {
    return Date.now() + this.limits.jobTimeLimitMs;
  }

  async completeJson(request: LlmJsonRequest): Promise<LlmJsonResult> {
    const { context } = request;
    if (!this.isConfigured(context.purpose)) throw new LlmNotConfiguredError();
    if (this.provider.sendsDataOut && !isSyntheticRfp(context.pages)) throw new LlmRfpNotAllowedError();
    if ((request.system.length + request.user.length) / CHARS_PER_TOKEN > this.limits.maxInputTokens) {
      throw new LlmRequestTooLargeError();
    }
    const maxTokens = Math.min(request.maxTokens ?? this.limits.maxOutputTokens, this.limits.maxOutputTokens);
    const key = this.answerKey(request, maxTokens);
    const known = await this.knownAnswer(key);
    if (known) {
      this.logger.log(`AI answer reused purpose=${context.purpose} rfpId=${context.rfpId} (no new call)`);
      return known;
    }
    const result = await this.ask(request, maxTokens);
    await this.store.saveAnswer(key, JSON.stringify(result)).catch(() => this.logger.warn('AI answer could not be kept for retries'));
    return result;
  }

  private async ask(request: LlmJsonRequest, maxTokens: number): Promise<LlmJsonResult> {
    const { context, ...prompt } = request;
    const pauseLeft = await this.stored(() => this.store.pauseLeft(this.provider.name));
    if (pauseLeft > 0) throw new LlmRateLimitedError(pauseLeft);
    try {
      return await this.provider.completeJson({
        ...prompt,
        maxTokens,
        deadlineAt: context.deadlineAt,
        onAttempt: () => this.reserveCall(context.rfpId),
        onUsage: (usage, model) => this.recordUsage(context, usage, model),
      });
    } catch (error) {
      this.logger.warn(`AI call failed code=${llmErrorCode(error)} purpose=${context.purpose} rfpId=${context.rfpId}`);
      if (error instanceof LlmRateLimitedError) await this.pauseAfter(error);
      throw error;
    }
  }

  /** Every HTTP attempt counts, because failed attempts also use up the provider's limit. */
  private async reserveCall(rfpId: string): Promise<void> {
    const count = await this.stored(() => this.store.countCall(rfpId));
    if (count <= this.limits.maxCallsPerRfp) return;
    await this.stored(() => this.store.uncountCall(rfpId));
    throw new LlmCallLimitError(this.limits.maxCallsPerRfp);
  }

  private async pauseAfter(error: LlmRateLimitedError): Promise<void> {
    const ms = Math.min(error.retryAfterMs ?? DEFAULT_PAUSE_MS, MAX_PAUSE_MS);
    await this.store.pause(this.provider.name, ms).catch(() => undefined);
  }

  private async recordUsage(context: LlmCallContext, usage: LlmUsage, model: string): Promise<void> {
    const line = `AI usage provider=${this.provider.name} model=${model} purpose=${context.purpose} rfpId=${context.rfpId} `
      + `promptTokens=${usage.promptTokens} completionTokens=${usage.completionTokens} costUsd=${usage.costUsd}`;
    const total = await this.store.addUsage(context.rfpId, usage).catch(() => null);
    this.logger.log(total
      ? `${line} | RFP last 24h: calls=${total.calls}/${this.limits.maxCallsPerRfp} tokens=${total.promptTokens + total.completionTokens} costUsd=${total.costUsd}`
      : line);
  }

  private async knownAnswer(key: string): Promise<LlmJsonResult | null> {
    const saved = await this.stored(() => this.store.readAnswer(key));
    return saved ? (JSON.parse(saved) as LlmJsonResult) : null;
  }

  /** Same RFP, model and prompt give the same key. */
  private answerKey(request: LlmJsonRequest, maxTokens: number): string {
    const parts = [request.context.rfpId, this.providerId(), this.modelId(), maxTokens, request.system, request.user];
    return createHash('sha256').update(JSON.stringify(parts)).digest('hex');
  }

  /** Without the counters the limits cannot be kept, so no AI call is made. */
  private async stored<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch {
      throw new LlmUnavailableError('usage counters unavailable');
    }
  }
}
