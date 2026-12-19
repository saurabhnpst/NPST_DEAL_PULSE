import { BadRequestException, ConflictException } from '@nestjs/common';
import { OpportunityDecisionsService } from './opportunity-decisions.service';

describe('OpportunityDecisionsService.decide', () => {
  const open = () => ({ id: 'd1', opportunityId: '7', decision: null, recommendedAt: new Date() });
  const build = (affected: number, current = open()) => {
    const repo = {
      findOne: jest.fn().mockResolvedValueOnce(current).mockResolvedValue({ ...current, decision: 'Proceed' }),
      update: jest.fn().mockResolvedValue({ affected }),
    };
    const activities = { save: jest.fn(), create: jest.fn((x) => x) };
    const opps = { findOne: jest.fn().mockResolvedValue({ publicId: 'OPP-2026-00007' }) };
    const svc = new OpportunityDecisionsService(repo as never, opps as never, activities as never, {} as never);
    return { svc, repo, activities };
  };

  it('records the first decision with a conditional update', async () => {
    const { svc, repo } = build(1);
    const res = await svc.decide('d1', { v: 'Proceed' }, 2);
    expect(repo.update).toHaveBeenCalledWith(expect.objectContaining({ id: 'd1' }), expect.objectContaining({ decision: 'Proceed', decidedByUserId: '2' }));
    expect(res.done).toMatchObject({ v: 'Proceed', byUserId: '2' });
  });

  it('a concurrent second decision loses with 409 and logs nothing', async () => {
    const { svc, activities } = build(0);
    await expect(svc.decide('d1', { v: 'Reject', note: 'Margin too low' }, 3)).rejects.toBeInstanceOf(ConflictException);
    expect(activities.save).not.toHaveBeenCalled();
  });

  it('reject needs a note', async () => {
    const { svc } = build(1);
    await expect(svc.decide('d1', { v: 'Reject', note: ' ' }, 2)).rejects.toBeInstanceOf(BadRequestException);
  });
});
