import { ConflictException, ServiceUnavailableException } from '@nestjs/common';
import { SUGGESTION_RUN_STATUS, SUGGESTION_STATUS } from '../common/constants/rfp-requirement.constants';
import { CatalogueProduct, CatalogueUnavailableError } from '../clients/catalogue.client';
import { LlmUnavailableError } from '../llm/llm.errors';
import { RequirementDecisionService } from './requirement-decision.service';
import { RequirementReviewService } from './requirement-review.service';
import { suggestByName } from './product-name-match';
import { RequirementSuggestionRunner } from './requirement-suggestion-runner';

const RFP = 'aaaa0001-0000-4000-8000-000000000001';
const REQ = 'bbbb0001-0000-4000-8000-000000000001';
const CATALOGUE: CatalogueProduct[] = [
  { id: '8', name: 'UPI', description: null, active: true, modules: [{ id: '101', name: 'Test Module A', description: null, active: true }] },
  { id: '11', name: 'BBPS', description: null, active: true, modules: [] },
];
const AI_UPI = { id: 'sug-1', requirementId: REQ, status: SUGGESTION_STATUS.SUGGESTED, productId: '8', productName: 'UPI', moduleId: '101', moduleName: 'Test Module A', confidence: 0.42 };

function decisionSetup(suggestion: object | null, catalogue: CatalogueProduct[] | Error = CATALOGUE) {
  const saved: Array<Record<string, unknown>> = [];
  const superseded: unknown[] = [];
  const manager = {
    update: jest.fn(async (_e: unknown, where: unknown) => { superseded.push(where); }),
    create: jest.fn((_e: unknown, row: Record<string, unknown>) => row),
    save: jest.fn(async (row: Record<string, unknown>) => { saved.push(row); return row; }),
  };
  const service = new RequirementDecisionService(
    { findOne: jest.fn().mockResolvedValue({ id: REQ, rfpId: RFP }) } as never,
    { findOne: jest.fn().mockResolvedValue(suggestion) } as never,
    { find: jest.fn() } as never,
    { transaction: jest.fn(async (fn: (m: typeof manager) => Promise<unknown>) => fn(manager)) } as never,
    { activeCatalogue: catalogue instanceof Error ? jest.fn().mockRejectedValue(catalogue) : jest.fn().mockResolvedValue(catalogue) } as never,
  );
  return { service, saved, superseded };
}

