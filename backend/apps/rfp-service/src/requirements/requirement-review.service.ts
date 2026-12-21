import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import { In, IsNull, Repository } from 'typeorm';
import {
  DECISION_ACTION,
  REQUIREMENT_JOB_STATUS,
  RFP_REQUIREMENT_QUEUE,
} from '../common/constants/rfp-requirement.constants';
import { RequirementMappingConfig } from '../config/requirement-mapping.config';
import { RfpDocumentVersion } from '../entities/rfp-document-version.entity';
import { RfpRequirementDecision } from '../entities/rfp-requirement-decision.entity';
import { RfpRequirementMappingJob } from '../entities/rfp-requirement-mapping-job.entity';
import { RfpRequirementRecord } from '../entities/rfp-requirement.entity';
import { RfpRequirementSuggestion } from '../entities/rfp-requirement-suggestion.entity';
import { RfpVersionService } from '../information-extraction/rfp-version.service';
import { RequirementMappingQueuePayload } from './requirement-mapping-execution.service';

export interface RequirementReviewItem {
  requirement: RfpRequirementRecord;
  /** What the AI suggested (unchanged), or null. */
  suggestion: RfpRequirementSuggestion | null;
  /** The Sales Manager's current decision, or null when not filled. */
  decision: RfpRequirementDecision | null;
}

export interface RequirementReview {
  job: RfpRequirementMappingJob | null;
  items: RequirementReviewItem[];
}

export interface FinalProductSelection {
  productId: string;
  productName: string;
  modules: Array<{ moduleId: string; moduleName: string }>;
  requirementCount: number;
}

/** The decisions that put a product on the requirement (accepted, changed or manual). */
const SELECTING_ACTIONS: string[] = [DECISION_ACTION.ACCEPTED, DECISION_ACTION.CHANGED, DECISION_ACTION.MANUAL];

/**
 * Starts requirement runs and reads the review: requirements with the AI
 * suggestion and the Sales Manager's current decision side by side, plus the
 * final product/module selections that can be applied to a lead.
 */
@Injectable()
export class RequirementReviewService {
  private readonly config: RequirementMappingConfig;

  constructor(
    @InjectRepository(RfpRequirementMappingJob) private readonly jobRepo: Repository<RfpRequirementMappingJob>,
    @InjectRepository(RfpRequirementRecord) private readonly requirementRepo: Repository<RfpRequirementRecord>,
    @InjectRepository(RfpRequirementSuggestion) private readonly suggestionRepo: Repository<RfpRequirementSuggestion>,
    @InjectRepository(RfpRequirementDecision) private readonly decisionRepo: Repository<RfpRequirementDecision>,
    @InjectQueue(RFP_REQUIREMENT_QUEUE) private readonly queue: Queue<RequirementMappingQueuePayload>,
    private readonly versions: RfpVersionService,
    configService: ConfigService,
  ) {
    this.config = configService.getOrThrow<RequirementMappingConfig>('requirementMapping');
  }

  /** Queues a run; returns the run already queued/processing for that version instead of a duplicate. */
  async requestRun(rfpId: string, versionId: string | undefined, requestedBy?: string): Promise<RfpRequirementMappingJob> {
    const version = await this.resolveVersion(rfpId, versionId);
    const active = await this.jobRepo.findOne({
      where: [
        { versionId: version.id, status: REQUIREMENT_JOB_STATUS.QUEUED },
        { versionId: version.id, status: REQUIREMENT_JOB_STATUS.PROCESSING },
      ],
    });
    if (active) return active;
    const job = await this.jobRepo.save(this.jobRepo.create({
      rfpId,
      versionId: version.id,
      documentId: version.documentId,
      status: REQUIREMENT_JOB_STATUS.QUEUED,
      requestedBy: requestedBy?.slice(0, 100) ?? null,
    }));
    await this.queue.add('map-requirements', { jobId: job.id }, {
      jobId: job.id,
      attempts: this.config.queueRetryAttempts,
      backoff: { type: 'exponential', delay: this.config.queueRetryBackoffMs },
      removeOnComplete: 100,
      removeOnFail: 200,
    });
    return job;
  }

  private async resolveVersion(rfpId: string, versionId?: string): Promise<RfpDocumentVersion> {
    if (versionId) return this.versions.getVersionOrThrow(rfpId, versionId);
    const all = await this.versions.listVersions(rfpId);
    const latest = all[all.length - 1];
    if (!latest) throw new NotFoundException('This RFP has no document version yet; upload the RFP document first');
    return latest;
  }

  /** Latest run (for the version, when given) with every requirement, suggestion and current decision. */
  async review(rfpId: string, versionId?: string): Promise<RequirementReview> {
    const job = await this.jobRepo.findOne({
      where: versionId ? { rfpId, versionId } : { rfpId },
      order: { createdAt: 'DESC' },
    });
    if (!job) return { job: null, items: [] };
    const requirements = await this.requirementRepo.find({ where: { jobId: job.id }, order: { seq: 'ASC' } });
    const ids = requirements.map((r) => r.id);
    if (ids.length === 0) return { job, items: [] };
    const [suggestions, decisions] = await Promise.all([
      this.suggestionRepo.find({ where: { requirementId: In(ids) } }),
      this.decisionRepo.find({ where: { requirementId: In(ids), supersededAt: IsNull() } }),
    ]);
    const suggestionBy = new Map(suggestions.map((s) => [s.requirementId, s]));
    const decisionBy = new Map(decisions.map((d) => [d.requirementId, d]));
    return {
      job,
      items: requirements.map((r) => ({ requirement: r, suggestion: suggestionBy.get(r.id) ?? null, decision: decisionBy.get(r.id) ?? null })),
    };
  }

  /** Products/modules the Sales Manager selected in the latest run (to fill a lead). AI-only suggestions are not included. */
  async finalSelections(rfpId: string): Promise<FinalProductSelection[]> {
    const { items } = await this.review(rfpId);
    const byProduct = new Map<string, FinalProductSelection>();
    for (const { decision } of items) {
      if (!decision?.productId || !decision.productName || !SELECTING_ACTIONS.includes(decision.action)) continue;
      const entry = byProduct.get(decision.productId) ?? { productId: decision.productId, productName: decision.productName, modules: [], requirementCount: 0 };
      entry.requirementCount++;
      if (decision.moduleId && decision.moduleName && !entry.modules.some((m) => m.moduleId === decision.moduleId)) {
        entry.modules.push({ moduleId: decision.moduleId, moduleName: decision.moduleName });
      }
      byProduct.set(decision.productId, entry);
    }
    return [...byProduct.values()].sort((a, b) => b.requirementCount - a.requirementCount);
  }
}
