import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { Rfp } from '../entities/rfp.entity';

const normalizeOpp = (id: string) => id.trim().toUpperCase();

/**
 * Keeps RFP rows aligned with lead conversion: opportunity id on every RFP for that lead.
 */
@Injectable()
export class LeadRfpOpportunityBridgeService {
  private readonly logger = new Logger(LeadRfpOpportunityBridgeService.name);

  constructor(@InjectRepository(Rfp) private readonly rfpRepo: Repository<Rfp>) {}

  /** Sets opportunityId on lead RFPS that are not linked yet; never overwrites a different opportunity. */
  async attachOpportunityToLeadRfps(leadId: string, opportunityId: string): Promise<number> {
    const opp = normalizeOpp(opportunityId);
    const rfps = await this.rfpRepo.find({ where: { leadId } });
    let updated = 0;
    for (const rfp of rfps) {
      if (!rfp.opportunityId) {
        rfp.opportunityId = opp;
        await this.rfpRepo.save(rfp);
        updated += 1;
        continue;
      }
      if (normalizeOpp(rfp.opportunityId) !== opp) {
        this.logger.warn(`RFP ${rfp.id} already linked to ${rfp.opportunityId}; skip attach to ${opp}`);
      }
    }
    return updated;
  }

  /** When an RFP has a lead with an existing conversion, copy the opportunity link onto the RFP. */
  async syncRfpOpportunityFromLead(rfpId: string, leadOpportunityId: string | null | undefined): Promise<Rfp | null> {
    if (!leadOpportunityId?.trim()) return null;
    const rfp = await this.rfpRepo.findOne({ where: { id: rfpId } });
    if (!rfp) return null;
    const opp = normalizeOpp(leadOpportunityId);
    if (rfp.opportunityId && normalizeOpp(rfp.opportunityId) !== opp) {
      throw new ConflictException('This RFP is already linked to a different opportunity');
    }
    if (!rfp.opportunityId) {
      rfp.opportunityId = opp;
      return this.rfpRepo.save(rfp);
    }
    return rfp;
  }

  async findLeadRfpsWithoutOpportunity(leadId: string): Promise<Rfp[]> {
    return this.rfpRepo.find({ where: { leadId, opportunityId: IsNull() } });
  }
}