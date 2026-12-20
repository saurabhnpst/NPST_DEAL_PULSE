/**
 * OpenRouter readiness checklist for controlled local synthetic E2E.
 * Live HTTP to OpenRouter is opt-in via RUN_OPENROUTER_LIVE_TEST=true (never in CI by default).
 */
import { ConfigService } from '@nestjs/config';
import { OpenRouterClient } from './openrouter.client';
import { OpenRouterConfig } from './openrouter.config';
import { LlmNotConfiguredError } from './llm.errors';

const BASE: OpenRouterConfig = {
  apiKey: 'test-key',
  baseUrl: 'https://openrouter.test/api/v1',
  model: 'test/model:free',
  fallbackModels: [],
  timeoutMs: 5_000,
  maxRetries: 0,
  dataCollection: 'deny',
  zeroDataRetention: false,
  jsonSchema: true,
  toolAnswers: false,
  privacyReviewed: false,
  production: false,
  syntheticE2eEnabled: true,
};

function client(overrides: Partial<OpenRouterConfig> = {}): OpenRouterClient {
  const configService = { getOrThrow: () => ({ ...BASE, ...overrides }) } as unknown as ConfigService;
  return new OpenRouterClient(configService);
}

describe('OpenRouter synthetic E2E readiness (local gate)', () => {
  it('default posture: AI off without synthetic E2E opt-in', () => {
    expect(client({ syntheticE2eEnabled: false }).isConfigured()).toBe(false);
    expect(client({ apiKey: undefined, syntheticE2eEnabled: true }).isConfigured()).toBe(false);
  });

  it('production never uses synthetic E2E flag without privacy review', () => {
    expect(client({ production: true, syntheticE2eEnabled: true }).isConfigured()).toBe(false);
    expect(client({ production: true, privacyReviewed: true, syntheticE2eEnabled: false }).isConfigured()).toBe(true);
  });

  it('local opt-in allows configured client (no network)', async () => {
    const realFetch = global.fetch;
    global.fetch = jest.fn().mockRejectedValue(new Error('network blocked in unit test')) as unknown as typeof fetch;
    await expect(client().completeJson({ system: 's', user: 'u' })).rejects.not.toBeInstanceOf(LlmNotConfiguredError);
    global.fetch = realFetch;
  });
});

describe('OpenRouter live connectivity (manual only — do not run in CI)', () => {
  const runLive =
    process.env.RUN_OPENROUTER_LIVE_TEST === 'true' &&
    process.env.OPENROUTER_SYNTHETIC_E2E_ENABLED === 'true' &&
    process.env.NODE_ENV !== 'production';

  const liveIt = runLive ? it : it.skip;

  liveIt('POST chat/completions with env key and model (synthetic prompt only)', async () => {
    const configService = {
      getOrThrow: (): OpenRouterConfig => ({
        apiKey: process.env.OPENROUTER_API_KEY?.trim(),
        baseUrl: (process.env.OPENROUTER_BASE_URL?.trim() || 'https://openrouter.ai/api/v1').replace(/\/$/, ''),
        model: process.env.OPENROUTER_MODEL?.trim(),
        fallbackModels: [],
        timeoutMs: 30_000,
        maxRetries: 1,
        dataCollection: 'deny',
        zeroDataRetention: process.env.OPENROUTER_ZDR?.trim() === 'true',
        jsonSchema: true,
        toolAnswers: false,
        reasoningEffort: process.env.OPENROUTER_REASONING_EFFORT?.trim() || undefined,
        privacyReviewed: false,
        production: false,
        syntheticE2eEnabled: true,
        httpReferer: process.env.OPENROUTER_HTTP_REFERER?.trim(),
        xTitle: process.env.OPENROUTER_X_TITLE?.trim(),
      }),
    } as unknown as ConfigService;
    const llm = new OpenRouterClient(configService);
    if (!llm.isConfigured()) {
      throw new Error('Live test requires OPENROUTER_API_KEY, OPENROUTER_MODEL and OPENROUTER_SYNTHETIC_E2E_ENABLED=true');
    }
    const result = await llm.completeJson({
      system: 'Reply with JSON only: {"ok":true}',
      user: 'Synthetic connectivity probe. No customer data.',
      maxTokens: 1_000,
    });
    expect(result.data).toEqual({ ok: true });
  });
});