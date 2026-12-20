import { registerAs } from '@nestjs/config';

export type LlmProviderId = 'openrouter' | 'ollama' | 'disabled';

export interface LlmProviderConfig {
  provider: LlmProviderId;
}

/** An unknown value switches AI off rather than guessing a provider. */
export function parseProvider(raw: string | undefined): LlmProviderId {
  const value = raw?.trim().toLowerCase() || 'openrouter';
  return value === 'openrouter' || value === 'ollama' ? value : 'disabled';
}

export default registerAs(
  'llmProvider',
  (): LlmProviderConfig => ({ provider: parseProvider(process.env.LLM_PROVIDER) }),
);
