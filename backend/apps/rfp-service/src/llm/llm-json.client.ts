import { PageTextInput } from '../field-mapping/extraction-provider.interface';

/** What an AI call is for; each purpose has its own on/off switch. */
export type LlmPurpose = 'fields' | 'requirements' | 'suggestions';

/** JSON schema the answer must follow (sent to providers that can enforce it). */
export interface LlmJsonSchema {
  name: string;
  /** What the answer is, in one or two sentences. */
  description: string;
  schema: Record<string, unknown>;
}

export interface LlmUsage {
  promptTokens: number;
  completionTokens: number;
  /** As reported by the provider; 0 for free and local models. */
  costUsd: number;
}

interface LlmPrompt {
  /** Instructions and rules. */
  system: string;
  /** The data to work on (RFP text, catalogue, ...). */
  user: string;
  maxTokens?: number;
  schema?: LlmJsonSchema;
}

/** One call as a provider sees it. */
export interface LlmProviderRequest extends LlmPrompt {
  /** Epoch ms after which no new attempt starts and a running one is cut off. */
  deadlineAt?: number;
  /** Runs before every HTTP attempt, retries included; throwing stops the call. */
  onAttempt?: () => Promise<void>;
  /** Runs for every answer that reports usage, also when the answer turns out unusable. */
  onUsage?: (usage: LlmUsage, model: string) => Promise<void>;
}

/** Which RFP the call is for and the page text the prompt was built from. */
export interface LlmCallContext {
  rfpId: string;
  purpose: LlmPurpose;
  pages: PageTextInput[];
  deadlineAt: number;
}

export interface LlmJsonRequest extends LlmPrompt {
  context: LlmCallContext;
}

export interface LlmJsonResult {
  /** Parsed JSON, not yet validated: callers narrow it with their own schema. */
  data: unknown;
  /** Model that actually answered (as reported by the provider). */
  model: string;
}

/** A provider (OpenRouter, Ollama, none). Only GuardedLlmClient talks to it. */
export abstract class LlmProviderClient {
  abstract readonly name: string;
  /** True when prompts leave this machine. */
  abstract readonly sendsDataOut: boolean;
  abstract isConfigured(): boolean;
  /** Model id used for new requests (for audit), or null when not configured. */
  abstract modelId(): string | null;
  /** Most prompt characters the provider accepts, or null when it sets no limit of its own. */
  abstract maxInputChars(): number | null;
  abstract completeJson(request: LlmProviderRequest): Promise<LlmJsonResult>;
}

/** What business code uses. Limits, privacy rules and usage logging are applied behind it. */
export abstract class LlmJsonClient {
  abstract isConfigured(purpose: LlmPurpose): boolean;
  abstract modelId(): string | null;
  /** Saved with each AI value, e.g. "openrouter-llm-v1". */
  abstract providerId(): string;
  /** `wanted`, or less when the provider accepts shorter prompts. */
  abstract inputChars(wanted: number): number;
  /** Latest time all AI calls of one job must be finished. */
  abstract newDeadline(): number;
  abstract completeJson(request: LlmJsonRequest): Promise<LlmJsonResult>;
}
