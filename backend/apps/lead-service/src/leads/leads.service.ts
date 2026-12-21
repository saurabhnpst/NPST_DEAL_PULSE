import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Lead } from '../entities/lead.entity';
import { HistoryService } from '../history/history.service';
import {
  computeDiff,
  pickWritableLeadSnapshot,
} from '../common/utils/object-diff.util';
import { CreateLeadDto } from './dto/create-lead.dto';
import { UpdateLeadDto } from './dto/update-lead.dto';
import { AssessNeedDto } from './dto/assess-need.dto';
import { DocumentIntegration } from '../integrations/document.integration';
import { RfpIntegration } from '../integrations/rfp.integration';
import { LeadLifecycleService } from './lead-lifecycle.service';
import { LeadApprovalStage, LeadLifecycleStage } from '../common/constants/lead-lifecycle.constants';

/** Set only by the approval workflow (approve / reject / send-back / link-opportunity), never by create or PATCH. */
const WORKFLOW_FIELDS = ['approvalStage', 'approved', 'converting'] as const;

const LEAD_DATE_FIELDS = [
  'stage1Entered',
  'stage2Entered',
  'stage3Entered',
  'stage4Entered',
  'lastTransferDate',
] as const;

@Injectable()
export class LeadsService {
  constructor(
    @InjectRepository(Lead)
    private readonly leadRepo: Repository<Lead>,
    private readonly historyService: HistoryService,
    private readonly lifecycleService: LeadLifecycleService,
    private readonly documentIntegration: DocumentIntegration,
    private readonly rfpIntegration: RfpIntegration,
  ) {}

  async create(dto: CreateLeadDto, changedBy?: string): Promise<Lead> {
    this.assertStatusAllowed(dto.status);
    const lead = this.leadRepo.create(this.mapDtoToEntity(this.withoutWorkflowFields(dto)));
    if (changedBy) lead.ownerId = changedBy; // whoever creates the lead owns it (decided 2026-12-19)
    this.lifecycleService.ensureDefaultStage(lead);
    const saved = await this.leadRepo.save(lead);
    await this.historyService.record(
      saved.id,
      'LEAD_CREATED',
      null,
      pickWritableLeadSnapshot(saved as unknown as Record<string, unknown>),
      changedBy,
    );
    return saved;
  }

