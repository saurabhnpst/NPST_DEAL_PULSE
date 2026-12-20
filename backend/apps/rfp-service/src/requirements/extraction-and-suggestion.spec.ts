import { SUGGESTION_STATUS } from '../common/constants/rfp-requirement.constants';
import { CatalogueProduct } from '../clients/catalogue.client';
import { chunkPages, LlmRequirementExtractorService } from './llm-requirement-extractor.service';
import { LlmProductSuggesterService } from './llm-product-suggester.service';
import { SYNTHETIC_AMBIGUOUS_MULTI_DOMAIN_PAGE_TEXT } from '../field-mapping/synthetic-ambiguous-multi-domain.fixture';
import { SYNTHETIC_UNIFIED_PAYMENTS_PAGE_TEXT } from '../field-mapping/synthetic-unified-payments.fixture';
import { splitRequirements } from './rule-requirement-splitter';

/** Fictitious catalogue: real product names, test-only module names. */
const CATALOGUE: CatalogueProduct[] = [
  { id: '8', name: 'UPI', description: null, active: true, modules: [{ id: '101', name: 'Test Module A', description: null, active: true }] },
  { id: '11', name: 'BBPS', description: null, active: true, modules: [] },
];

const llmReturning = (data: unknown) => ({
  isConfigured: () => true,
  modelId: () => 'test/model',
  providerId: () => 'openrouter-llm-v1',
  completeJson: jest.fn().mockResolvedValue({ data, model: 'test/model' }),
});

describe('rule-based requirement extraction (fallback)', () => {
  const pages = [
    { pageNumber: 3, text: '4 Scope. 4.1 The bidder shall provide a UPI switch with 2000 TPS peak capacity. 4.2 The system must support BBPS biller onboarding. Note: this page is informative.' },
    { pageNumber: 4, text: '• Vendor is required to provide 24x7 support for three years. • The bidder shall provide a UPI switch with 2000 TPS peak capacity.' },
  ];

  it('keeps obligation sentences verbatim with page and clause, without duplicates', () => {
    const out = splitRequirements(pages, 100);
    expect(out.map((r) => [r.pageNumber, r.clauseRef])).toEqual([[3, '4.1'], [3, '4.2'], [4, null]]);
    expect(out[0]).toMatchObject({ method: 'RULES', textStatus: 'VERIFIED', category: null });
    expect(out[0].text).toContain('shall provide a UPI switch');
  });

  it('respects the maximum for large RFPs', () => {
    expect(splitRequirements(pages, 2)).toHaveLength(2);
  });

  it('extracts six R1–R6 rows without standalone Q clauses on ambiguous multi-domain fixture', () => {
    const out = splitRequirements([{ pageNumber: 1, text: SYNTHETIC_AMBIGUOUS_MULTI_DOMAIN_PAGE_TEXT }], 50);
    expect(out).toHaveLength(6);
    expect(out.map((r) => r.clauseRef)).toEqual(['R1', 'R2', 'R3', 'R4', 'R5', 'R6']);
    expect(out[5].text.toLowerCase()).not.toContain('q1.');
    expect(out[5].text).toContain('partner onboarding');
  });

  it('preserves R1–R9 clause labels on the synthetic unified payments fixture', () => {
    const out = splitRequirements([{ pageNumber: 1, text: SYNTHETIC_UNIFIED_PAYMENTS_PAGE_TEXT }], 50);
    expect(out).toHaveLength(9);
    expect(out.map((r) => r.clauseRef)).toEqual([
      'R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9',
    ]);
    expect(out.every((r) => r.method === 'RULES' && r.textStatus === 'VERIFIED')).toBe(true);
    expect(out[0].evidence).toBe('R1.');
    expect(out[0].text).toContain('shall support initiation of UPI');
    expect(out[8].text).toContain('support arrangements');
  });
});

