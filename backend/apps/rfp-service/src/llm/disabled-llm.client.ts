import { LlmJsonClient, LlmJsonRequest, LlmJsonResult } from './llm-json.client';
import { LlmNotConfiguredError } from './llm.errors';

/** Explicit no-op provider when LLM_PROVIDER=disabled (manual/rule-based workflows only). */
export class DisabledLlmJsonClient extends LlmJsonClient {
  isConfigured(): boolean {
    return false;
  }

  modelId(): string | null {
    return null;
  }

  async completeJson(_request: LlmJsonRequest): Promise<LlmJsonResult> {
    throw new LlmNotConfiguredError();
  }
}