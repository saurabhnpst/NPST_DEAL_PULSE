import { ConfigService } from '@nestjs/config';
import {
  MAX_RATE_LIMIT_WAIT_MS,
  OpenRouterClient,
  rateLimitRetryDelayMs,
  stripCodeFence,
} from './openrouter.client';
import {
  LlmInvalidResponseError,
  LlmNotConfiguredError,
  LlmRejectedError,
  LlmUnavailableError,
} from './llm.errors';
import { OpenRouterConfig } from './openrouter.config';

const CONFIG: OpenRouterConfig = {
  apiKey: 'test-key',
  baseUrl: 'https://openrouter.test/api/v1',
  model: 'test/model',
  timeoutMs: 1_000,
  maxRetries: 2,
  dataCollection: 'deny',
  zeroDataRetention: false,
  privacyReviewed: false,
  production: false,
  syntheticE2eEnabled: true,
};

const chat = (content: string) => ({ ok: true, status: 200, json: async () => ({ model: 'test/model', choices: [{ message: { content } }] }) });
const status = (code: number) => ({
  ok: false,
  status: code,
  headers: { get: () => null },
  json: async () => ({}),
});

function responseWithHeaders(statusCode: number, headers: Record<string, string>) {
  const map = new Map(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  return {
    ok: false,
    status: statusCode,
    headers: { get: (name: string) => map.get(name.toLowerCase()) ?? null },
    json: async () => ({}),
  };
}

function client(config: Partial<OpenRouterConfig> = {}) {
  const configService = { getOrThrow: () => ({ ...CONFIG, ...config }) } as unknown as ConfigService;
  const sleep = jest.fn().mockResolvedValue(undefined);
  return { llm: new OpenRouterClient(configService, sleep), sleep };
}

describe('OpenRouterClient', () => {
  const realFetch = global.fetch;
  let fetchMock: jest.Mock;
  beforeEach(() => { fetchMock = jest.fn(); global.fetch = fetchMock as unknown as typeof fetch; });
  afterAll(() => { global.fetch = realFetch; });

  it('is off until both key and model are set', async () => {
    expect(client({ apiKey: undefined }).llm.isConfigured()).toBe(false);
    expect(client({ model: undefined }).llm.isConfigured()).toBe(false);
    await expect(client({ model: undefined }).llm.completeJson({ system: 's', user: 'u' })).rejects.toBeInstanceOf(LlmNotConfiguredError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('production: stays off until the privacy review is recorded', async () => {
    expect(client({ production: true, syntheticE2eEnabled: true }).llm.isConfigured()).toBe(false);
    await expect(client({ production: true }).llm.completeJson({ system: 's', user: 'u' })).rejects.toBeInstanceOf(LlmNotConfiguredError);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(client({ production: true, privacyReviewed: true, syntheticE2eEnabled: false }).llm.isConfigured()).toBe(true);
  });

  it('non-production: key and model alone do not enable AI without synthetic E2E opt-in', async () => {
    expect(client({ syntheticE2eEnabled: false }).llm.isConfigured()).toBe(false);
    await expect(client({ syntheticE2eEnabled: false }).llm.completeJson({ system: 's', user: 'u' })).rejects.toBeInstanceOf(
      LlmNotConfiguredError,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends optional HTTP-Referer and X-Title when configured', async () => {
    fetchMock.mockResolvedValue(chat('{}'));
    await client({ httpReferer: 'http://127.0.0.1:5173/', xTitle: 'DealPulse Synthetic E2E' }).llm.completeJson({
      system: 's',
      user: 'u',
    });
    const headers = (fetchMock.mock.calls[0][1] as { headers: Record<string, string> }).headers;
    expect(headers['HTTP-Referer']).toBe('http://127.0.0.1:5173/');
    expect(headers['X-Title']).toBe('DealPulse Synthetic E2E');
  });

  it('asks OpenRouter for no data collection by default, and ZDR routing when enabled', async () => {
    fetchMock.mockResolvedValue(chat('{}'));
    await client().llm.completeJson({ system: 's', user: 'u' });
    expect(JSON.parse((fetchMock.mock.calls[0][1] as { body: string }).body).provider).toEqual({ data_collection: 'deny' });
    await client({ zeroDataRetention: true }).llm.completeJson({ system: 's', user: 'u' });
    expect(JSON.parse((fetchMock.mock.calls[1][1] as { body: string }).body).provider).toEqual({ data_collection: 'deny', zdr: true });
  });

  it('never logs the key, prompt or completion', async () => {
    const logs: string[] = [];
    const spy = jest.spyOn(console, 'log').mockImplementation((...a: unknown[]) => { logs.push(a.join(' ')); });
    const out = jest.spyOn(process.stdout, 'write').mockImplementation((chunk: string | Uint8Array) => { logs.push(String(chunk)); return true; });
    fetchMock.mockResolvedValueOnce(status(503)).mockResolvedValueOnce(chat('{"secretAnswer":"COMPLETION-TEXT"}'));
    await client().llm.completeJson({ system: 'SYSTEM-TEXT', user: 'RFP-CONFIDENTIAL-TEXT' });
    spy.mockRestore();
    out.mockRestore();
    const all = logs.join('\n');
    expect(all).toContain('OpenRouter attempt=2 status=200'); // the capture works
    for (const secret of ['test-key', 'RFP-CONFIDENTIAL-TEXT', 'SYSTEM-TEXT', 'COMPLETION-TEXT']) expect(all).not.toContain(secret);
  });

  it('posts a JSON-mode chat request with the bearer key and parses the answer', async () => {
    fetchMock.mockResolvedValue(chat('```json\n{"ok":true}\n```'));
    const result = await client().llm.completeJson({ system: 'rules', user: 'data' });
    expect(result).toEqual({ data: { ok: true }, model: 'test/model' });
    const [url, init] = fetchMock.mock.calls[0] as [string, { headers: Record<string, string>; body: string }];
    expect(url).toBe('https://openrouter.test/api/v1/chat/completions');
    expect(init.headers.Authorization).toBe('Bearer test-key');
    expect(JSON.parse(init.body)).toMatchObject({ model: 'test/model', temperature: 0, response_format: { type: 'json_object' } });
  });

  it('retries 429 / 5xx with exponential backoff when rate-limit headers are missing, then succeeds', async () => {
    fetchMock.mockResolvedValueOnce(status(429)).mockResolvedValueOnce(status(503)).mockResolvedValueOnce(chat('{"a":1}'));
    const { llm, sleep } = client();
    await expect(llm.completeJson({ system: 's', user: 'u' })).resolves.toMatchObject({ data: { a: 1 } });
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([1000, 2000]);
  });

  it('on 429 respects Retry-After seconds before the next attempt', async () => {
    fetchMock
      .mockResolvedValueOnce(responseWithHeaders(429, { 'Retry-After': '5' }))
      .mockResolvedValueOnce(chat('{"ok":true}'));
    const { llm, sleep } = client();
    await expect(llm.completeJson({ system: 's', user: 'u' })).resolves.toMatchObject({ data: { ok: true } });
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(sleep).toHaveBeenCalledWith(5_000);
  });

  it('on 429 prefers X-RateLimit-Reset when Retry-After is absent', async () => {
    const now = 1_700_000_000_000;
    jest.spyOn(Date, 'now').mockReturnValue(now);
    fetchMock
      .mockResolvedValueOnce(responseWithHeaders(429, { 'X-RateLimit-Reset': String(now + 12_000) }))
      .mockResolvedValueOnce(chat('{"ok":true}'));
    const { llm, sleep } = client();
    await expect(llm.completeJson({ system: 's', user: 'u' })).resolves.toMatchObject({ data: { ok: true } });
    expect(sleep).toHaveBeenCalledWith(12_000);
    jest.spyOn(Date, 'now').mockRestore();
  });

  it('caps a large Retry-After delay at MAX_RATE_LIMIT_WAIT_MS', async () => {
    fetchMock
      .mockResolvedValueOnce(responseWithHeaders(429, { 'Retry-After': '9999' }))
      .mockResolvedValueOnce(chat('{"ok":true}'));
    const { llm, sleep } = client();
    await llm.completeJson({ system: 's', user: 'u' });
    expect(sleep).toHaveBeenCalledWith(MAX_RATE_LIMIT_WAIT_MS);
  });

  it('falls back to exponential backoff when rate-limit headers are invalid', async () => {
    fetchMock
      .mockResolvedValueOnce(responseWithHeaders(429, { 'Retry-After': 'not-a-number', 'X-RateLimit-Reset': 'bad' }))
      .mockResolvedValueOnce(responseWithHeaders(429, { 'X-RateLimit-Reset': String(Date.now() - 1) }))
      .mockResolvedValueOnce(chat('{"ok":true}'));
    const { llm, sleep } = client();
    await expect(llm.completeJson({ system: 's', user: 'u' })).resolves.toMatchObject({ data: { ok: true } });
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([1000, 2000]);
  });

  it('stops after maxRetries on repeated 429 responses', async () => {
    fetchMock.mockResolvedValue(responseWithHeaders(429, { 'Retry-After': '1' }));
    await expect(client().llm.completeJson({ system: 's', user: 'u' })).rejects.toBeInstanceOf(LlmUnavailableError);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('does not retry other non-retryable 4xx responses (e.g. 400)', async () => {
    fetchMock.mockResolvedValue(status(400));
    await expect(client().llm.completeJson({ system: 's', user: 'u' })).rejects.toBeInstanceOf(LlmRejectedError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('gives up after maxRetries on timeouts', async () => {
    fetchMock.mockRejectedValue(Object.assign(new Error('timed out'), { name: 'TimeoutError' }));
    await expect(client().llm.completeJson({ system: 's', user: 'u' })).rejects.toThrow(new LlmUnavailableError('timeout').message);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('does not retry a rejected request (bad key / unknown model)', async () => {
    fetchMock.mockResolvedValue(status(401));
    await expect(client().llm.completeJson({ system: 's', user: 'u' })).rejects.toBeInstanceOf(LlmRejectedError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('rejects an empty or non-JSON completion', async () => {
    fetchMock.mockResolvedValueOnce(chat('Sure! Here is the answer.'));
    await expect(client().llm.completeJson({ system: 's', user: 'u' })).rejects.toBeInstanceOf(LlmInvalidResponseError);
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ choices: [] }) });
    await expect(client().llm.completeJson({ system: 's', user: 'u' })).rejects.toBeInstanceOf(LlmInvalidResponseError);
  });

  it('strips code fences only when the whole answer is fenced', () => {
    expect(stripCodeFence('```\n{"x":1}\n```')).toBe('{"x":1}');
    expect(stripCodeFence(' {"x":1} ')).toBe('{"x":1}');
  });
});

describe('rateLimitRetryDelayMs', () => {
  const mockResponse = (headers: Record<string, string>): Response =>
    responseWithHeaders(429, headers) as unknown as Response;

  it('reads Retry-After as seconds', () => {
    expect(rateLimitRetryDelayMs(mockResponse({ 'Retry-After': '3' }))).toBe(3_000);
  });

  it('reads X-RateLimit-Reset as milliseconds until reset', () => {
    const now = 1_000;
    expect(rateLimitRetryDelayMs(mockResponse({ 'X-RateLimit-Reset': '15000' }), now)).toBe(14_000);
  });

  it('returns null for missing or invalid headers', () => {
    expect(rateLimitRetryDelayMs(mockResponse({}))).toBeNull();
    expect(rateLimitRetryDelayMs(mockResponse({ 'Retry-After': '-1' }))).toBeNull();
    expect(rateLimitRetryDelayMs(mockResponse({ 'X-RateLimit-Reset': String(500) }), 1_000)).toBeNull();
  });
});
