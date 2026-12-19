jest.mock('../opportunities/opportunities.service', () => ({ OpportunitiesService: class OpportunitiesService {} }));

import { BadRequestException } from '@nestjs/common';
import { OpportunityEvaluationsService } from './opportunity-evaluations.service';

describe('Creating a pre-PO evaluation', () => {
  const save = jest.fn(async (v: object) => ({ id: '1', createdAt: new Date('2026-12-19'), ...v }));
  const repo = { create: (v: object) => v, save };
  const activities = { create: (v: object) => v, save: jest.fn() };
  const findEntity = jest.fn();
  const service = new OpportunityEvaluationsService(repo as never, {} as never, activities as never, { findEntity } as never);
  beforeEach(() => jest.clearAllMocks());

  it('is refused on a non-RFP deal, and nothing is saved', async () => {
    findEntity.mockResolvedValue({ id: '9', publicId: 'OPP-9', presalesUserId: null, tender: 'Non RFP' });
    await expect(service.create({ oppId: 'OPP-9' }, 3)).rejects.toBeInstanceOf(BadRequestException);
    expect(save).not.toHaveBeenCalled();
    expect(activities.save).not.toHaveBeenCalled();
  });

  it('works on an RFP deal', async () => {
    findEntity.mockResolvedValue({ id: '8', publicId: 'OPP-8', presalesUserId: '3', tender: 'RFP' });
    expect(await service.create({ oppId: 'OPP-8', name: 'PoC' }, 3)).toMatchObject({ oppId: 'OPP-8', name: 'PoC' });
    expect(save).toHaveBeenCalledTimes(1);
  });
});
