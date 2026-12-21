import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { DealChange, DealChangeService } from '../common/deal-change.service';
import { HoldFallbackJson, Opportunity } from '../entities/opportunity.entity';
import { StageValidationService } from '../stages/stage-validation.service';
import { OpportunityReevaluationService } from './opportunity-reevaluation.service';
import { openReevaluationRequest } from './reevaluation-request';

describe('OpportunityReevaluationService', () => {
  const OWNER = 1;
  let opp: Opportunity;
  let recorded: DealChange[];
  let service: OpportunityReevaluationService;

  beforeEach(() => {
    opp = { stage: 'On Hold', ownerUserId: '1', holdFallbacks: null } as Opportunity;
    recorded = [];
    const deals = {
      change: jest.fn(async (_id: string, _actor: number | undefined, work: (o: Opportunity) => DealChange | null) => {
        const done = work(opp);
        if (done) recorded.push(done);
        return opp;
      }),
    };
    service = new OpportunityReevaluationService(deals as unknown as DealChangeService, new StageValidationService());
  });

  const kinds = () => (opp.holdFallbacks ?? []).map((e: HoldFallbackJson) => e.kind);

  it('the owner asks with a reason; the request waits for the P&L Head', async () => {
    await service.request('9', ' Budget is back ', OWNER);
    expect(openReevaluationRequest(opp.holdFallbacks)).toMatchObject({ kind: 'Requested', by: '1', comment: 'Budget is back' });
    expect(recorded[0].summary).toBe('Re-evaluation requested: Budget is back');
  });

  it('another Sales user, a missing reason and a deal that is not on hold are refused', async () => {
    await expect(service.request('9', 'x', 4)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.request('9', 'x', undefined)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.request('9', '  ', OWNER)).rejects.toBeInstanceOf(BadRequestException);
    opp.stage = 'Proposal';
    await expect(service.request('9', 'x', OWNER)).rejects.toBeInstanceOf(ConflictException);
    expect(recorded).toHaveLength(0);
  });

  it('asking again updates the one waiting request; an unchanged repeat records nothing', async () => {
    await service.request('9', 'first', OWNER);
    await service.request('9', 'first', OWNER);
    await service.request('9', 'second', OWNER);
    expect(kinds()).toEqual(['Requested']);
    expect(recorded.map((r) => r.summary)).toEqual(['Re-evaluation requested: first', 'Re-evaluation request updated: second']);
  });

  it('a decline needs a comment and a waiting request, and the owner may ask again', async () => {
    await expect(service.decline('9', 'no', 2)).rejects.toBeInstanceOf(ConflictException);
    await service.request('9', 'first', OWNER);
    await expect(service.decline('9', ' ', 2)).rejects.toBeInstanceOf(BadRequestException);
    await service.decline('9', 'Not yet', 2);
    expect(openReevaluationRequest(opp.holdFallbacks)).toBeUndefined();
    await expect(service.decline('9', 'again', 2)).rejects.toBeInstanceOf(ConflictException);
    await service.request('9', 'third', OWNER);
    expect(kinds()).toEqual(['Requested', 'Declined', 'Requested']);
    expect(opp.stage).toBe('On Hold');
  });

  it('a fallback plan saved meanwhile does not close the request', () => {
    const request = { kind: 'Requested', by: '1', at: '', plan: '', comment: 'x' } as const;
    expect(openReevaluationRequest([{ ...request, kind: 'Fallback' }, request])).toEqual(request);
  });
});
