import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { RfpDocumentService } from '../documents/rfp-document.service';
import { Rfp } from '../entities/rfp.entity';
import { RfpsService } from './rfps.service';
import { ApplyFinalSelectionsService } from '../requirements/apply-final-selections.service';
import { RequirementReviewService } from '../requirements/requirement-review.service';
import { istDay } from '../../../../libs/common/src/ist-date';
import { PresalesUser, requirePresalesUser } from '../../../../libs/common/src/auth/presales-user';
import { serviceAuthHeaders } from '../../../../libs/common/src/auth/internal-identity';

const url = (name: string, fallback: string) => (process.env[name] || fallback).replace(/\/$/, '');
const numericId = (v?: string) => (v && /^\d+$/.test(v) ? Number(v) : undefined);

/**
 * RFP synopsis decision by Pre-Sales:
 * accept → create the opportunity (Opportunity Service) and link it to the RFP and the lead (Lead Service);
 * return → back to Sales with a note.
 */
@Injectable()
export class SynopsisWorkflowService {
  private readonly logger = new Logger(SynopsisWorkflowService.name);

  constructor(
    @InjectRepository(Rfp) private readonly rfpRepo: Repository<Rfp>,
    private readonly rfps: RfpsService,
    private readonly rfpDocuments: RfpDocumentService,
    private readonly requirementReview: RequirementReviewService,
    private readonly applySelections: ApplyFinalSelectionsService,
  ) {}

  async accept(rfpId: string, presalesOwnerId: string | undefined, actorId?: string): Promise<Rfp> {
    const { rfp, created } = await this.claimAndCreateOpportunity(rfpId, presalesOwnerId, actorId);
    // On a repeat accept these retry links that failed the first time (Lead Service keeps the first link).
    if (rfp.leadId) await this.linkLead(rfp.leadId, rfp.opportunityId as string, actorId);
    await this.linkDocumentsToOpportunity(rfp);
    if (!created) return rfp;
    try {
      await this.applySelections.apply(rfpId, actorId);
    } catch {
      this.logger.warn(`Post-accept product apply skipped or partial rfpId=${rfpId}`);
    }
    return rfp;
  }

  /**
   * Creates the opportunity while holding a row lock on the RFP: a second accept at the same moment
   * waits, then finds the opportunity id and returns it instead of creating a duplicate.
   */
  private claimAndCreateOpportunity(rfpId: string, presalesOwnerId: string | undefined, actorId?: string) {
    return this.rfpRepo.manager.transaction(async (manager): Promise<{ rfp: Rfp; created: boolean }> => {
      const rfp = await this.lockRfp(manager, rfpId);
      if (rfp.opportunityId) return { rfp, created: false };
      if (rfp.synopsisStatus !== 'Submitted') throw new ConflictException('Only a submitted synopsis can be accepted');
      const presales = await this.taggedPresales(rfp, presalesOwnerId);
      const decidedProducts = await this.decidedOpportunityProducts(rfpId);
      const opp = await this.createOpportunity(rfp, presales, actorId, decidedProducts);
      Object.assign(rfp, { opportunityId: opp.publicId, synopsisStatus: 'Accepted', returnNote: null });
      return { rfp: await manager.getRepository(Rfp).save(rfp), created: true };
    });
  }

  /** The person Sales chose on the synopsis; whoever accepts it cannot name someone else. */
  private async taggedPresales(rfp: Rfp, requested?: string): Promise<PresalesUser> {
    if (!rfp.presalesOwnerId) {
      throw new ConflictException('Sales has not chosen the Pre-Sales person; return the synopsis to Sales');
    }
    if (requested && String(requested) !== String(rfp.presalesOwnerId)) {
      throw new ForbiddenException('Only Sales can change the Pre-Sales person on a synopsis');
    }
    return requirePresalesUser('rfp-service', rfp.presalesOwnerId);
  }

  private async lockRfp(manager: EntityManager, rfpId: string): Promise<Rfp> {
    const rfp = await manager.getRepository(Rfp).findOne({ where: { id: rfpId }, lock: { mode: 'pessimistic_write' } });
    if (!rfp) throw new NotFoundException(`RFP ${rfpId} not found`);
    return rfp;
  }

