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

/** OPENROUTER_API_KEY or OPENROUTER_MODEL is missing. */
export class LlmNotConfiguredError extends LlmError {
  constructor() {
    super('LLM_NOT_CONFIGURED', 'AI assistance is not configured (OPENROUTER_API_KEY / OPENROUTER_MODEL)');
  }
}

/** Timeout, network error, rate limit or provider 5xx, after all retries. */
export class LlmUnavailableError extends LlmError {
  /** Bounded wait hint from Retry-After or X-RateLimit-Reset, when safe to parse. */
  readonly retryAfterMs?: number;

  constructor(detail: string, retryAfterMs?: number) {
    super('LLM_UNAVAILABLE', `AI provider unavailable: ${detail}`);
    if (retryAfterMs != null && Number.isFinite(retryAfterMs) && retryAfterMs >= 0) {
      this.retryAfterMs = retryAfterMs;
    }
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
