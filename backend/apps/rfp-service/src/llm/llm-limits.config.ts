import { registerAs } from '@nestjs/config';
import { LlmPurpose } from './llm-json.client';

export interface LlmLimitsConfig {
  /** HTTP calls one RFP may make in 24 hours, retries included. */
  maxCallsPerRfp: number;
  /** Estimated prompt tokens allowed in one request. */
  maxInputTokens: number;
  /** Answer tokens allowed in one request. */
  maxOutputTokens: number;
  /** All AI calls of one job must finish within this time; the rest uses text rules. */
  jobTimeLimitMs: number;
  features: Record<LlmPurpose, boolean>;
}

const int = (raw: string | undefined, fallback: number, min: number, max: number): number => {
  const n = raw?.trim() ? Number(raw) : Number.NaN;
  return Number.isInteger(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

const flag = (raw: string | undefined, fallback: boolean): boolean => {
  const value = raw?.trim().toLowerCase();
  return value ? value === 'true' : fallback;
};

export default registerAs(
  'llmLimits',
  (): LlmLimitsConfig => ({
    maxCallsPerRfp: int(process.env.LLM_MAX_CALLS_PER_RFP, 15, 1, 100),
    maxInputTokens: int(process.env.LLM_MAX_INPUT_TOKENS, 20_000, 1_000, 200_000),
    maxOutputTokens: int(process.env.LLM_MAX_OUTPUT_TOKENS, 24_000, 500, 100_000),
    jobTimeLimitMs: int(process.env.LLM_JOB_TIME_LIMIT_MS, 300_000, 10_000, 3_600_000),
    features: {
      fields: flag(process.env.RFP_AI_FIELDS_ENABLED, true),
      requirements: flag(process.env.RFP_AI_REQUIREMENTS_ENABLED, true),
      suggestions: flag(process.env.RFP_AI_PRODUCT_SUGGESTIONS_ENABLED, false),
    },
  }),
);
