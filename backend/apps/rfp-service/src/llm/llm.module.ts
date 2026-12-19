import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { DisabledLlmJsonClient } from './disabled-llm.client';
import { LlmJsonClient } from './llm-json.client';
import llmProviderConfig from './llm-provider.config';
import { OpenRouterClient } from './openrouter.client';
import openRouterConfig from './openrouter.config';

/** Business code depends on LlmJsonClient only; provider is selected via LLM_PROVIDER. */
@Module({
  imports: [ConfigModule.forFeature(openRouterConfig), ConfigModule.forFeature(llmProviderConfig)],
  providers: [
    {
      provide: LlmJsonClient,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const provider = config.get<{ provider: string }>('llmProvider')?.provider ?? 'openrouter';
        if (provider === 'disabled') {
          return new DisabledLlmJsonClient();
        }
        return new OpenRouterClient(config);
      },
    },
  ],
  exports: [LlmJsonClient],
})
export class LlmModule {}