describe('LLM requirement extraction', () => {
  const pages = [{ pageNumber: 5, text: '5.1 The solution shall integrate with the core banking system over ISO 8583.' }];

  it('marks verbatim text VERIFIED and paraphrased text UNVERIFIED; drops unknown pages', async () => {
    const llm = llmReturning({ requirements: [
      { text: 'The solution shall integrate with the core banking system over ISO 8583.', pageNumber: 5, clauseRef: '5.1', category: 'Integration', evidence: 'over ISO 8583' },
      { text: 'Integrate with CBS', pageNumber: 5, category: 'made-up', evidence: 'not in the page' },
      { text: 'Requirement from a page we never sent', pageNumber: 99 },
    ] });
    const out = await new LlmRequirementExtractorService(llm as never).extractChunk('rfp-1', pages, 0);
    expect(out).toEqual([
      expect.objectContaining({ clauseRef: '5.1', category: 'integration', evidence: 'over ISO 8583', textStatus: 'VERIFIED', method: 'LLM' }),
      expect.objectContaining({ text: 'Integrate with CBS', category: null, evidence: null, textStatus: 'UNVERIFIED' }),
    ]);
  });

  it('chunks long RFPs by character budget', () => {
    const many = Array.from({ length: 5 }, (_, i) => ({ pageNumber: i + 1, text: 'x'.repeat(3000) }));
    expect(chunkPages(many, 7000).map((c) => c.map((p) => p.pageNumber))).toEqual([[1, 2], [3, 4], [5]]);
  });
});

describe('AI product/module suggestions (catalogue validation)', () => {
  const batch = [
    { ref: 1, text: 'The bidder shall provide a UPI switch with 2000 TPS', category: 'technical' },
    { ref: 2, text: 'Support bill payments through BBPS', category: 'functional' },
    { ref: 3, text: 'Provide a loyalty points engine', category: 'functional' },
    { ref: 4, text: 'Quarterly DR drills', category: 'support' },
    { ref: 5, text: 'Dispute handling', category: 'functional' },
  ];

  it('keeps valid catalogue ids and persists confidence; never trusts invented ids', () => {
    const suggester = new LlmProductSuggesterService(llmReturning({}) as never);
    const out = suggester.validate({ suggestions: [
      { ref: 1, productId: '8', moduleId: '101', confidence: 0.87, rationale: 'UPI switch', evidence: 'UPI switch', ambiguous: false },
      { ref: 2, productId: '11', moduleId: '101', confidence: 1.7, evidence: 'invented quote' },
      { ref: 3, productId: 'LOYALTY-PRO', confidence: 0.9, rationale: 'Loyalty' },
      { ref: 4, productId: null, confidence: 0.2, ambiguous: true },
      { ref: 1, productId: '11' },
    ] }, batch, CATALOGUE, 'test/model');

    expect(out.get(1)).toMatchObject({ status: SUGGESTION_STATUS.SUGGESTED, productId: '8', productName: 'UPI', moduleId: '101', moduleName: 'Test Module A', confidence: 0.87, evidence: 'UPI switch' });
    expect(out.get(2)).toMatchObject({ status: SUGGESTION_STATUS.SUGGESTED, productId: '11', moduleId: null, confidence: 1, evidence: null });
    expect(out.get(2)?.invalidReference).toContain('not a module of BBPS');
    expect(out.get(3)).toMatchObject({ status: SUGGESTION_STATUS.DISCARDED_INVALID, productId: null, productName: null, invalidReference: 'product LOYALTY-PRO' });
    expect(out.get(4)).toMatchObject({ status: SUGGESTION_STATUS.UNCLASSIFIED, productId: null, ambiguous: true, confidence: 0.2 });
    expect(out.get(5)).toMatchObject({ status: SUGGESTION_STATUS.UNCLASSIFIED, rationale: 'No suggestion returned for this requirement' });
  });

  it('a product name instead of an id is treated as invented', () => {
    const suggester = new LlmProductSuggesterService(llmReturning({}) as never);
    const out = suggester.validate({ suggestions: [{ ref: 1, productId: 'UPI' }] }, batch.slice(0, 1), CATALOGUE, 'm');
    expect(out.get(1)?.status).toBe(SUGGESTION_STATUS.DISCARDED_INVALID);
  });

  it('sends the live catalogue to the model', async () => {
    const llm = llmReturning({ suggestions: [] });
    await new LlmProductSuggesterService(llm as never).suggestBatch(batch.slice(0, 1), CATALOGUE, { rfpId: 'rfp-1', purpose: 'suggestions', pages: [], deadlineAt: 0 });
    const prompt = (llm.completeJson.mock.calls[0][0] as { user: string }).user;
    expect(prompt).toContain('"id":"8","name":"UPI"');
    expect(prompt).toContain('Test Module A');
  });
});
