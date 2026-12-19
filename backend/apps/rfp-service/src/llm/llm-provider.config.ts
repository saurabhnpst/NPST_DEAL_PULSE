import { registerAs } from '@nestjs/config';

export type LlmProviderId = 'openrouter' | 'disabled';

export interface LlmProviderConfig {
  provider: LlmProviderId;
}

export default registerAs(
  'llmProvider',
  (): LlmProviderConfig => {
    const raw = (process.env.LLM_PROVIDER || 'openrouter').trim().toLowerCase();
    const provider: LlmProviderId = raw === 'disabled' ? 'disabled' : 'openrouter';
    return { provider };
  },
);