import { registerAs } from '@nestjs/config';

export interface RequirementMappingConfig {
  /** Max characters of page text per requirement-extraction LLM call. */
  chunkChars: number;
  /** Max requirements kept per run (large RFPs). */
  maxRequirements: number;
  /** Requirements per suggestion LLM call. */
  suggestBatchSize: number;
  queueRetryAttempts: number;
  queueRetryBackoffMs: number;
}

const int = (raw: string | undefined, fallback: number, min: number, max: number): number => {
  const n = Number(raw);
  return Number.isInteger(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

export default registerAs(
  'requirementMapping',
  (): RequirementMappingConfig => ({
    chunkChars: int(process.env.RFP_REQ_CHUNK_CHARS, 12_000, 2_000, 60_000),
    maxRequirements: int(process.env.RFP_REQ_MAX_REQUIREMENTS, 300, 1, 2_000),
    suggestBatchSize: int(process.env.RFP_REQ_SUGGEST_BATCH, 20, 1, 50),
    queueRetryAttempts: int(process.env.RFP_REQ_QUEUE_RETRY_ATTEMPTS, 2, 1, 5),
    queueRetryBackoffMs: int(process.env.RFP_REQ_QUEUE_RETRY_BACKOFF_MS, 10_000, 1_000, 300_000),
  }),
);
