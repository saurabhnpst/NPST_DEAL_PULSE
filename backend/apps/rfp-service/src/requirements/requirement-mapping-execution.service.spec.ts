import { SUGGESTION_RUN_STATUS } from '../common/constants/rfp-requirement.constants';
import { LlmCallLimitError } from '../llm/llm.errors';
import { RequirementMappingExecutionService } from './requirement-mapping-execution.service';

const PAGES = [
  { pageNumber: 1, textContent: 'R1. The solution shall support UPI payments from the mobile app.' },
  { pageNumber: 2, textContent: 'R2. The bidder shall provide support arrangements for three years.' },
];
const AI_DRAFT = { text: 'AI requirement', pageNumber: 1, clauseRef: null, category: null, evidence: null, method: 'LLM', textStatus: 'VERIFIED' };

function build(available: boolean, extractChunk: jest.Mock) {
  const jobRepo = { findOne: jest.fn().mockResolvedValue({ id: 'j', rfpId: 'r', documentId: 'd', status: 'QUEUED' }), update: jest.fn() };
  const requirementRepo = { find: jest.fn().mockResolvedValue([]), create: (x: object) => x, save: jest.fn(async (rows: object[]) => rows), delete: jest.fn() };
  const run = { status: SUGGESTION_RUN_STATUS.SUGGESTIONS_OFF, model: null, catalogueSnapshot: null, suggestions: new Map() };
  const service = new RequirementMappingExecutionService(
    jobRepo as never, requirementRepo as never, { create: jest.fn(), delete: jest.fn() } as never,
    { findOne: jest.fn().mockResolvedValue({ id: 'p', status: 'completed' }) } as never, { find: jest.fn().mockResolvedValue(PAGES) } as never, {} as never,
    { isAvailable: () => available, modelId: () => 'fake/model:free', chunkChars: (n: number) => n, newDeadline: () => 0, extractChunk } as never,
    { run: jest.fn().mockResolvedValue(run) } as never,
    { getOrThrow: () => ({ chunkChars: 70, maxRequirements: 300, suggestBatchSize: 20 }) } as never,
  );
  const finished = () => jobRepo.update.mock.calls[jobRepo.update.mock.calls.length - 1][1] as Record<string, unknown>;
  const methods = () => (requirementRepo.save.mock.calls[0][0] as Array<{ extractionMethod: string }>).map((r) => r.extractionMethod);
  return { service, finished, methods };
}

describe('RequirementMappingExecutionService', () => {
  it('AI part-way unavailable: those pages use the text rules, the run completes and says why', async () => {
    const t = build(true, jest.fn().mockResolvedValueOnce([AI_DRAFT]).mockRejectedValueOnce(new LlmCallLimitError(15)));
    await t.service.execute({ jobId: 'j' });
    expect(t.methods()).toEqual(['LLM', 'RULES']);
    expect(t.finished()).toMatchObject({ status: 'COMPLETED', errorCode: 'LLM_CALL_LIMIT', model: 'fake/model:free' });
  });

  it('AI off: text rules only, no problem reported', async () => {
    const extractChunk = jest.fn();
    const t = build(false, extractChunk);
    await t.service.execute({ jobId: 'j' });
    expect(extractChunk).not.toHaveBeenCalled();
    expect(t.methods()).toEqual(['RULES', 'RULES']);
    expect(t.finished()).toMatchObject({ status: 'COMPLETED', errorCode: null, model: null });
  });
});
