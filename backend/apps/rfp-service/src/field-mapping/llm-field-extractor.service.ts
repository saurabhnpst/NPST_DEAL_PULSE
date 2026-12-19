import { Injectable } from '@nestjs/common';
import {
  cappedString,
  objectArray,
  positiveInt,
  sourceContains,
  unitInterval,
} from '../llm/evidence';
import { LlmJsonClient } from '../llm/llm-json.client';
import { PageTextInput, RawExtractedCandidate } from './extraction-provider.interface';

export interface LlmFieldDefinition {
  fieldKey: string;
  displayName: string;
  dataType: string;
  category: string;
}

/** Header fields sit in the first pages; cap what is sent to the provider. */
const MAX_CHARS = Math.max(5_000, Number(process.env.RFP_LLM_FIELD_MAX_CHARS ?? 60_000));
const DEFAULT_CONFIDENCE = 0.6;

const SYSTEM_PROMPT = [
  'You extract tender/RFP header details for a sales team. Rules:',
  '- Use ONLY information stated in the provided pages. Never guess or infer missing values.',
  '- Omit a field entirely when the document does not state it.',
  '- "excerpt" must be copied verbatim from the page text (max 300 characters) and must contain the value.',
  '- "pageNumber" is the page the excerpt comes from.',
  '- Dates: ISO 8601 (YYYY-MM-DD or YYYY-MM-DDTHH:mm) when the full date is stated, otherwise as written.',
  '- "confidence" is 0..1, your certainty that the value is correct for that field.',
  'Answer with JSON only: {"fields":[{"fieldKey":"","value":"","pageNumber":1,"excerpt":"","confidence":0.0}]}',
].join('\n');

/**
 * LLM field mapping for lead / RFP autofill (OpenRouter). Every candidate must
 * quote text that exists on the cited page; anything else is dropped, so the
 * model cannot introduce values the RFP does not contain.
 */
@Injectable()
export class LlmFieldExtractorService {
  readonly providerId = 'openrouter-llm-v1';

  constructor(private readonly llm: LlmJsonClient) {}

  isAvailable(): boolean {
    return this.llm.isConfigured();
  }

  async extract(pages: PageTextInput[], fields: LlmFieldDefinition[]): Promise<RawExtractedCandidate[]> {
    const selected = this.selectPages(pages);
    if (selected.length === 0 || fields.length === 0) return [];
    const result = await this.llm.completeJson({ system: SYSTEM_PROMPT, user: this.buildUserPrompt(selected, fields) });
    return this.validate(result.data, selected, fields, result.model);
  }

  private selectPages(pages: PageTextInput[]): PageTextInput[] {
    const out: PageTextInput[] = [];
    let used = 0;
    for (const page of pages) {
      const text = page.text?.trim();
      if (!text) continue;
      if (used + text.length > MAX_CHARS && out.length > 0) break;
      out.push({ pageNumber: page.pageNumber, text: text.slice(0, MAX_CHARS) });
      used += text.length;
    }
    return out;
  }

  private buildUserPrompt(pages: PageTextInput[], fields: LlmFieldDefinition[]): string {
    const fieldList = fields.map((f) => ({ fieldKey: f.fieldKey, name: f.displayName, type: f.dataType, category: f.category }));
    const pageText = pages.map((p) => `--- PAGE ${p.pageNumber} ---\n${p.text}`).join('\n');
    return `FIELDS:\n${JSON.stringify(fieldList)}\n\nRFP PAGES:\n${pageText}`;
  }

  validate(
    data: unknown,
    pages: PageTextInput[],
    fields: LlmFieldDefinition[],
    model: string,
  ): RawExtractedCandidate[] {
    const known = new Set(fields.map((f) => f.fieldKey));
    const pageText = new Map(pages.map((p) => [p.pageNumber, p.text]));
    const seen = new Set<string>();
    const out: RawExtractedCandidate[] = [];
    for (const item of objectArray(data, 'fields')) {
      const fieldKey = cappedString(item.fieldKey, 64);
      const value = cappedString(item.value, 2_000);
      const pageNumber = positiveInt(item.pageNumber);
      const excerpt = cappedString(item.excerpt, 300);
      if (!fieldKey || !known.has(fieldKey) || seen.has(fieldKey) || !value || !pageNumber || !excerpt) continue;
      const text = pageText.get(pageNumber);
      if (!text || !sourceContains(text, excerpt)) continue;
      seen.add(fieldKey);
      const confidence = unitInterval(item.confidence) ?? DEFAULT_CONFIDENCE;
      out.push({ fieldKey, value, pageNumber, sourceExcerpt: excerpt, confidence, metadata: { provider: this.providerId, model } });
    }
    return out;
  }
}