describe('Sales Manager decisions', () => {
  it('accepts the AI suggestion, recording who decided (low confidence does not matter)', async () => {
    const { service, saved, superseded } = decisionSetup(AI_UPI);
    await service.decide(RFP, REQ, { action: 'ACCEPT' }, 'user-1');
    expect(saved[0]).toMatchObject({ action: 'ACCEPTED', productId: '8', moduleId: '101', suggestionId: 'sug-1', decidedBy: 'user-1', decidedAt: expect.any(Date) });
    expect(superseded).toHaveLength(1);
  });

  it('choosing another product is CHANGED; the same one is ACCEPTED', async () => {
    const changed = decisionSetup(AI_UPI);
    await changed.service.decide(RFP, REQ, { action: 'SELECT', productId: '11', note: 'Bill payments' }, 'user-1');
    expect(changed.saved[0]).toMatchObject({ action: 'CHANGED', productId: '11', productName: 'BBPS', moduleId: null, note: 'Bill payments' });

    const same = decisionSetup(AI_UPI);
    await same.service.decide(RFP, REQ, { action: 'SELECT', productId: '8', moduleId: '101' }, 'user-1');
    expect(same.saved[0].action).toBe('ACCEPTED');
  });

  it('filling a product without an AI suggestion is MANUAL', async () => {
    const { service, saved } = decisionSetup({ id: 'sug-2', status: SUGGESTION_STATUS.NOT_AVAILABLE });
    await service.decide(RFP, REQ, { action: 'SELECT', productId: '8' }, 'user-1');
    expect(saved[0]).toMatchObject({ action: 'MANUAL', productId: '8', moduleId: null });
  });

  it('reject and clear leave the requirement without a product', async () => {
    const rejected = decisionSetup(AI_UPI);
    await rejected.service.decide(RFP, REQ, { action: 'REJECT' }, 'user-1');
    expect(rejected.saved[0]).toMatchObject({ action: 'REJECTED', productId: null, moduleId: null });
    const cleared = decisionSetup(null);
    await cleared.service.decide(RFP, REQ, { action: 'CLEAR' }, 'user-1');
    expect(cleared.saved[0]).toMatchObject({ action: 'CLEARED', productId: null });
  });

  it('keep records a reviewed requirement without a product', async () => {
    const { service, saved } = decisionSetup(null);
    await service.decide(RFP, REQ, { action: 'KEEP' }, 'user-1');
    expect(saved[0]).toMatchObject({ action: 'KEPT', productId: null, decidedBy: 'user-1' });
  });

  it('refuses products / modules outside the active catalogue', async () => {
    await expect(decisionSetup(AI_UPI).service.decide(RFP, REQ, { action: 'SELECT', productId: '999' }, 'u')).rejects.toBeInstanceOf(ConflictException);
    await expect(decisionSetup(AI_UPI).service.decide(RFP, REQ, { action: 'SELECT', productId: '11', moduleId: '101' }, 'u')).rejects.toBeInstanceOf(ConflictException);
    const deactivated = decisionSetup(AI_UPI, [CATALOGUE[1]]);
    await expect(deactivated.service.decide(RFP, REQ, { action: 'ACCEPT' }, 'u')).rejects.toThrow('not active in the product catalogue');
  });

  it('cannot accept or reject when the AI gave nothing to accept', async () => {
    await expect(decisionSetup(null).service.decide(RFP, REQ, { action: 'ACCEPT' }, 'u')).rejects.toBeInstanceOf(ConflictException);
    await expect(decisionSetup({ status: SUGGESTION_STATUS.DISCARDED_INVALID }).service.decide(RFP, REQ, { action: 'REJECT' }, 'u')).rejects.toBeInstanceOf(ConflictException);
  });

  it('catalogue outage gives a clear 503 instead of saving unchecked data', async () => {
    const { service, saved } = decisionSetup(AI_UPI, new CatalogueUnavailableError('timeout'));
    await expect(service.decide(RFP, REQ, { action: 'SELECT', productId: '8' }, 'u')).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(saved).toHaveLength(0);
  });
});

describe('Suggestion runner', () => {
  const reqs = [{ id: 'r1', requirementText: 'UPI switch', category: null }, { id: 'r2', requirementText: 'Daily reports', category: null }] as never[];
  const SOURCE = { rfpId: RFP, pages: [] };
  const build = (configured: boolean, catalogue: jest.Mock, batch: jest.Mock, suggestionsOff = false) =>
    new RequirementSuggestionRunner(
      { isConfigured: (purpose: string) => configured && !(suggestionsOff && purpose === 'suggestions'), modelId: () => (configured ? 'test/model' : null), newDeadline: () => 0 } as never,
      { activeCatalogue: catalogue } as never,
      { suggestBatch: batch } as never,
    );

  it('AI not configured: a requirement that names a product gets it, the rest are left for manual mapping', async () => {
    const run = await build(false, jest.fn().mockResolvedValue(CATALOGUE), jest.fn()).run(reqs, 10, SOURCE);
    expect(run.status).toBe(SUGGESTION_RUN_STATUS.AI_NOT_CONFIGURED);
    expect(run.suggestions.get('r1')).toMatchObject({ status: SUGGESTION_STATUS.SUGGESTED, productId: '8', productName: 'UPI', model: null, confidence: null });
    expect(run.suggestions.get('r2')).toMatchObject({ status: SUGGESTION_STATUS.NOT_AVAILABLE });
  });

  it('only suggestions switched off: says so, without an AI call', async () => {
    const batch = jest.fn();
    const run = await build(true, jest.fn().mockRejectedValue(new CatalogueUnavailableError('x')), batch, true).run(reqs, 10, SOURCE);
    expect(run.status).toBe(SUGGESTION_RUN_STATUS.SUGGESTIONS_OFF);
    expect(batch).not.toHaveBeenCalled();
  });

  it('catalogue unreachable: no AI call is made', async () => {
    const batch = jest.fn();
    const run = await build(true, jest.fn().mockRejectedValue(new CatalogueUnavailableError('x')), batch).run(reqs, 10, SOURCE);
    expect(run.status).toBe(SUGGESTION_RUN_STATUS.CATALOGUE_UNAVAILABLE);
    expect(batch).not.toHaveBeenCalled();
  });

  it('an OpenRouter timeout in one batch gives PARTIAL, the other batch keeps its suggestions', async () => {
    const batch = jest.fn()
      .mockResolvedValueOnce(new Map([[1, { status: SUGGESTION_STATUS.SUGGESTED, productId: '8' }]]))
      .mockRejectedValueOnce(new LlmUnavailableError('timeout'));
    const run = await build(true, jest.fn().mockResolvedValue(CATALOGUE), batch).run(reqs, 1, SOURCE);
    expect(run.status).toBe(SUGGESTION_RUN_STATUS.PARTIAL);
    expect(run.suggestions.get('r1')).toMatchObject({ status: SUGGESTION_STATUS.SUGGESTED });
    expect(run.suggestions.get('r2')).toMatchObject({ status: SUGGESTION_STATUS.NOT_AVAILABLE, rationale: expect.stringContaining('LLM_UNAVAILABLE') });
    expect(run.catalogueSnapshot).toEqual([{ id: '8', name: 'UPI', modules: [{ id: '101', name: 'Test Module A' }] }, { id: '11', name: 'BBPS', modules: [] }]);
  });
});

