import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';

jest.mock('../../../../libs/common/src/auth/presales-user', () => ({
  requirePresalesUser: jest.fn(async (_service: string, id: string) => ({ id, name: 'Pre-Sales person' })),
}));
import { requirePresalesUser } from '../../../../libs/common/src/auth/presales-user';
import { SynopsisWorkflowService } from './synopsis-workflow.service';

describe('SynopsisWorkflowService.accept', () => {
  const realFetch = global.fetch;
  let calls: { url: string; body: Record<string, unknown> }[];
  beforeEach(() => {
    calls = [];
    global.fetch = jest.fn(async (url: string, init: { body: string }) => {
      calls.push({ url, body: JSON.parse(init.body) });
      const data = url.endsWith('/opportunities') ? { data: { publicId: 'OPP-2026-00009' } } : { data: {} };
      return { ok: true, status: 200, text: async () => JSON.stringify(data) };
    }) as never;
  });
  afterAll(() => { global.fetch = realFetch; });

  let rfpDocuments: { linkDocumentsToOpportunity: jest.Mock };
  /** Stored row + a transaction mock that runs one at a time, like the row lock does. */
  const build = (rfp: Record<string, unknown>) => {
    const stored = { ...rfp };
    const rows = {
      findOne: jest.fn(async () => (stored.id ? { ...stored } : null)),
      save: jest.fn(async (x: Record<string, unknown>) => Object.assign(stored, x) && { ...stored }),
    };
    let queue: Promise<unknown> = Promise.resolve();
    const transaction = (work: (m: unknown) => Promise<unknown>) => {
      const run = queue.then(() => work({ getRepository: () => rows }));
      queue = run.catch(() => undefined);
      return run;
    };
    const repo = { manager: { transaction }, save: jest.fn(async (x) => x) };
    const rfps = { findOne: jest.fn().mockResolvedValue(rfp) };
    rfpDocuments = { linkDocumentsToOpportunity: jest.fn().mockResolvedValue(undefined) };
    const requirementReview = { finalSelections: jest.fn().mockResolvedValue([]) };
    const applySelections = {
      selectionsToOpportunityProducts: jest.fn((s: unknown[]) => s),
      apply: jest.fn().mockRejectedValue(new Error('no decisions')),
    };
    return new SynopsisWorkflowService(
      repo as never,
      rfps as never,
      rfpDocuments as never,
      requirementReview as never,
      applySelections as never,
    );
  };

  it('carries every synopsis product into the opportunity product slots', async () => {
    await build({ id: 'r1', title: 'UPI switch tender', synopsisStatus: 'Submitted', presalesOwnerId: '3', products: 'UPI; BBPS, IMPS', leadId: 'l1', dealSize: '5000000', submissionDeadline: new Date('2027-03-31T00:00:00.000+05:30') }).accept('r1', '3', '1');
    const create = calls.find((c) => c.url.endsWith('/opportunities'));
    expect(create?.body.products).toEqual([
      { productSlot: 1, productTsp: 'UPI', modules: [] },
      { productSlot: 2, productTsp: 'BBPS', modules: [] },
      { productSlot: 3, productTsp: 'IMPS', modules: [] },
    ]);
    expect(create?.body).toMatchObject({ presalesUserId: 3, presalesName: 'Pre-Sales person', closeDate: '2027-03-31' });
    expect(calls.some((c) => c.url.endsWith('/leads/l1/link-opportunity'))).toBe(true);
    expect(rfpDocuments.linkDocumentsToOpportunity).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'r1', opportunityId: 'OPP-2026-00009' }),
    );
  });

  it('accepting again retries the lead link without creating another opportunity', async () => {
    await build({ id: 'r1', title: 'T', synopsisStatus: 'Accepted', opportunityId: 'OPP-2026-00009', leadId: 'l1' }).accept('r1', undefined, '1');
    expect(calls.map((c) => c.url)).toEqual([expect.stringContaining('/leads/l1/link-opportunity')]);
    expect(rfpDocuments.linkDocumentsToOpportunity).toHaveBeenCalledTimes(1);
  });

  it('a failed document link never blocks the acceptance', async () => {
    const svc = build({ id: 'r1', title: 'T', synopsisStatus: 'Submitted', presalesOwnerId: '3', leadId: 'l1' });
    rfpDocuments.linkDocumentsToOpportunity.mockRejectedValue(new Error('down'));
    await expect(svc.accept('r1', undefined, '1')).resolves.toMatchObject({ synopsisStatus: 'Accepted' });
  });

  it('two accepts at the same moment create one opportunity and both get its id', async () => {
    const svc = build({ id: 'r1', title: 'T', synopsisStatus: 'Submitted', presalesOwnerId: '3', leadId: 'l1' });
    const [a, b] = await Promise.all([svc.accept('r1', '3', '3'), svc.accept('r1', '3', '3')]);
    expect(calls.filter((c) => c.url.endsWith('/opportunities'))).toHaveLength(1);
    expect([a.opportunityId, b.opportunityId]).toEqual(['OPP-2026-00009', 'OPP-2026-00009']);
  });

  it('a return after the accept is refused and leaves the synopsis accepted', async () => {
    const svc = build({ id: 'r1', title: 'T', synopsisStatus: 'Submitted', presalesOwnerId: '3' });
    const [accepted, returned] = await Promise.allSettled([svc.accept('r1', '3', '3'), svc.returnToSales('r1', 'too late')]);
    expect(accepted.status).toBe('fulfilled');
    expect(returned).toMatchObject({ status: 'rejected', reason: expect.any(ConflictException) });
  });

  it('the person Sales chose stays: accepting with another name, with none, or with someone no longer in Pre-Sales is refused', async () => {
    const submitted = { id: 'r1', title: 'T', synopsisStatus: 'Submitted' };
    await expect(build({ ...submitted, presalesOwnerId: '3' }).accept('r1', '8', '3')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(build(submitted).accept('r1', '3', '3')).rejects.toBeInstanceOf(ConflictException);
    (requirePresalesUser as jest.Mock).mockRejectedValueOnce(new BadRequestException('Choose a person from the Pre-Sales team'));
    await expect(build({ ...submitted, presalesOwnerId: '3' }).accept('r1', undefined, '3')).rejects.toBeInstanceOf(BadRequestException);
    expect(calls).toHaveLength(0);
  });

  it('only a submitted synopsis can be accepted', async () => {
    await expect(build({ id: 'r1', title: 'T', synopsisStatus: 'Draft' }).accept('r1', undefined)).rejects.toBeInstanceOf(ConflictException);
  });
});
