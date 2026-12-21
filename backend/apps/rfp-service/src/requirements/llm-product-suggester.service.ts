import { Injectable } from '@nestjs/common';
import { SUGGESTION_STATUS, SuggestionStatus } from '../common/constants/rfp-requirement.constants';
import { CatalogueProduct } from '../clients/catalogue.client';
import { cappedString, objectArray, positiveInt, sourceContains, unitInterval } from '../llm/evidence';
import { LlmCallContext, LlmJsonClient, LlmJsonSchema } from '../llm/llm-json.client';

export interface SuggestionInput {
  /** 1-based position in the batch; the model answers with this ref. */
  ref: number;
  text: string;
  category: string | null;
}

export interface SuggestionDraft {
  status: SuggestionStatus;
  productId: string | null;
  productName: string | null;
  moduleId: string | null;
  moduleName: string | null;
  confidence: number | null;
  rationale: string | null;
  evidence: string | null;
  ambiguous: boolean;
  invalidReference: string | null;
  model: string | null;
}

const MAX_ANSWER_TOKENS = 12_000;
const NULLABLE_STRING = { type: ['string', 'null'] };

const ANSWER_SCHEMA: LlmJsonSchema = {
  name: 'product_suggestions',
  description: 'For every requirement (by its ref), the id of the catalogue product that best addresses it, or null when none fits.',
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['suggestions'],
    properties: {
      suggestions: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['ref', 'productId', 'moduleId', 'confidence', 'rationale', 'evidence', 'ambiguous'],
          properties: {
            ref: { type: 'integer' },
            productId: NULLABLE_STRING,
            moduleId: NULLABLE_STRING,
            confidence: { type: 'number' },
            rationale: { type: 'string' },
            evidence: NULLABLE_STRING,
            ambiguous: { type: 'boolean' },
          },
        },
      },
    },
  },
};

const SYSTEM_PROMPT = [
  'You suggest which NPST product (and module) best addresses each RFP requirement. Rules:',
  '- Use ONLY products and modules from the CATALOGUE, by their exact "id". Never invent products or modules.',
  '- "moduleId" only when a module of THAT product clearly matches; otherwise null.',
  '- When no catalogue product fits, set "productId": null.',
  '- "ambiguous": true when several products could reasonably apply or the requirement is unclear.',
  '- "confidence": 0..1, your certainty. "rationale": one or two sentences (max 300 characters).',
  '- "evidence": the words of the requirement that led to the suggestion, copied verbatim, or null.',
  'Answer with JSON only: {"suggestions":[{"ref":1,"productId":null,"moduleId":null,"confidence":0.0,"rationale":"","evidence":null,"ambiguous":false}]}',
].join('\n');

export const emptySuggestion = (status: SuggestionStatus, model: string | null, rationale: string | null = null): SuggestionDraft => ({
  status,
  productId: null,
  productName: null,
  moduleId: null,
  moduleName: null,
  confidence: null,
  rationale,
  evidence: null,
  ambiguous: false,
  invalidReference: null,
  model,
});

/** Catalogue as the model sees it: ids, names, descriptions. */
function catalogueForPrompt(catalogue: CatalogueProduct[]): unknown[] {
  return catalogue.map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    modules: p.modules.map((m) => ({ id: m.id, name: m.name, description: m.description })),
  }));
}

/**
 * AI product/module suggestions against the live catalogue. Every id the model
 * returns is checked here: unknown products are discarded (kept for audit as
 * DISCARDED_INVALID) and a module that is not under the chosen product is dropped.
 */
@Injectable()
export class LlmProductSuggesterService {
  constructor(private readonly llm: LlmJsonClient) {}

  async suggestBatch(
    batch: SuggestionInput[],
    catalogue: CatalogueProduct[],
    context: LlmCallContext,
  ): Promise<Map<number, SuggestionDraft>> {
    const user = `CATALOGUE:\n${JSON.stringify(catalogueForPrompt(catalogue))}\n\nREQUIREMENTS:\n${JSON.stringify(batch)}`;
    const result = await this.llm.completeJson({ system: SYSTEM_PROMPT, user, maxTokens: MAX_ANSWER_TOKENS, schema: ANSWER_SCHEMA, context });
    return this.validate(result.data, batch, catalogue, result.model);
  }

  validate(data: unknown, batch: SuggestionInput[], catalogue: CatalogueProduct[], model: string): Map<number, SuggestionDraft> {
    const byRef = new Map(batch.map((b) => [b.ref, b]));
    const out = new Map<number, SuggestionDraft>();
    for (const item of objectArray(data, 'suggestions')) {
      const ref = positiveInt(item.ref);
      const input = ref ? byRef.get(ref) : undefined;
      if (!ref || !input || out.has(ref)) continue;
      out.set(ref, this.toDraft(item, input, catalogue, model));
    }
    for (const b of batch) {
      if (!out.has(b.ref)) out.set(b.ref, emptySuggestion(SUGGESTION_STATUS.UNCLASSIFIED, model, 'No suggestion returned for this requirement'));
    }
    return out;
  }

  private toDraft(item: Record<string, unknown>, input: SuggestionInput, catalogue: CatalogueProduct[], model: string): SuggestionDraft {
    const base = {
      confidence: unitInterval(item.confidence) ?? null,
      rationale: cappedString(item.rationale, 500) ?? null,
      evidence: this.evidence(item.evidence, input.text),
      ambiguous: item.ambiguous === true,
      model,
    };
    const rawProduct = item.productId == null ? undefined : String(item.productId).trim();
    if (!rawProduct) return { ...emptySuggestion(SUGGESTION_STATUS.UNCLASSIFIED, model), ...base };
    const product = catalogue.find((p) => p.id === rawProduct);
    if (!product) {
      return { ...emptySuggestion(SUGGESTION_STATUS.DISCARDED_INVALID, model), ...base, invalidReference: `product ${rawProduct.slice(0, 200)}` };
    }
    const rawModule = item.moduleId == null ? undefined : String(item.moduleId).trim();
    const module = rawModule ? product.modules.find((m) => m.id === rawModule) : undefined;
    return {
      ...base,
      status: SUGGESTION_STATUS.SUGGESTED,
      productId: product.id,
      productName: product.name,
      moduleId: module?.id ?? null,
      moduleName: module?.name ?? null,
      invalidReference: rawModule && !module ? `module ${rawModule.slice(0, 200)} (not a module of ${product.name})` : null,
    };
  }

  private evidence(value: unknown, requirementText: string): string | null {
    const quote = cappedString(value, 300);
    return quote && sourceContains(requirementText, quote) ? quote : null;
  }
}
