import { LlmUnavailableError } from './llm.errors';

const BASE_BACKOFF_MS = 1_000;
/** A longer wait (e.g. the daily limit) is not worth holding the job for: the call stops instead. */
export const MAX_RETRY_WAIT_MS = 60_000;

export type Sleep = (ms: number) => Promise<void>;
export const defaultSleep: Sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export interface RetryOptions {
  maxRetries: number;
  timeoutMs: number;
  sleep: Sleep;
  deadlineAt?: number;
  onAttempt?: () => Promise<void>;
}

/**
 * Runs `attempt` with exponential backoff, waiting at least as long as the provider asks
 * on a rate limit. Only LlmUnavailableError is retried. Never sleeps or runs
 * past the deadline, and never retries when the asked wait is too long.
 */
export async function withRetries<T>(
  options: RetryOptions,
  attempt: (attemptNo: number, timeoutMs: number) => Promise<T>,
): Promise<T> {
  const deadline = options.deadlineAt ?? Number.POSITIVE_INFINITY;
  for (let i = 0; ; i++) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new LlmUnavailableError('time limit reached');
    await options.onAttempt?.();
    try {
      return await attempt(i + 1, Math.min(options.timeoutMs, remaining));
    } catch (error) {
      if (!(error instanceof LlmUnavailableError) || i >= options.maxRetries) throw error;
      const wait = Math.max(error.retryAfterMs ?? 0, BASE_BACKOFF_MS * 2 ** i);
      if (wait > MAX_RETRY_WAIT_MS || Date.now() + wait >= deadline) throw error;
      await options.sleep(wait);
    }
  }
}

/** Turns a fetch failure into the matching error, without its message (it may hold the URL). */
export function fetchFailure(error: unknown): LlmUnavailableError {
  const name = error instanceof Error ? error.name : 'Error';
  return new LlmUnavailableError(name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'network error');
}

