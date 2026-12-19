import { BadRequestException } from '@nestjs/common';
import { OpportunityPoService } from './opportunity-po.service';

describe('OpportunityPoService.saveReceipt (PO number / file only)', () => {
  const build = (stage: string) => {
    const row: Record<string, unknown> = { id: '7', publicId: 'OPP-2026-00007', stage, poReceived: null, poDate: null, poValue: null };
    const repo = { findOneByOrFail: jest.fn().mockResolvedValue(row), save: jest.fn() };
    const dataSource = { transaction: (fn: (m: unknown) => Promise<void>) => fn({ getRepository: () => repo }) };
    const opportunities = { findEntity: jest.fn().mockResolvedValue(row), findOne: jest.fn().mockResolvedValue(row) };
    const events = { publishInTransaction: jest.fn() };
    const refs = { validateDocumentId: jest.fn().mockResolvedValue({ ok: true }) };
    const svc = new OpportunityPoService(dataSource as never, opportunities as never, refs as never, events as never);
    return { svc, row };
  };

  it('stores the PO number without marking the PO as received (Closed Won is coupled with PO receipt)', async () => {
    const { svc, row } = build('Negotiation');
    await svc.saveReceipt('7', { poNumber: ' PO/2027/031 ' });
    expect(row).toMatchObject({ poNumber: 'PO/2027/031', poReceived: null, poDate: null, poValue: null });
  });

  it('refuses a PO on a Closed Lost or No Bid opportunity', async () => {
    await expect(build('Closed Lost').svc.saveReceipt('7', { poNumber: 'X' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(build('No Bid').svc.saveReceipt('7', { poNumber: 'X' })).rejects.toBeInstanceOf(BadRequestException);
  });
});
