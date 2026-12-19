import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { requirePresalesUser } from '../../../../libs/common/src/auth/presales-user';
import { DealChangeService } from '../common/deal-change.service';
import { isRfpDeal } from '../common/opportunity-roles';
import { OPPORTUNITY_EVENT_TYPES } from '../events/domain-event';
import { isOpenStage } from '../stages/stage-definitions';
import { OpportunitiesService } from '../opportunities/opportunities.service';
import { ExternalReferencesService } from '../integrations/external-references.service';
import { UpdateContributorsDto } from './dto/update-contributors.dto';

/** Owner, pre-sales and deal team. Writes go through OpportunitiesService.update. */
@Injectable()
export class OpportunityContributorsService {
  constructor(
    private readonly opportunities: OpportunitiesService,
    private readonly externalRefs: ExternalReferencesService,
    private readonly deals: DealChangeService,
  ) {}

  async get(id: string) {
    const opp = await this.opportunities.findEntity(id);
    return {
      ownerUserId: opp.ownerUserId,
      presalesUserId: opp.presalesUserId,
      presalesName: opp.presalesName,
      dealTeam: opp.dealTeam ?? [],
    };
  }

  /** RFP deals only: a Pre-Sales person on a non-RFP deal would hand its early stages to Pre-Sales. */
  async tagPresales(id: string, presalesUserId: number, actorId?: number) {
    const person = await requirePresalesUser('opportunity-service', presalesUserId);
    return this.deals.change(id, actorId, (opp) => {
      if (!isRfpDeal(opp)) throw new BadRequestException('Only an RFP deal has a Pre-Sales person');
      if (!isOpenStage(opp.stage) && opp.stage !== 'On Hold') throw new ConflictException(`The deal is ${opp.stage}; its Pre-Sales person can no longer change`);
      if (opp.presalesUserId === person.id && opp.presalesName === person.name) return null;
      const before = opp.presalesName;
      Object.assign(opp, { presalesUserId: person.id, presalesName: person.name });
      return {
        summary: `Pre-Sales person: ${before ? `${before} → ` : ''}${person.name}`,
        event: OPPORTUNITY_EVENT_TYPES.PRESALES_TAGGED,
      };
    });
  }

  /** Returns the full opportunity, plus `warnings` when a user id could not be verified. */
  async update(id: string, dto: UpdateContributorsDto, actorId?: number) {
    const warnings: string[] = [];
    for (const userId of [dto.ownerUserId, dto.presalesUserId]) {
      if (userId == null) continue;
      const check = await this.externalRefs.validateUserId(userId);
      if (!check.ok) throw new BadRequestException(check.message);
      if (check.message) warnings.push(check.message);
    }

    const data = await this.opportunities.update(id, dto, actorId);
    return warnings.length ? { ...data, warnings } : data;
  }
}
