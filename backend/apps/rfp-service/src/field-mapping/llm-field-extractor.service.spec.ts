import { LlmFieldExtractorService } from './llm-field-extractor.service';

const FIELDS = [
  { fieldKey: 'issuer_name', displayName: 'Issuer', dataType: 'string', category: 'client_tender' },
  { fieldKey: 'submission_deadline', displayName: 'Submission Deadline', dataType: 'date', category: 'submission' },
];
const PAGES = [
  { pageNumber: 1, text: 'REQUEST FOR PROPOSAL\nIssued by:   Example Cooperative Bank Ltd' },
  { pageNumber: 2, text: 'Last date for bid submission: 15 January 2027' },
];

function build(data: unknown) {
  const llm = { isConfigured: () => true, modelId: () => 'test/model', completeJson: jest.fn().mockResolvedValue({ data, model: 'test/model' }) };
  return { extractor: new LlmFieldExtractorService(llm as never), llm };
}

describe('LlmFieldExtractorService', () => {
  it('keeps values whose excerpt is really on the cited page', async () => {
    const { extractor } = build({ fields: [
      { fieldKey: 'issuer_name', value: 'Example Cooperative Bank Ltd', pageNumber: 1, excerpt: 'Issued by: Example Cooperative Bank Ltd', confidence: 0.92 },
      { fieldKey: 'submission_deadline', value: '2027-01-15', pageNumber: '2', excerpt: 'bid submission: 15 January 2027', confidence: '0.8' },
    ] });
    const out = await extractor.extract(PAGES, FIELDS);
    expect(out).toEqual([
      expect.objectContaining({ fieldKey: 'issuer_name', pageNumber: 1, confidence: 0.92, metadata: { provider: 'openrouter-llm-v1', model: 'test/model' } }),
      expect.objectContaining({ fieldKey: 'submission_deadline', value: '2027-01-15', pageNumber: 2, confidence: 0.8 }),
    ]);
  });

  it('drops invented values: excerpt not in the document, wrong page, unknown field', async () => {
    const { extractor } = build({ fields: [
      { fieldKey: 'issuer_name', value: 'Imaginary Bank', pageNumber: 1, excerpt: 'Issued by: Imaginary Bank' },
      { fieldKey: 'submission_deadline', value: '2027-01-15', pageNumber: 1, excerpt: 'bid submission: 15 January 2027' },
      { fieldKey: 'bank_password', value: 'x', pageNumber: 1, excerpt: 'Issued by' },
      'not an object',
    ] });
    expect(await extractor.extract(PAGES, FIELDS)).toEqual([]);
  });

  it('a malformed answer yields no candidates instead of failing', async () => {
    const { extractor } = build({ something: 'else' });
    expect(await extractor.extract(PAGES, FIELDS)).toEqual([]);
  });

  it('does not call the provider for empty documents', async () => {
    const { extractor, llm } = build({ fields: [] });
    expect(await extractor.extract([{ pageNumber: 1, text: '   ' }], FIELDS)).toEqual([]);
    expect(llm.completeJson).not.toHaveBeenCalled();
  });
});
