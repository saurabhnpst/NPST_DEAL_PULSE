import { registerAs } from '@nestjs/config';

export interface OpenRouterConfig {
  /** Secret. Never logged, never sent to the browser. */
  apiKey?: string;
  baseUrl: string;
  /** OpenRouter model id; must be a free model (":free"). AI stays off until key and model are set. */
  model?: string;
  /** Other free models OpenRouter may use when the first is busy or down, in order. Empty = none. */
  fallbackModels: string[];
  timeoutMs: number;
  maxRetries: number;
  /** Sent as provider.data_collection. "deny" (default) routes only to providers that do not store/train on inputs. */
  dataCollection: 'allow' | 'deny';
  /** Sent as provider.zdr=true: route only to Zero Data Retention endpoints. */
  zeroDataRetention: boolean;
  /** Ask for an exact JSON schema; switch off for models that only support plain JSON output. */
  jsonSchema: boolean;
  /** Ask for the answer as a tool call, for models that only answer that way (e.g. ScaleDown Toolcall). */
  toolAnswers: boolean;
  /** Thinking effort for reasoning models (e.g. low); unset = the model decides. */
  reasoningEffort?: string;
  /**
   * Production safeguard: RFP text leaves NPST only after someone confirms the
   * OpenRouter account / model privacy review (OPENROUTER_PRIVACY_REVIEWED=true).
   * Outside production this is not required.
   */
  privacyReviewed: boolean;
  production: boolean;
  /**
   * Non-production only: explicit opt-in for local synthetic RFP E2E (default false).
   * Key and model alone do not enable AI.
   */
  syntheticE2eEnabled: boolean;
  /** Optional OpenRouter attribution headers (non-secret). */
  httpReferer?: string;
  xTitle?: string;
}

const positiveInt = (raw: string | undefined, fallback: number, max: number): number => {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? Math.min(n, max) : fallback;
};

export default registerAs(
  'openRouter',
  (): OpenRouterConfig => ({
    apiKey: process.env.OPENROUTER_API_KEY?.trim() || undefined,
    baseUrl: (process.env.OPENROUTER_BASE_URL?.trim() || 'https://openrouter.ai/api/v1').replace(/\/$/, ''),
    model: process.env.OPENROUTER_MODEL?.trim() || undefined,
    fallbackModels: (process.env.OPENROUTER_FALLBACK_MODELS ?? '').split(',').map((id) => id.trim()).filter(Boolean),
    /** OPENROUTER_TIMEOUT in milliseconds, per attempt. */
    timeoutMs: positiveInt(process.env.OPENROUTER_TIMEOUT, 60_000, 300_000) || 60_000,
    maxRetries: positiveInt(process.env.OPENROUTER_MAX_RETRIES, 2, 5),
    dataCollection: process.env.OPENROUTER_DATA_COLLECTION?.trim().toLowerCase() === 'allow' ? 'allow' : 'deny',
    zeroDataRetention: process.env.OPENROUTER_ZDR?.trim().toLowerCase() === 'true',
    jsonSchema: process.env.OPENROUTER_JSON_SCHEMA?.trim().toLowerCase() !== 'false',
    toolAnswers: process.env.OPENROUTER_TOOL_ANSWERS?.trim().toLowerCase() === 'true',
    reasoningEffort: process.env.OPENROUTER_REASONING_EFFORT?.trim().toLowerCase() || undefined,
    privacyReviewed: process.env.OPENROUTER_PRIVACY_REVIEWED?.trim().toLowerCase() === 'true',
    production: process.env.NODE_ENV === 'production',
    syntheticE2eEnabled:
      process.env.OPENROUTER_SYNTHETIC_E2E_ENABLED?.trim().toLowerCase() === 'true',
    httpReferer: process.env.OPENROUTER_HTTP_REFERER?.trim() || undefined,
    xTitle: process.env.OPENROUTER_X_TITLE?.trim() || undefined,
  }),
);
