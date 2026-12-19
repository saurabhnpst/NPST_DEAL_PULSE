import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Opportunity } from '../entities/opportunity.entity';
import { OpportunitiesService } from '../opportunities/opportunities.service';
import { ExternalReferencesService } from '../integrations/external-references.service';
import { OpportunityEventPublisher } from '../events/opportunity-event.publisher';
import { OPPORTUNITY_EVENT_TYPES } from '../events/domain-event';
import { PoReceiptDto } from './dto/po-receipt.dto';

/** Outcomes that never receive a PO. */
const NO_PO_STAGES = ['Closed Lost', 'No Bid'];

@Injectable()
export class OpportunityPoService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly opportunities: OpportunitiesService,
    private readonly externalRefs: ExternalReferencesService,
    private readonly events: OpportunityEventPublisher,
  ) {}

  /**
   * Records the PO number and the optional PO document id.
   * It does NOT mark the PO as received: Closed Won is coupled with PO receipt, so PO date, PO value
   * and poReceived = Yes are recorded only by close-won.
   * Returns the full opportunity, plus `warnings` when the document id could not be verified.
   */
  async saveReceipt(id: string, dto: PoReceiptDto, actorId?: number) {
    const warnings: string[] = [];
    if (dto.poFileDocumentId != null) {
      const check = await this.externalRefs.validateDocumentId(dto.poFileDocumentId);
      if (!check.ok) throw new BadRequestException(check.message);
      if (check.message) warnings.push(check.message);
    }

    const opp = await this.opportunities.findEntity(id);
    if (NO_PO_STAGES.includes(opp.stage)) {
      throw new BadRequestException(`A PO cannot be recorded on a ${opp.stage} opportunity`);
    }

    await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(Opportunity);
      const o = await repo.findOneByOrFail({ id: opp.id });
      o.poNumber = dto.poNumber.trim();
      if (dto.poFileDocumentId != null) o.poFileDocumentId = String(dto.poFileDocumentId);
      if (actorId != null) o.lastModifiedByUserId = String(actorId);
      await repo.save(o);

      await this.events.publishInTransaction(
        manager,
        OPPORTUNITY_EVENT_TYPES.UPDATED,
        o.id,
        { publicId: o.publicId, poNumber: o.poNumber, poFileDocumentId: o.poFileDocumentId },
      );
    });

    const data = await this.opportunities.findOne(opp.id);
    return warnings.length ? { ...data, warnings } : data;
  }
}
