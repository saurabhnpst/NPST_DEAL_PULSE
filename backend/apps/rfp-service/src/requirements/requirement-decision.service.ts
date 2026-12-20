import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import {
  DECISION_ACTION,
  DecisionAction,
  SUGGESTION_STATUS,
} from '../common/constants/rfp-requirement.constants';
import { CatalogueClient, CatalogueProduct } from '../clients/catalogue.client';
import { RfpRequirementDecision } from '../entities/rfp-requirement-decision.entity';
import { RfpRequirementRecord } from '../entities/rfp-requirement.entity';
import { RfpRequirementSuggestion } from '../entities/rfp-requirement-suggestion.entity';
import { DecideRequirementDto } from './requirement.dto';

interface ResolvedSelection {
  productId: string;
  productName: string;
  moduleId: string | null;
  moduleName: string | null;
}

interface DecisionValues {
  action: DecisionAction;
  selection: ResolvedSelection | null;
}

/** MySQL duplicate key, directly or wrapped in TypeORM's QueryFailedError. */
const isDuplicateKey = (error: unknown): boolean => {
  const e = error as { code?: unknown; driverError?: { code?: unknown } } | null;
  return e?.code === 'ER_DUP_ENTRY' || e?.driverError?.code === 'ER_DUP_ENTRY';
};

/**
 * Sales Manager decisions. The AI suggestion is never changed; each decision is a
 * new row (previous one superseded), recording who decided and when. Products and
 * modules are checked against the live catalogue, so nothing outside it is saved.
 */
@Injectable()
export class RequirementDecisionService {
  constructor(
    @InjectRepository(RfpRequirementRecord) private readonly requirementRepo: Repository<RfpRequirementRecord>,
    @InjectRepository(RfpRequirementSuggestion) private readonly suggestionRepo: Repository<RfpRequirementSuggestion>,
    @InjectRepository(RfpRequirementDecision) private readonly decisionRepo: Repository<RfpRequirementDecision>,
    private readonly dataSource: DataSource,
    private readonly catalogue: CatalogueClient,
  ) {}

  async decide(rfpId: string, requirementId: string, dto: DecideRequirementDto, decidedBy: string): Promise<RfpRequirementDecision> {
    const requirement = await this.requirementRepo.findOne({ where: { id: requirementId, rfpId } });
    if (!requirement) throw new NotFoundException(`Requirement ${requirementId} not found for RFP ${rfpId}`);
    const suggestion = await this.suggestionRepo.findOne({ where: { requirementId } });
    const values = await this.resolve(dto, suggestion);
    return this.save(requirement, suggestion, values, dto.note, decidedBy);
  }

  /** Newest first: every decision ever made on the requirement. */
  history(requirementId: string): Promise<RfpRequirementDecision[]> {
    return this.decisionRepo.find({ where: { requirementId }, order: { decidedAt: 'DESC' } });
  }

  private async resolve(dto: DecideRequirementDto, suggestion: RfpRequirementSuggestion | null): Promise<DecisionValues> {
    const suggested = suggestion?.status === SUGGESTION_STATUS.SUGGESTED && suggestion.productId ? suggestion : null;
    switch (dto.action) {
      case 'CLEAR':
        return { action: DECISION_ACTION.CLEARED, selection: null };
      case 'KEEP':
        return { action: DECISION_ACTION.KEPT, selection: null };
      case 'REJECT':
        if (!suggested) throw new ConflictException('There is no AI suggestion to reject');
        return { action: DECISION_ACTION.REJECTED, selection: null };
      case 'ACCEPT': {
        if (!suggested) throw new ConflictException('There is no AI suggestion to accept; select a product instead');
        const selection = await this.select(suggested.productId ?? '', suggested.moduleId ?? null);
        return { action: DECISION_ACTION.ACCEPTED, selection };
      }
      case 'SELECT': {
        if (!dto.productId?.trim()) throw new BadRequestException('productId is required to select a product');
        const selection = await this.select(dto.productId.trim(), dto.moduleId?.trim() || null);
        return { action: this.classify(selection, suggested), selection };
      }
      default:
        throw new BadRequestException('Unknown decision action');
    }
  }

  /** Same product and module as the AI → ACCEPTED; different → CHANGED; no AI suggestion → MANUAL. */
  private classify(selection: ResolvedSelection, suggested: RfpRequirementSuggestion | null): DecisionAction {
    if (!suggested) return DECISION_ACTION.MANUAL;
    const same = suggested.productId === selection.productId && (suggested.moduleId ?? null) === selection.moduleId;
    return same ? DECISION_ACTION.ACCEPTED : DECISION_ACTION.CHANGED;
  }

  private async select(productId: string, moduleId: string | null): Promise<ResolvedSelection> {
    const product = (await this.liveCatalogue()).find((p) => p.id === productId);
    if (!product) throw new ConflictException('That product is not active in the product catalogue');
    if (!moduleId) return { productId: product.id, productName: product.name, moduleId: null, moduleName: null };
    const module = product.modules.find((m) => m.id === moduleId);
    if (!module) throw new ConflictException(`That module is not an active module of ${product.name}`);
    return { productId: product.id, productName: product.name, moduleId: module.id, moduleName: module.name };
  }

  private async liveCatalogue(): Promise<CatalogueProduct[]> {
    try {
      return await this.catalogue.activeCatalogue();
    } catch {
      throw new ServiceUnavailableException('The product catalogue is unavailable; try again shortly');
    }
  }

  private async save(
    requirement: RfpRequirementRecord,
    suggestion: RfpRequirementSuggestion | null,
    values: DecisionValues,
    note: string | undefined,
    decidedBy: string,
  ): Promise<RfpRequirementDecision> {
    const now = new Date();
    try {
      return await this.dataSource.transaction(async (manager) => {
        await manager.update(RfpRequirementDecision, { requirementId: requirement.id, supersededAt: IsNull() }, { supersededAt: now });
        return manager.save(manager.create(RfpRequirementDecision, {
          requirementId: requirement.id,
          rfpId: requirement.rfpId,
          action: values.action,
          ...(values.selection ?? { productId: null, productName: null, moduleId: null, moduleName: null }),
          suggestionId: suggestion?.id ?? null,
          note: note?.trim() || null,
          decidedBy: decidedBy.slice(0, 100),
          decidedAt: now,
        }));
      });
    } catch (error) {
      if (isDuplicateKey(error)) throw new ConflictException('This requirement was just updated by someone else; reload and try again');
      throw error;
    }
  }
}
