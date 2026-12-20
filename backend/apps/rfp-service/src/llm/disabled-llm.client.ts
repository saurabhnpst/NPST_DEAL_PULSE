import { LlmJsonResult, LlmProviderClient, LlmProviderRequest } from './llm-json.client';
import { LlmNotConfiguredError } from './llm.errors';

/** Explicit no-op provider when LLM_PROVIDER=disabled (manual/rule-based workflows only). */
export class DisabledLlmJsonClient extends LlmProviderClient {
  readonly name = 'disabled';
  readonly sendsDataOut = false;

  isConfigured(): boolean {
    return false;
  }

  modelId(): string | null {
    return null;
  }

  maxInputChars(): number | null {
    return null;
  }

  async completeJson(_request: LlmProviderRequest): Promise<LlmJsonResult> {
    throw new LlmNotConfiguredError();
  }
}
