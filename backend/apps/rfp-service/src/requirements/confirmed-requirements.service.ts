import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import {
  DECISION_ACTION,
  EXTRACTION_METHOD,
  REQUIREMENT_JOB_STATUS,
} from '../common/constants/rfp-requirement.constants';
import { CatalogueClient, CatalogueProduct, CatalogueUnavailableError } from '../clients/catalogue.client';
import { Rfp } from '../entities/rfp.entity';
import { RfpRequirementDecision } from '../entities/rfp-requirement-decision.entity';
import { RfpRequirementMappingJob } from '../entities/rfp-requirement-mapping-job.entity';
import { RfpRequirementRecord } from '../entities/rfp-requirement.entity';
import {
  ConfirmedRequirementForAssignmentDto,
  RequirementDecisionSnapshotDto,
} from './confirmed-requirement.dto';

const SELECTING_ACTIONS: string[] = [DECISION_ACTION.ACCEPTED, DECISION_ACTION.CHANGED, DECISION_ACTION.MANUAL];
const ASSIGNMENT_TITLE_MAX = 255;

/** Requirements found by AI go to Pre-Sales only after Sales has decided on them; rule-found ones always go. */
const isReviewed = (requirement: RfpRequirementRecord, decision: RfpRequirementDecision | undefined): boolean =>
  requirement.extractionMethod !== EXTRACTION_METHOD.LLM || (!!decision && decision.action !== DECISION_ACTION.CLEARED);

const normalizeOpp = (opportunityId: string) => opportunityId.trim().toUpperCase();

function truncateTitle(text: string): string {
  const t = text.trim();
  return t.length <= ASSIGNMENT_TITLE_MAX ? t : `${t.slice(0, ASSIGNMENT_TITLE_MAX - 1)}…`;
}

function catalogueProduct(
  catalogue: CatalogueProduct[],
  productId: string | null | undefined,
  moduleId: string | null | undefined,
): { productName: string | null; moduleName: string | null } {
  if (!productId) return { productName: null, moduleName: null };
  const product = catalogue.find((p) => p.id === productId && p.active);
  if (!product) return { productName: null, moduleName: null };
  if (!moduleId) return { productName: product.name, moduleName: null };
  const mod = product.modules.find((m) => m.id === moduleId && m.active);
  if (!mod) return { productName: null, moduleName: null };
  return { productName: product.name, moduleName: mod.name };
}

/**
 * Builds the Assignment Service pull contract from Sales Manager decisions on the
 * latest completed requirement runs for each RFP linked to an opportunity.
 */
@Injectable()
export class ConfirmedRequirementsService {
  constructor(
    @InjectRepository(Rfp) private readonly rfpRepo: Repository<Rfp>,
    @InjectRepository(RfpRequirementMappingJob) private readonly jobRepo: Repository<RfpRequirementMappingJob>,
    @InjectRepository(RfpRequirementRecord) private readonly requirementRepo: Repository<RfpRequirementRecord>,
    @InjectRepository(RfpRequirementDecision) private readonly decisionRepo: Repository<RfpRequirementDecision>,
    private readonly catalogue: CatalogueClient,
  ) {}

  async forOpportunity(opportunityId: string): Promise<ConfirmedRequirementForAssignmentDto[]> {
    const opp = normalizeOpp(opportunityId);
    const rfps = await this.rfpRepo.find({ where: { opportunityId: opp }, order: { createdAt: 'ASC' } });
    if (rfps.length === 0) return [];

    let catalogue: CatalogueProduct[];
    try {
      catalogue = await this.catalogue.activeCatalogue();
    } catch (error) {
      if (error instanceof CatalogueUnavailableError) {
        throw new ServiceUnavailableException('Product catalogue is unavailable; cannot export confirmed requirements');
      }
      throw error;
    }

    const out: ConfirmedRequirementForAssignmentDto[] = [];
    for (const rfp of rfps) {
      const job = await this.jobRepo.findOne({
        where: { rfpId: rfp.id, status: REQUIREMENT_JOB_STATUS.COMPLETED },
        order: { createdAt: 'DESC' },
      });
      if (!job) continue;
      const items = await this.requirementsForJob(job, catalogue);
      out.push(...items);
    }
    return out.sort((a, b) => a.title.localeCompare(b.title));
  }

  private async requirementsForJob(
    job: RfpRequirementMappingJob,
    catalogue: CatalogueProduct[],
  ): Promise<ConfirmedRequirementForAssignmentDto[]> {
    const requirements = await this.requirementRepo.find({ where: { jobId: job.id }, order: { seq: 'ASC' } });
    if (requirements.length === 0) return [];
    const ids = requirements.map((r) => r.id);
    const decisions = await this.decisionRepo.find({
      where: { requirementId: In(ids), supersededAt: IsNull() },
    });
    const decisionBy = new Map(decisions.map((d) => [d.requirementId, d]));
    return requirements
      .filter((req) => isReviewed(req, decisionBy.get(req.id)))
      .map((req) => this.toDto(req, decisionBy.get(req.id) ?? null, catalogue));
  }

  toDto(
    requirement: RfpRequirementRecord,
    decision: RfpRequirementDecision | null,
    catalogue: CatalogueProduct[],
  ): ConfirmedRequirementForAssignmentDto {
    const clauseRef = requirement.clauseRef?.trim() || null;
    const decisionDto = decision ? this.decisionSnapshot(decision) : null;
    const { productTsp, products } = this.assignmentProducts(decision, catalogue);
    return {
      id: requirement.id,
      rfpId: requirement.rfpId,
      requirementRef: clauseRef,
      title: truncateTitle(requirement.requirementText),
      details: requirement.evidence ?? null,
      pageNumber: requirement.pageNumber ?? null,
      clauseRef,
      evidence: requirement.evidence ?? null,
      textStatus: requirement.textStatus,
      extractionMethod: requirement.extractionMethod,
      decision: decisionDto,
      productTsp,
      products,
    };
  }

  private decisionSnapshot(decision: RfpRequirementDecision): RequirementDecisionSnapshotDto {
    return {
      action: decision.action,
      productId: decision.productId ?? null,
      productName: decision.productName ?? null,
      moduleId: decision.moduleId ?? null,
      moduleName: decision.moduleName ?? null,
      decidedAt: decision.decidedAt.toISOString(),
      decidedBy: decision.decidedBy,
    };
  }

  /** Product mapping for assignment intake: decisions only, re-validated against the live catalogue. */
  private assignmentProducts(
    decision: RfpRequirementDecision | null,
    catalogue: CatalogueProduct[],
  ): { productTsp: string | null; products: string[] | null } {
    if (!decision || !SELECTING_ACTIONS.includes(decision.action)) {
      return { productTsp: null, products: null };
    }
    const resolved = catalogueProduct(catalogue, decision.productId, decision.moduleId);
    if (!resolved.productName) {
      return { productTsp: null, products: null };
    }
    return { productTsp: resolved.productName, products: null };
  }
}