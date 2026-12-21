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
  const llm = { isConfigured: () => true, modelId: () => 'test/model', providerId: () => 'openrouter-llm-v1', inputChars: (n: number) => n, newDeadline: () => 0, completeJson: jest.fn().mockResolvedValue({ data, model: 'test/model' }) };
  return { extractor: new LlmFieldExtractorService(llm as never), llm };
}

describe('LlmFieldExtractorService', () => {
  it('keeps values the RFP states, with the page and a quote from the page itself', async () => {
    const { extractor } = build({ issuer_name: 'Example Cooperative Bank Ltd', submission_deadline: '15 January 2027' });
    const metadata = { provider: 'openrouter-llm-v1', model: 'test/model' };
    expect(await extractor.extract('rfp-1', PAGES, FIELDS)).toEqual([
      { fieldKey: 'issuer_name', value: 'Example Cooperative Bank Ltd', pageNumber: 1, confidence: 0.6, sourceExcerpt: expect.stringContaining('Issued by: Example Cooperative Bank Ltd'), metadata },
      { fieldKey: 'submission_deadline', value: '2027-01-15', pageNumber: 2, confidence: 0.6, sourceExcerpt: 'Last date for bid submission: 15 January 2027', metadata },
    ]);
  });

  it('asks for one text value per field', async () => {
    const { extractor, llm } = build({});
    await extractor.extract('rfp-1', PAGES, FIELDS);
    const { schema } = (llm.completeJson.mock.calls[0] as [{ schema: { schema: Record<string, unknown> } }])[0].schema;
    expect(schema).toMatchObject({ required: ['issuer_name', 'submission_deadline'], properties: { issuer_name: { description: 'Issuer' } } });
  });

  it('drops invented values, unknown fields and anything that is not text', async () => {
    const { extractor } = build({ issuer_name: 'Imaginary Bank', submission_deadline: '2027-02-15', bank_password: 'Issued by' });
    expect(await extractor.extract('rfp-1', PAGES, FIELDS)).toEqual([]);
    const { extractor: odd } = build({ issuer_name: { value: 'Example Cooperative Bank Ltd' }, submission_deadline: null });
    expect(await odd.extract('rfp-1', PAGES, FIELDS)).toEqual([]);
  });

  it('a malformed answer yields no candidates instead of failing', async () => {
    for (const answer of [{ something: 'else' }, ['x'], 'text', null]) {
      expect(await build(answer).extractor.extract('rfp-1', PAGES, FIELDS)).toEqual([]);
    }
  });

  it('does not call the provider for empty documents', async () => {
    const { extractor, llm } = build({ fields: [] });
    expect(await extractor.extract('rfp-1', [{ pageNumber: 1, text: '   ' }], FIELDS)).toEqual([]);
    expect(llm.completeJson).not.toHaveBeenCalled();
  });
});