  async findAll(): Promise<Lead[]> {
    return this.leadRepo.find({
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(id: string): Promise<Lead> {
    const lead = await this.leadRepo.findOne({
      where: { id },
      relations: { qualification: true },
    });
    if (!lead) {
      throw new NotFoundException(`Lead ${id} not found`);
    }
    return lead;
  }

  async update(
    id: string,
    dto: UpdateLeadDto,
    changedBy?: string,
  ): Promise<Lead> {
    const lead = await this.findOne(id);
    this.assertStatusChangeAllowed(lead, dto.status);
    const before = pickWritableLeadSnapshot(lead as unknown as Record<string, unknown>);
    this.applyDto(lead, this.withoutWorkflowFields(dto));
    const saved = await this.leadRepo.save(lead);
    const after = pickWritableLeadSnapshot(saved as unknown as Record<string, unknown>);
    const { oldValue, newValue } = computeDiff(before, after);
    if (Object.keys(newValue).length > 0) {
      await this.historyService.record(
        id,
        'LEAD_UPDATED',
        oldValue,
        newValue,
        changedBy,
      );
    }
    return saved;
  }

  async remove(id: string, changedBy?: string): Promise<void> {
    const lead = await this.findOne(id);
    const snapshot = pickWritableLeadSnapshot(lead as unknown as Record<string, unknown>);
    await this.leadRepo.softRemove(lead);
    await this.historyService.record(
      id,
      'LEAD_SOFT_DELETED',
      snapshot,
      null,
      changedBy,
    );
    await this.documentIntegration.endLeadLinks(id, changedBy);
  }

  async assessNeed(
    id: string,
    dto: AssessNeedDto,
    changedBy?: string,
  ): Promise<Lead> {
    const lead = await this.findOne(id);
    const before = pickWritableLeadSnapshot(lead as unknown as Record<string, unknown>);
    await this.lifecycleService.assessNeed(
      lead,
      dto.hasNeed,
      { reconnectInMonths: dto.reconnectInMonths },
    );
    const saved = await this.leadRepo.save(lead);
    const after = pickWritableLeadSnapshot(saved as unknown as Record<string, unknown>);
    const { oldValue, newValue } = computeDiff(before, after);
    await this.historyService.record(
      id,
      'LEAD_NEED_ASSESSED',
      oldValue,
      newValue,
      changedBy,
    );
    return saved;
  }

  async approveLead(id: string, changedBy?: string): Promise<Lead> {
    const lead = await this.findOne(id);
    // Safe to repeat (approval-service retries the sync after a failure).
    if (lead.approvalStage === LeadApprovalStage.APPROVED && (lead.convertedOpportunityId || lead.rfpInvolved)) {
      return lead;
    }
    const before = pickWritableLeadSnapshot(lead as unknown as Record<string, unknown>);
    await this.lifecycleService.markQualifiedAfterApproval(lead, changedBy);
    const saved = await this.leadRepo.save(lead);
    const after = pickWritableLeadSnapshot(saved as unknown as Record<string, unknown>);
    const { oldValue, newValue } = computeDiff(before, after);
    await this.historyService.record(
      id,
      'LEAD_APPROVED',
      oldValue,
      newValue,
      changedBy,
    );
    if (saved.convertedOpportunityId) {
      await this.rfpIntegration.attachOpportunityToLeadRfps(id, saved.convertedOpportunityId, changedBy);
    }
    return saved;
  }

  async rejectLead(id: string, reason: string, changedBy?: string): Promise<Lead> {
    const lead = await this.findOne(id);
    if (lead.approvalStage === LeadApprovalStage.REJECTED) {
      return lead;
    }
    return this.applyApprovalOutcome(lead, 'LEAD_REJECTED', changedBy, () =>
      this.lifecycleService.markRejectedAfterApproval(lead, reason),
    );
  }

  async linkOpportunity(id: string, opportunityId: string, changedBy?: string): Promise<Lead> {
    const lead = await this.findOne(id);
    if (lead.convertedOpportunityId) {
      return lead; // first link wins; never silently overwrite
    }
    const saved = await this.applyApprovalOutcome(lead, 'LEAD_CONVERTED', changedBy, () => {
      lead.convertedOpportunityId = opportunityId;
    });
    await this.rfpIntegration.attachOpportunityToLeadRfps(id, opportunityId, changedBy);
    return saved;
  }

  async sendBackLead(id: string, changedBy?: string): Promise<Lead> {
    const lead = await this.findOne(id);
    if (lead.approvalStage !== LeadApprovalStage.PENDING) {
      return lead;
    }
    return this.applyApprovalOutcome(lead, 'LEAD_SENT_BACK', changedBy, () =>
      this.lifecycleService.markSentBackAfterApproval(lead),
    );
  }

  private async applyApprovalOutcome(
    lead: Lead,
    action: string,
    changedBy: string | undefined,
    apply: () => void,
  ): Promise<Lead> {
    const before = pickWritableLeadSnapshot(lead as unknown as Record<string, unknown>);
    apply();
    const saved = await this.leadRepo.save(lead);
    const after = pickWritableLeadSnapshot(saved as unknown as Record<string, unknown>);
    const { oldValue, newValue } = computeDiff(before, after);
    await this.historyService.record(lead.id, action, oldValue, newValue, changedBy);
    return saved;
  }

  async moveToWorking(id: string, changedBy?: string): Promise<Lead> {
    const lead = await this.findOne(id);
    const before = pickWritableLeadSnapshot(lead as unknown as Record<string, unknown>);
    this.lifecycleService.moveToWorking(lead);
    const saved = await this.leadRepo.save(lead);
    const after = pickWritableLeadSnapshot(saved as unknown as Record<string, unknown>);
    const { oldValue, newValue } = computeDiff(before, after);
    await this.historyService.record(
      id,
      'LEAD_STAGE_WORKING',
      oldValue,
      newValue,
      changedBy,
    );
    return saved;
  }

  private withoutWorkflowFields<T extends CreateLeadDto | UpdateLeadDto>(dto: T): T {
    const copy = { ...dto } as Record<string, unknown>;
    for (const f of WORKFLOW_FIELDS) delete copy[f];
    return copy as T;
  }

  /** Qualified is reached only through approval. */
  private assertStatusAllowed(status?: string): void {
    if (status === LeadLifecycleStage.QUALIFIED) {
      throw new BadRequestException('A lead becomes Qualified only through approval');
    }
  }

  private assertStatusChangeAllowed(lead: Lead, status?: string): void {
    if (status === undefined || status === lead.status) return;
    this.assertStatusAllowed(status);
    if (lead.approvalStage === LeadApprovalStage.PENDING) {
      throw new BadRequestException('Lead is pending approval; its status cannot change until the approver decides');
    }
    if (lead.convertedOpportunityId || lead.approvalStage === LeadApprovalStage.APPROVED) {
      throw new BadRequestException('Lead is already approved or converted; its status cannot change');
    }
  }

  private mapDtoToEntity(dto: CreateLeadDto): Partial<Lead> {
    const payload = { ...dto } as Record<string, unknown>;
    for (const field of LEAD_DATE_FIELDS) {
      const value = payload[field];
      if (typeof value === 'string') {
        payload[field] = new Date(value);
      }
    }
    return payload as Partial<Lead>;
  }

  private applyDto(lead: Lead, dto: CreateLeadDto | UpdateLeadDto): Lead {
    const payload = { ...dto } as Record<string, unknown>;
    for (const field of LEAD_DATE_FIELDS) {
      const value = payload[field];
      if (typeof value === 'string') {
        payload[field] = new Date(value);
      }
    }
    Object.assign(lead, payload);
    return lead;
  }
}