/** Base class: every LLM failure is non-fatal for the business flow (manual entry still works). */
export class LlmError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

/** AI is switched off, or its key / model is missing or not allowed. */
export class LlmNotConfiguredError extends LlmError {
  constructor() {
    super('LLM_NOT_CONFIGURED', 'AI assistance is off or not configured');
  }
}

/** Timeout, network error, rate limit or provider 5xx, after all retries. */
export class LlmUnavailableError extends LlmError {
  /** Wait hint from Retry-After or X-RateLimit-Reset, when safe to parse. */
  readonly retryAfterMs?: number;

  constructor(detail: string, retryAfterMs?: number, code = 'LLM_UNAVAILABLE') {
    super(code, `AI provider unavailable: ${detail}`);
    if (retryAfterMs != null && Number.isFinite(retryAfterMs) && retryAfterMs >= 0) {
      this.retryAfterMs = retryAfterMs;
    }
  }
}

/** The provider's request limit (per minute or per day) is used up. */
export class LlmRateLimitedError extends LlmUnavailableError {
  constructor(retryAfterMs?: number) {
    super('rate limit reached', retryAfterMs, 'LLM_RATE_LIMITED');
  }
}

/** This RFP has used all the AI calls it may make in a day. */
export class LlmCallLimitError extends LlmError {
  constructor(limit: number) {
    super('LLM_CALL_LIMIT', `This RFP has used its ${limit} AI calls for today`);
  }
}

/** The prompt is larger than one request may be. */
export class LlmRequestTooLargeError extends LlmError {
  constructor() {
    super('LLM_REQUEST_TOO_LARGE', 'The text is too long for one AI request');
  }
}

/** RFP text may not be sent to this provider. */
export class LlmRfpNotAllowedError extends LlmError {
  constructor() {
    super('LLM_RFP_NOT_ALLOWED', 'Only the synthetic test RFPs may be sent to the AI provider');
  }
}

/** Provider refused the request (bad key, unknown model, bad request). Not retried. */
export class LlmRejectedError extends LlmError {
  constructor(status: number) {
    super('LLM_REJECTED', `AI provider rejected the request (HTTP ${status})`);
  }
}

/** The model answered, but not with the JSON shape we asked for. */
export class LlmInvalidResponseError extends LlmError {
  constructor(detail: string) {
    super('LLM_INVALID_RESPONSE', `AI response was not valid: ${detail}`);
  }
}

export const llmErrorCode = (error: unknown): string => (error instanceof LlmError ? error.code : 'LLM_ERROR');
