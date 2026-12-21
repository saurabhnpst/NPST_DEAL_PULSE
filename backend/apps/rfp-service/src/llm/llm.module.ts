import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import redisConfig from '../config/redis.config';
import { DisabledLlmJsonClient } from './disabled-llm.client';
import { GuardedLlmClient } from './guarded-llm.client';
import { LlmJsonClient, LlmProviderClient } from './llm-json.client';
import llmLimitsConfig, { LlmLimitsConfig } from './llm-limits.config';
import llmProviderConfig, { LlmProviderConfig } from './llm-provider.config';
import { LlmUsageStore, RedisLlmUsageStore } from './llm-usage.store';
import { OllamaClient } from './ollama.client';
import ollamaConfig from './ollama.config';
import { OpenRouterClient } from './openrouter.client';
import openRouterConfig from './openrouter.config';

export function createProvider(config: ConfigService): LlmProviderClient {
  switch (config.getOrThrow<LlmProviderConfig>('llmProvider').provider) {
    case 'openrouter': return new OpenRouterClient(config);
    case 'ollama': return new OllamaClient(config);
    default: return new DisabledLlmJsonClient();
  }
}

/** Business code depends on LlmJsonClient only, so no AI call can skip the guard. */
@Module({
  imports: [openRouterConfig, ollamaConfig, llmProviderConfig, llmLimitsConfig, redisConfig].map((c) => ConfigModule.forFeature(c)),
  providers: [
    { provide: LlmUsageStore, useClass: RedisLlmUsageStore },
    {
      provide: LlmJsonClient,
      inject: [ConfigService, LlmUsageStore],
      useFactory: (config: ConfigService, store: LlmUsageStore) =>
        new GuardedLlmClient(createProvider(config), store, config.getOrThrow<LlmLimitsConfig>('llmLimits')),
    },
  ],
  exports: [LlmJsonClient],
})
export class LlmModule {}
