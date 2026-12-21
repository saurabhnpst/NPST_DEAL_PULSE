import { ConfigService } from '@nestjs/config';
import { parseProvider } from './llm-provider.config';
import { isLocalModel, OllamaClient } from './ollama.client';
import { OllamaConfig } from './ollama.config';

const CONFIG: OllamaConfig = { baseUrl: 'http://127.0.0.1:11434', model: 'test:4b', timeoutMs: 1_000, maxRetries: 0, contextTokens: 8_192 };
const client = (extra: Partial<OllamaConfig> = {}) =>
  new OllamaClient({ getOrThrow: () => ({ ...CONFIG, ...extra }) } as unknown as ConfigService, jest.fn().mockResolvedValue(undefined));
const answer = (body: object) => ({ ok: true, status: 200, json: async () => body });

/** Mock only: no local model is installed or started. */
describe('OllamaClient', () => {
  const realFetch = global.fetch;
  let fetchMock: jest.Mock;
  beforeEach(() => { fetchMock = jest.fn(); global.fetch = fetchMock as unknown as typeof fetch; });
  afterAll(() => { global.fetch = realFetch; });

  it('is on only for a model that runs on this machine', () => {
    expect(client().isConfigured()).toBe(true);
    expect(client({ model: undefined }).isConfigured()).toBe(false);
    expect(client({ baseUrl: 'http://192.168.1.20:11434' }).isConfigured()).toBe(false);
    expect(isLocalModel('http://localhost:11434', 'big:120b-cloud')).toBe(false);
    expect(isLocalModel('not a url', 'x')).toBe(false);
  });

  it('asks for the schema without thinking and reports usage at no cost', async () => {
    fetchMock.mockResolvedValue(answer({ model: 'test:4b', message: { content: '{"a":1}' }, prompt_eval_count: 20, eval_count: 4 }));
    const onUsage = jest.fn().mockResolvedValue(undefined);
    const schema = { name: 'x', description: 'X.', schema: { type: 'object' } };
    await expect(client().completeJson({ system: 's', user: 'u', schema, onUsage })).resolves.toEqual({ data: { a: 1 }, model: 'test:4b' });
    const [url, init] = fetchMock.mock.calls[0] as [string, { body: string }];
    expect(url).toBe('http://127.0.0.1:11434/api/chat');
    expect(JSON.parse(init.body)).toMatchObject({ think: false, stream: false, format: { type: 'object' }, options: { num_ctx: 8_192 } });
    expect(onUsage).toHaveBeenCalledWith({ promptTokens: 20, completionTokens: 4, costUsd: 0 }, 'test:4b');
  });

  it('reports a stopped Ollama and a prompt that did not fit', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    await expect(client().completeJson({ system: 's', user: 'u' })).rejects.toMatchObject({ code: 'LLM_UNAVAILABLE' });
    fetchMock.mockResolvedValueOnce(answer({ message: { content: '{}' }, prompt_eval_count: 8_000 }));
    await expect(client().completeJson({ system: 's', user: 'u' })).rejects.toThrow('did not fit');
  });

  it('an unknown provider name switches AI off', () => {
    expect([undefined, 'OpenRouter', 'ollama', 'disabled', 'openai'].map(parseProvider)).toEqual(['openrouter', 'openrouter', 'ollama', 'disabled', 'disabled']);
  });
});
