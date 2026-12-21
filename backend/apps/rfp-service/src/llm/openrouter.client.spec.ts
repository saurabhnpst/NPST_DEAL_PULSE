import { ConfigService } from '@nestjs/config';
import {
  OpenRouterClient,
  rateLimitRetryDelayMs,
  stripCodeFence,
} from './openrouter.client';
import {
  LlmInvalidResponseError,
  LlmNotConfiguredError,
  LlmRateLimitedError,
  LlmRejectedError,
  LlmUnavailableError,
} from './llm.errors';
import { OpenRouterConfig } from './openrouter.config';

const CONFIG: OpenRouterConfig = {
  apiKey: 'test-key',
  baseUrl: 'https://openrouter.test/api/v1',
  model: 'test/model:free',
  fallbackModels: [],
  timeoutMs: 1_000,
  maxRetries: 2,
  dataCollection: 'deny',
  zeroDataRetention: false,
  jsonSchema: true,
  toolAnswers: false,
  privacyReviewed: false,
  production: false,
  syntheticE2eEnabled: true,
};

const chat = (content: string) => ({ ok: true, status: 200, json: async () => ({ model: 'test/model:free', choices: [{ message: { content } }] }) });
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

  it('asks for a tool call when the model only answers that way, and reads the answer from it', async () => {
    const answer = { model: 'test/model:free', choices: [{ message: { content: null, tool_calls: [{ function: { arguments: '{"a":"1"}' } }] } }] };
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => answer });
    const schema = { name: 'form', description: 'A form.', schema: { type: 'object' } };
    const result = await client({ toolAnswers: true }).llm.completeJson({ system: 's', user: 'u', schema });
    expect(result.data).toEqual({ a: '1' });
    const body = JSON.parse((fetchMock.mock.calls[0][1] as { body: string }).body) as Record<string, unknown>;
    expect(body.tools).toEqual([{ type: 'function', function: { name: 'form', description: 'A form.', parameters: { type: 'object' } } }]);
    expect(body.tool_choice).toEqual({ type: 'function', function: { name: 'form' } });
    expect(body.response_format).toBeUndefined();
  });

  it('lets OpenRouter use the other free models when the first is busy, and never a paid one', async () => {
    fetchMock.mockResolvedValue(chat('{}'));
    await client({ fallbackModels: ['b/two:free', 'test/model:free', 'c/three:free', 'd/four:free'] }).llm.completeJson({ system: 's', user: 'u' });
    const body = JSON.parse((fetchMock.mock.calls[0][1] as { body: string }).body) as Record<string, unknown>;
    expect(body.models).toEqual(['test/model:free', 'b/two:free', 'c/three:free']);
    expect(body.model).toBeUndefined();
    expect(client({ fallbackModels: ['b/two'] }).llm.isConfigured()).toBe(false);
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
    expect(JSON.parse((fetchMock.mock.calls[0][1] as { body: string }).body).provider).toEqual({ data_collection: 'deny', max_price: { prompt: 0, completion: 0 } });
    await client({ zeroDataRetention: true }).llm.completeJson({ system: 's', user: 'u' });
    expect(JSON.parse((fetchMock.mock.calls[1][1] as { body: string }).body).provider).toEqual({ data_collection: 'deny', max_price: { prompt: 0, completion: 0 }, zdr: true });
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
    expect(result).toEqual({ data: { ok: true }, model: 'test/model:free' });
    const [url, init] = fetchMock.mock.calls[0] as [string, { headers: Record<string, string>; body: string }];
    expect(url).toBe('https://openrouter.test/api/v1/chat/completions');
    expect(init.headers.Authorization).toBe('Bearer test-key');
    expect(JSON.parse(init.body)).toMatchObject({ model: 'test/model:free', temperature: 0, response_format: { type: 'json_object' } });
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

  it('does not retry when the limit resets much later (daily limit), and reports the wait', async () => {
    const reset = String(Date.now() + 5 * 3_600_000);
    const inBody = { ok: false, status: 429, headers: { get: () => null }, json: async () => ({ error: { code: 429, metadata: { headers: { 'X-RateLimit-Reset': reset } } } }) };
    fetchMock.mockResolvedValue(inBody);
    const { llm, sleep } = client();
    const error = await llm.completeJson({ system: 's', user: 'u' }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(LlmRateLimitedError);
    expect((error as LlmRateLimitedError).retryAfterMs).toBeGreaterThan(4 * 3_600_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('never calls a model that is not free, and sends no paid fallback', async () => {
    for (const model of ['test/model', 'test/model:free-trial', 'test/model:nitro', ':free']) {
      expect(client({ model }).llm.isConfigured()).toBe(false);
      await expect(client({ model }).llm.completeJson({ system: 's', user: 'u' })).rejects.toBeInstanceOf(LlmNotConfiguredError);
    }
    expect(fetchMock).not.toHaveBeenCalled();
    fetchMock.mockResolvedValue(chat('{}'));
    await client().llm.completeJson({ system: 's', user: 'u' });
    const body = JSON.parse((fetchMock.mock.calls[0][1] as { body: string }).body) as Record<string, unknown>;
    expect(body.models).toBeUndefined();
    expect(body.provider).toMatchObject({ max_price: { prompt: 0, completion: 0 } });
  });

  it('switches itself off when the provider reports a cost', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '{}' } }], usage: { prompt_tokens: 5, completion_tokens: 2, cost: 0.01 } }) });
    const { llm } = client();
    const onUsage = jest.fn().mockResolvedValue(undefined);
    await llm.completeJson({ system: 's', user: 'u', onUsage });
    expect(onUsage).toHaveBeenCalledWith({ promptTokens: 5, completionTokens: 2, costUsd: 0.01 }, 'test/model:free');
    expect(llm.isConfigured()).toBe(false);
  });

  it('asks for the JSON schema when there is one, and for plain JSON when the model has no schema support', async () => {
    fetchMock.mockResolvedValue(chat('{}'));
    const schema = { name: 'x', description: 'X.', schema: { type: 'object' } };
    await client({ reasoningEffort: 'low' }).llm.completeJson({ system: 's', user: 'u', schema, maxTokens: 123 });
    await client({ jsonSchema: false }).llm.completeJson({ system: 's', user: 'u', schema });
    const bodies = fetchMock.mock.calls.map((c) => JSON.parse((c[1] as { body: string }).body) as Record<string, unknown>);
    expect(bodies[0]).toMatchObject({ max_tokens: 123, reasoning: { effort: 'low' }, response_format: { type: 'json_schema', json_schema: { name: 'x', strict: true } } });
    expect(bodies[1]).toMatchObject({ response_format: { type: 'json_object' } });
    expect(bodies[1].reasoning).toBeUndefined();
  });

  it('treats an upstream error inside an HTTP 200 answer as a failure', async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ error: { code: 502, message: 'upstream' } }) })
      .mockResolvedValueOnce(chat('{"ok":true}'));
    await expect(client().llm.completeJson({ system: 's', user: 'u' })).resolves.toMatchObject({ data: { ok: true } });
  });

  it('rejects an answer that was cut off at the token limit', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'length', message: { content: '{"a":1}' } }] }) });
    await expect(client().llm.completeJson({ system: 's', user: 'u' })).rejects.toThrow('cut off');
  });

  it('stops at the deadline instead of waiting for another attempt', async () => {
    fetchMock.mockResolvedValue(status(503));
    const { llm, sleep } = client();
    await expect(llm.completeJson({ system: 's', user: 'u', deadlineAt: Date.now() + 500 })).rejects.toBeInstanceOf(LlmUnavailableError);
    expect(sleep).not.toHaveBeenCalled();
    await expect(llm.completeJson({ system: 's', user: 'u', deadlineAt: Date.now() - 1 })).rejects.toThrow('time limit');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reports every attempt, so retries count towards the call limit', async () => {
    fetchMock.mockResolvedValueOnce(status(503)).mockResolvedValueOnce(chat('{}'));
    const onAttempt = jest.fn().mockResolvedValue(undefined);
    await client().llm.completeJson({ system: 's', user: 'u', onAttempt });
    expect(onAttempt).toHaveBeenCalledTimes(2);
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
  const mockResponse = (headers: Record<string, string>) => (name: string) => headers[name] ?? null;

  it('reads Retry-After as seconds', () => {
    expect(rateLimitRetryDelayMs(mockResponse({ 'Retry-After': '3' }))).toBe(3_000);
  });

  it('reads X-RateLimit-Reset as milliseconds until reset', () => {
    const now = 1_000;
    expect(rateLimitRetryDelayMs(mockResponse({ 'X-RateLimit-Reset': '15000' }), now)).toBe(14_000);
  });

  it('returns nothing for missing or invalid headers', () => {
    expect(rateLimitRetryDelayMs(mockResponse({}))).toBeUndefined();
    expect(rateLimitRetryDelayMs(mockResponse({ 'Retry-After': '-1' }))).toBeUndefined();
    expect(rateLimitRetryDelayMs(mockResponse({ 'X-RateLimit-Reset': String(500) }), 1_000)).toBeUndefined();
  });
});
