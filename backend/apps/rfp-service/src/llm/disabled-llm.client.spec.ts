import { DisabledLlmJsonClient } from './disabled-llm.client';
import { LlmNotConfiguredError } from './llm.errors';

describe('DisabledLlmJsonClient', () => {
  it('reports not configured and refuses completions', async () => {
    const c = new DisabledLlmJsonClient();
    expect(c.isConfigured()).toBe(false);
    expect(c.modelId()).toBeNull();
    await expect(c.completeJson({ system: 'x', user: 'y' })).rejects.toMatchObject({ code: 'LLM_NOT_CONFIGURED' });
  });
});