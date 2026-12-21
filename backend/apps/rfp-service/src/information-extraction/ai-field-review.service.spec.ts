import { ConflictException } from '@nestjs/common';
import { RfpExtractedField } from '../entities/rfp-extracted-field.entity';
import { AiFieldReviewService } from './ai-field-review.service';

const field = (extra: Partial<RfpExtractedField>) => ({
  displayName: 'Issuer', extractedValue: 'Example Bank', reviewStatus: 'draft', metadataJson: { provider: 'openrouter-llm-v1' }, ...extra,
});

const check = (fields: object[], job: object | null = { id: 'job-1' }) =>
  new AiFieldReviewService({ findOne: jest.fn().mockResolvedValue(job) } as never, { find: jest.fn().mockResolvedValue(fields) } as never).assertReviewed('rfp-1');

describe('AiFieldReviewService', () => {
  it('names the AI-filled fields that nobody reviewed yet', async () => {
    const error = await check([field({}), field({ displayName: 'Deadline', reviewStatus: 'unresolved' })]).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictException);
    expect((error as Error).message).toContain('Issuer, Deadline');
  });

  it('passes once each AI value is accepted, corrected or cleared', async () => {
    const done = (['accepted', 'corrected', 'rejected', 'confirmed'] as const).map((reviewStatus) => field({ reviewStatus }));
    await expect(check(done)).resolves.toBeUndefined();
  });

  it('ignores rule-filled and empty fields, and RFPs that were never read', async () => {
    await expect(check([field({ metadataJson: { provider: 'rule-based-v1' } }), field({ extractedValue: null })])).resolves.toBeUndefined();
    await expect(check([], null)).resolves.toBeUndefined();
  });
});
