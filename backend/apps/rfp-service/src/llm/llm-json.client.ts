export interface LlmJsonRequest {
  /** Instructions and rules. */
  system: string;
  /** The data to work on (RFP text, catalogue, ...). */
  user: string;
  maxTokens?: number;
}

export interface LlmJsonResult {
  /** Parsed JSON, not yet validated: callers narrow it with their own schema. */
  data: unknown;
  /** Model that actually answered (as reported by the provider). */
  model: string;
}

/** Provider-neutral contract; OpenRouterClient is the only implementation. */
export abstract class LlmJsonClient {
  abstract isConfigured(): boolean;
  /** Model id used for new requests (for audit), or null when not configured. */
  abstract modelId(): string | null;
  abstract completeJson(request: LlmJsonRequest): Promise<LlmJsonResult>;
}