  /** RFP documents become visible on the opportunity's Documents tab; never blocks the acceptance. */
  private async linkDocumentsToOpportunity(rfp: Rfp): Promise<void> {
    try {
      await this.rfpDocuments.linkDocumentsToOpportunity(rfp);
    } catch {
      this.logger.warn(`Linking RFP documents to opportunity failed rfpId=${rfp.id}`);
    }
  }

  async returnToSales(rfpId: string, note: string): Promise<Rfp> {
    if (!note?.trim()) throw new BadRequestException('A note is required to return the synopsis');
    // same lock as accept, so a return cannot land on a synopsis that is being accepted
    return this.rfpRepo.manager.transaction(async (manager) => {
      const rfp = await this.lockRfp(manager, rfpId);
      if (rfp.synopsisStatus !== 'Submitted') throw new ConflictException('Only a submitted synopsis can be returned');
      Object.assign(rfp, { synopsisStatus: 'Returned', returnNote: note.trim() });
      return manager.getRepository(Rfp).save(rfp);
    });
  }

  private async decidedOpportunityProducts(rfpId: string) {
    const selections = await this.requirementReview.finalSelections(rfpId);
    if (!selections.length) return null;
    return this.applySelections.selectionsToOpportunityProducts(
      selections.map((s) => ({ productName: s.productName, modules: s.modules.map((m) => ({ moduleName: m.moduleName })) })),
    );
  }

  private async createOpportunity(
    rfp: Rfp,
    presales: PresalesUser,
    actorId?: string,
    decidedProducts?: { productSlot: number; productTsp: string; modules: string[] }[] | null,
  ): Promise<{ publicId: string }> {
    const close = rfp.submissionDeadline ? new Date(rfp.submissionDeadline) : new Date(Date.now() + 90 * 864e5);
    const body = {
      name: rfp.title.slice(0, 120),
      accountName: (rfp.issuerName || rfp.title).slice(0, 255),
      closeDate: istDay(close),
      stage: 'Qualification',
      tender: 'RFP',
      arr: 0,
      oneTime: Number(rfp.dealSize) || 0, // ARR / one-time split is not known from the synopsis; Sales updates commercials
      tag: 'RFP · Synopsis accepted',
      tone: 'green',
      ownerUserId: numericId(rfp.ownerId),
      presalesUserId: numericId(presales.id),
      presalesName: presales.name,
      products: decidedProducts?.length ? decidedProducts : this.products(rfp.products),
    };
    const data = await this.post(`${url('OPPORTUNITY_SERVICE_URL', 'http://localhost:3003')}/api/v1/opportunities`, body, actorId);
    const opp = (data as { data?: { publicId?: string } }).data;
    if (!opp?.publicId) throw new ServiceUnavailableException('Opportunity Service did not return an opportunity id');
    return { publicId: opp.publicId };
  }

  /** Every product named on the synopsis ("UPI; BBPS"), up to the 4 opportunity product slots. */
  private products(raw?: string | null) {
    const names = [...new Set((raw || '').split(/[,;]/).map((p) => p.trim().slice(0, 64)).filter(Boolean))].slice(0, 4);
    return (names.length ? names : ['TSP']).map((productTsp, i) => ({ productSlot: i + 1, productTsp, modules: [] as string[] }));
  }

  private async linkLead(leadId: string, opportunityId: string, actorId?: string): Promise<void> {
    try {
      await this.post(`${url('LEAD_SERVICE_URL', 'http://localhost:3002')}/api/v1/leads/${leadId}/link-opportunity`, { opportunityId }, actorId);
    } catch (err) {
      // the opportunity exists and is linked on the RFP; the lead link can be retried by accepting again
      this.logger.warn(`Lead ${leadId} not linked to ${opportunityId}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  private async post(target: string, body: unknown, actorId?: string): Promise<unknown> {
    let res: Response;
    try {
      res = await fetch(target, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(actorId ? { 'x-user-id': actorId, 'x-changed-by': actorId } : {}),
          ...serviceAuthHeaders('rfp-service', 'POST', target, actorId),
        },
        body: JSON.stringify(body),
      });
    } catch (err) {
      throw new ServiceUnavailableException(`Service unreachable: ${target}`);
    }
    const text = await res.text();
    if (!res.ok) throw new ServiceUnavailableException(`Call failed (${res.status}): ${text.slice(0, 200)}`);
    return text ? JSON.parse(text) : {};
  }
}