describe('suggestByName', () => {
  const product = (id: string, name: string): CatalogueProduct => ({ id, name, description: null, active: true, modules: [] });
  const catalogue = [product('1', 'UPI'), product('2', 'BBPS'), product('3', 'Superapp')];
  const named = (text: string) => suggestByName(text, catalogue);

  it('finds whole names in any case and spacing', () => {
    expect(named('Support upi collect requests')).toMatchObject({ productId: '1', evidence: 'upi', ambiguous: false });
    expect(named('One Super App for all')).toMatchObject({ productId: '3', evidence: 'Super App' });
  });

  it('takes the first of several and says it is ambiguous; never guesses', () => {
    expect(named('BBPS billers paid through UPI')).toMatchObject({ productId: '2', ambiguous: true, rationale: expect.stringContaining('BBPS and UPI') });
    expect(named('The occupier pays bills with digital payments')).toBeNull();
  });
});

describe('Final selections for the lead', () => {
  function reviewWith(decisions: Array<Record<string, unknown>>) {
    const job = { id: 'job-1' };
    const requirements = decisions.map((_, i) => ({ id: `r${i}` }));
    const service = new RequirementReviewService(
      { findOne: jest.fn().mockResolvedValue(job), save: jest.fn(), create: jest.fn() } as never,
      { find: jest.fn().mockResolvedValue(requirements) } as never,
      { find: jest.fn().mockResolvedValue([]) } as never,
      { find: jest.fn().mockResolvedValue(decisions.map((d, i) => ({ requirementId: `r${i}`, ...d }))) } as never,
      { add: jest.fn() } as never,
      {} as never,
      { getOrThrow: () => ({ queueRetryAttempts: 1, queueRetryBackoffMs: 1000 }) } as never,
    );
    return service;
  }

  it('uses only Sales Manager selections; rejected, cleared and undecided requirements add nothing', async () => {
    const service = reviewWith([
      { action: 'ACCEPTED', productId: '8', productName: 'UPI', moduleId: '101', moduleName: 'Test Module A' },
      { action: 'CHANGED', productId: '8', productName: 'UPI', moduleId: null, moduleName: null },
      { action: 'MANUAL', productId: '11', productName: 'BBPS' },
      { action: 'REJECTED', productId: null },
      { action: 'CLEARED', productId: null },
    ]);
    expect(await service.finalSelections(RFP)).toEqual([
      { productId: '8', productName: 'UPI', modules: [{ moduleId: '101', moduleName: 'Test Module A' }], requirementCount: 2 },
      { productId: '11', productName: 'BBPS', modules: [], requirementCount: 1 },
    ]);
  });

  it('nothing reviewed yet: empty selection (lead creation is still allowed)', async () => {
    expect(await reviewWith([]).finalSelections(RFP)).toEqual([]);
  });
});
