import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { DealChangeService } from '../common/deal-change.service';
import { HoldFallbackJson, Opportunity } from '../entities/opportunity.entity';
import { OPPORTUNITY_EVENT_TYPES } from '../events/domain-event';
import { OpportunityResponse } from '../opportunities/opportunity.mapper';
import { StageValidationService } from '../stages/stage-validation.service';
import { openReevaluationRequest } from './reevaluation-request';

/** Sales asks for a held deal to be reopened; the P&L Head reopens it (stages module) or declines here. */
@Injectable()
export class OpportunityReevaluationService {
  constructor(
    private readonly deals: DealChangeService,
    private readonly validation: StageValidationService,
  ) {}

  /** One open request per deal: asking again updates the waiting request (History keeps every version). */
  async request(id: string, reason: string, actorId?: number): Promise<OpportunityResponse> {
    const text = this.required(reason, 'reason');
    return this.deals.change(id, actorId, (opp) => {
      this.assertOnHold(opp);
      this.validation.assertDealOwner(opp, actorId, 'ask for a re-evaluation');
      const entries = opp.holdFallbacks ?? [];
      const open = openReevaluationRequest(entries);
      if (open?.comment === text) return null; // unchanged repeat: nothing to record again
      opp.holdFallbacks = [this.entry('Requested', text, actorId), ...entries.filter((e) => e !== open)];
      return {
        summary: `Re-evaluation ${open ? 'request updated' : 'requested'}: ${text}`,
        event: OPPORTUNITY_EVENT_TYPES.REEVALUATION_REQUESTED,
      };
    });
  }

  /** The deal stays On Hold; the owner may ask again later. */
  async decline(id: string, comment: string, actorId?: number): Promise<OpportunityResponse> {
    const text = this.required(comment, 'comment');
    return this.deals.change(id, actorId, (opp) => {
      this.assertOnHold(opp);
      const entries = opp.holdFallbacks ?? [];
      if (!openReevaluationRequest(entries)) {
        throw new ConflictException('There is no re-evaluation request waiting on this deal');
      }
      opp.holdFallbacks = [this.entry('Declined', text, actorId), ...entries];
      return { summary: `Re-evaluation declined: ${text}`, event: OPPORTUNITY_EVENT_TYPES.REEVALUATION_DECLINED };
    });
  }

  private entry(kind: 'Requested' | 'Declined', comment: string, actorId?: number): HoldFallbackJson {
    return { kind, by: actorId != null ? String(actorId) : 'system', at: new Date().toISOString(), plan: '', comment };
  }

  private assertOnHold(opp: Opportunity): void {
    if (opp.stage !== 'On Hold') throw new ConflictException('Only a deal that is on hold can be re-evaluated');
  }

  private required(text: string, field: string): string {
    const value = text?.trim();
    if (!value) throw new BadRequestException(`${field} is required`);
    return value;
  }
}
