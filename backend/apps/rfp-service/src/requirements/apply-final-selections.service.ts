import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { LeadServiceClient } from '../clients/lead-service.client';
import { OpportunityServiceClient } from '../clients/opportunity-service.client';
import { Rfp } from '../entities/rfp.entity';
import {
  catalogueProductsString,
  mergeSelectionsIntoLeadForm,
  mergeSelectionsIntoOpportunityProducts,
  type SelectionInput,
} from './apply-product-merge';
import { LeadRfpOpportunityBridgeService } from './lead-rfp-opportunity-bridge.service';
import { RequirementReviewService } from './requirement-review.service';

export interface ApplyFinalSelectionsResult {
  rfpId: string;
  leadId: string | null;
  opportunityId: string | null;
  appliedToLead: string[];
  flagged: Array<{ name: string; reason: string }>;
  opportunityProductsUpdated: boolean;
  rfpsLinkedToOpportunity: number;
}

@Injectable()
export class ApplyFinalSelectionsService {
  constructor(
    @InjectRepository(Rfp) private readonly rfpRepo: Repository<Rfp>,
    private readonly review: RequirementReviewService,
    private readonly bridge: LeadRfpOpportunityBridgeService,
    private readonly leads: LeadServiceClient,
    private readonly opportunities: OpportunityServiceClient,
  ) {}

  /** A Sales user applying the products: only the owner of the linked lead may change it (decided 2026-12-19). */
  async applyAsLeadOwner(rfpId: string, actorId?: string): Promise<ApplyFinalSelectionsResult> {
    const rfp = await this.rfpRepo.findOne({ where: { id: rfpId } });
    if (!rfp) throw new NotFoundException(`RFP ${rfpId} not found`);
    const lead = rfp.leadId ? await this.leads.getLead(rfp.leadId) : null;
    if (lead && (!actorId || String(lead.ownerId ?? '').trim() !== actorId)) {
      throw new ForbiddenException('Only the Sales user who owns the lead can apply RFP products to it');
    }
    return this.apply(rfpId, actorId);
  }

  /** Callers check permission first: `applyAsLeadOwner`, or Pre-Sales accepting the synopsis. */
  async apply(rfpId: string, actorId?: string): Promise<ApplyFinalSelectionsResult> {
    const rfp = await this.rfpRepo.findOne({ where: { id: rfpId } });
    if (!rfp) throw new NotFoundException(`RFP ${rfpId} not found`);

    const selections = await this.review.finalSelections(rfpId);
    if (selections.length === 0) {
      throw new BadRequestException('No Sales Manager product decisions to apply yet');
    }

    const selectionInput: SelectionInput[] = selections.map((s) => ({
      productName: s.productName,
      modules: s.modules.map((m) => ({ moduleName: m.moduleName })),
    }));

    const productsField = catalogueProductsString(selectionInput);
    if (productsField && rfp.products !== productsField) {
      rfp.products = productsField;
      await this.rfpRepo.save(rfp);
    }

    let leadId = rfp.leadId ?? null;
    let opportunityId = rfp.opportunityId?.trim().toUpperCase() ?? null;
    let appliedToLead: string[] = [];
    let flagged: ApplyFinalSelectionsResult['flagged'] = [];
    let opportunityProductsUpdated = false;
    let rfpsLinkedToOpportunity = 0;

    if (leadId) {
      const lead = await this.leads.getLead(leadId);
      if (lead) {
        const merge = mergeSelectionsIntoLeadForm(selectionInput, {
          productTsp: lead.productTsp ?? undefined,
          productTsp2: lead.productTsp2 ?? undefined,
          productTsp3: lead.productTsp3 ?? undefined,
          productTsp4: lead.productTsp4 ?? undefined,
        });
        appliedToLead = merge.applied;
        flagged = merge.flagged;
        const patch: Record<string, unknown> = {};
        if (merge.productTsp) patch.productTsp = merge.productTsp;
        if (merge.productTsp2) patch.productTsp2 = merge.productTsp2;
        if (merge.productTsp3) patch.productTsp3 = merge.productTsp3;
        if (merge.productTsp4) patch.productTsp4 = merge.productTsp4;
        if (Object.keys(patch).length) await this.leads.patchLead(leadId, patch, actorId);

        if (!opportunityId && lead.convertedOpportunityId) {
          opportunityId = lead.convertedOpportunityId.trim().toUpperCase();
          await this.bridge.syncRfpOpportunityFromLead(rfpId, opportunityId);
        }
      }
    }

    if (opportunityId) {
      if (leadId) {
        rfpsLinkedToOpportunity = await this.bridge.attachOpportunityToLeadRfps(leadId, opportunityId);
      }
      opportunityProductsUpdated = await this.syncOpportunityProducts(opportunityId, selectionInput, actorId);
    }

    return {
      rfpId,
      leadId,
      opportunityId,
      appliedToLead,
      flagged,
      opportunityProductsUpdated,
      rfpsLinkedToOpportunity,
    };
  }

  /** Used when Pre-Sales accepts synopsis — seed opportunity slots from decided products. */
  selectionsToOpportunityProducts(selections: SelectionInput[]) {
    return mergeSelectionsIntoOpportunityProducts([], selections);
  }

  private async syncOpportunityProducts(
    opportunityId: string,
    selections: SelectionInput[],
    actorId?: string,
  ): Promise<boolean> {
    const opp = await this.opportunities.getOpportunity(opportunityId);
    if (!opp) return false;
    const merged = mergeSelectionsIntoOpportunityProducts(opp.products ?? [], selections);
    if (JSON.stringify(merged) === JSON.stringify(opp.products ?? [])) return false;
    await this.opportunities.patchProducts(opportunityId, merged, actorId);
    return true;
  }
}