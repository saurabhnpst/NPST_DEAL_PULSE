import { registerAs } from '@nestjs/config';

export interface OllamaConfig {
  baseUrl: string;
  /** Local model name, e.g. "qwen3.5:4b". AI stays off until it is set. */
  model?: string;
  timeoutMs: number;
  maxRetries: number;
  /** Tokens the model sees at once (prompt and answer). Larger needs more memory. */
  contextTokens: number;
}

const int = (raw: string | undefined, fallback: number, min: number, max: number): number => {
  const n = raw?.trim() ? Number(raw) : Number.NaN;
  return Number.isInteger(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

export default registerAs(
  'ollama',
  (): OllamaConfig => ({
    baseUrl: (process.env.OLLAMA_BASE_URL?.trim() || 'http://127.0.0.1:11434').replace(/\/$/, ''),
    model: process.env.OLLAMA_MODEL?.trim() || undefined,
    timeoutMs: int(process.env.OLLAMA_TIMEOUT, 240_000, 1_000, 290_000),
    maxRetries: int(process.env.OLLAMA_MAX_RETRIES, 1, 0, 5),
    contextTokens: int(process.env.OLLAMA_CONTEXT_TOKENS, 16_384, 4_096, 262_144),
  }),
);
