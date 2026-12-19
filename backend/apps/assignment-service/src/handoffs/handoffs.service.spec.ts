import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { HandoffsService } from './handoffs.service';
import { PresalesHandoff } from '../entities';
import { HANDOFF_STATUS } from '../common/statuses';
import { LookupService } from '../common/lookup.service';
import { HistoryService } from '../history/history.service';
import { AssignmentEventPublisher } from '../events/assignment-event.publisher';
import { MockNotificationClient } from '../integrations/notification.client';
import { MockOpportunityClient } from '../integrations/opportunity.client';

describe('HandoffsService resubmit authorization', () => {
  const returnedHandoff: PresalesHandoff = {
    id: '10',
    title: 'Test',
    status: HANDOFF_STATUS.RETURNED,
    requestedByUserId: '1',
    requestedByName: 'Sales',
  } as PresalesHandoff;

  let service: HandoffsService;
  let repo: jest.Mocked<Pick<Repository<PresalesHandoff>, 'findOneBy'>>;
  let lookup: jest.Mocked<Pick<LookupService, 'activeUser'>>;
  let dataSource: DataSource;

  const user = (id: string, roles: string[]) => ({ id, name: `User ${id}`, active: true, roles });

  const buildManager = (row: PresalesHandoff) => ({
    save: jest.fn().mockImplementation(async (h) => h),
    getRepository: () => ({
      findOne: jest.fn().mockResolvedValue({ ...row }),
    }),
  });

  beforeEach(() => {
    repo = { findOneBy: jest.fn().mockResolvedValue({ ...returnedHandoff }) };
    lookup = { activeUser: jest.fn() };
    dataSource = {
      transaction: jest.fn((fn) => fn(buildManager(returnedHandoff))),
    } as unknown as DataSource;

    service = new HandoffsService(
      repo as unknown as Repository<PresalesHandoff>,
      dataSource,
      lookup as unknown as LookupService,
      new MockNotificationClient(),
      new MockOpportunityClient(),
      { record: jest.fn() } as unknown as HistoryService,
      { publish: jest.fn() } as unknown as AssignmentEventPublisher,
    );
  });

  it('allows Sales to resubmit a RETURNED handoff', async () => {
    lookup.activeUser.mockResolvedValue(user('2', ['sales']));
    const out = await service.resubmit('10', 'updated scope', 2);
    expect(out.status).toBe(HANDOFF_STATUS.REQUESTED);
  });

  it('allows the original requester to resubmit', async () => {
    lookup.activeUser.mockResolvedValue(user('1', ['pl_head']));
    const out = await service.resubmit('10', 'clarification', 1);
    expect(out.status).toBe(HANDOFF_STATUS.REQUESTED);
  });

  it('forbids P&L Head who is not the requester', async () => {
    lookup.activeUser.mockResolvedValue(user('2', ['pl_head']));
    await expect(service.resubmit('10', 'nope', 2)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('forbids Pre-Sales/Solution who is not the requester', async () => {
    lookup.activeUser.mockResolvedValue(user('3', ['presales']));
    await expect(service.resubmit('10', 'nope', 3)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('forbids unrelated authenticated user (not Sales on this handoff)', async () => {
    lookup.activeUser.mockResolvedValue(user('4', ['pl_head']));
    repo.findOneBy.mockResolvedValue({ ...returnedHandoff, requestedByUserId: '99' } as PresalesHandoff);
    await expect(service.resubmit('10', 'nope', 4)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects invalid handoff state after authorization passes', async () => {
    lookup.activeUser.mockResolvedValue(user('2', ['sales']));
    const requested = { ...returnedHandoff, status: HANDOFF_STATUS.REQUESTED } as PresalesHandoff;
    repo.findOneBy.mockResolvedValue(requested);
    (dataSource.transaction as jest.Mock).mockImplementation((fn) => fn(buildManager(requested)));
    await expect(service.resubmit('10', 'nope', 2)).rejects.toBeInstanceOf(BadRequestException);
  });

  describe('the Pre-Sales person is Sales\' choice', () => {
    const waiting = { ...returnedHandoff, status: HANDOFF_STATUS.REQUESTED, assigneeUserId: '3', assigneeName: 'User 3' } as PresalesHandoff;
    beforeEach(() => {
      Object.assign(lookup, { requireRole: jest.fn().mockResolvedValue(user('3', ['PRESALES'])) });
      lookup.activeUser.mockResolvedValue(user('3', ['PRESALES']));
      repo.findOneBy.mockResolvedValue(waiting);
      (dataSource.transaction as jest.Mock).mockImplementation((fn) => fn(buildManager(waiting)));
    });

    it('a request without a person is refused', async () => {
      await expect(service.create({ title: 'Sizing' }, 1)).rejects.toBeInstanceOf(BadRequestException);
    });

    it('Pre-Sales accepts but cannot name someone else', async () => {
      await expect(service.accept('10', { assigneeUserId: 8 }, 3)).rejects.toBeInstanceOf(ForbiddenException);
      await expect(service.accept('10', {}, 3)).resolves.toMatchObject({ status: HANDOFF_STATUS.ACCEPTED, assigneeUserId: '3' });
    });

    it.each([['RFP', 1], ['Non RFP', 0]])('accepting on a "%s" deal sets its Pre-Sales owner %i times', async (tender, times) => {
      const client = new MockOpportunityClient();
      Object.assign((await client.getOpportunity('OPP-2026-00001')) as object, { tender });
      const setOwner = jest.spyOn(client, 'setPresalesOwner');
      Object.assign(service, { opportunities: client });
      const linked = { ...waiting, opportunityId: 'OPP-2026-00001' } as PresalesHandoff;
      repo.findOneBy.mockResolvedValue(linked);
      (dataSource.transaction as jest.Mock).mockImplementation((fn) => fn(buildManager(linked)));
      await service.accept('10', {}, 3);
      expect(setOwner).toHaveBeenCalledTimes(times);
      expect((await client.getOpportunity('OPP-2026-00001'))?.dealTeam).toEqual([{ n: 'User 3', r: 'Pre-Sales' }]);
    });
  });

  it('requires x-user-id', async () => {
    await expect(service.resubmit('10', 'nope', undefined)).rejects.toBeInstanceOf(BadRequestException);
  });
});