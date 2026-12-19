import { Injectable, Logger } from '@nestjs/common';
import {
  SUGGESTION_RUN_STATUS,
  SUGGESTION_STATUS,
  SuggestionRunStatus,
} from '../common/constants/rfp-requirement.constants';
import { CatalogueClient, CatalogueProduct } from '../clients/catalogue.client';
import { LlmError } from '../llm/llm.errors';
import { LlmJsonClient } from '../llm/llm-json.client';
import { RfpRequirementRecord } from '../entities/rfp-requirement.entity';
import { CatalogueSnapshot } from '../entities/rfp-requirement-mapping-job.entity';
import {
  emptySuggestion,
  LlmProductSuggesterService,
  SuggestionDraft,
} from './llm-product-suggester.service';

export interface SuggestionRunResult {
  status: SuggestionRunStatus;
  model: string | null;
  /** Ids + names the AI was given (audit); null when no catalogue was read. */
  catalogueSnapshot: CatalogueSnapshot | null;
  /** By requirement id. */
  suggestions: Map<string, SuggestionDraft>;
}

const snapshotOf = (catalogue: CatalogueProduct[]): CatalogueSnapshot =>
  catalogue.map((p) => ({ id: p.id, name: p.name, modules: p.modules.map((m) => ({ id: m.id, name: m.name })) }));

/**
 * Runs AI suggestions for saved requirements in batches. Failures never stop the
 * run: affected requirements get a NOT_AVAILABLE suggestion and stay open for
 * manual completion.
 */
@Injectable()
export class RequirementSuggestionRunner {
  private readonly logger = new Logger(RequirementSuggestionRunner.name);

  constructor(
    private readonly llm: LlmJsonClient,
    private readonly catalogueClient: CatalogueClient,
    private readonly suggester: LlmProductSuggesterService,
  ) {}

  async run(requirements: RfpRequirementRecord[], batchSize: number): Promise<SuggestionRunResult> {
    const model = this.llm.modelId();
    if (requirements.length === 0) return this.unavailable(requirements, SUGGESTION_RUN_STATUS.NO_REQUIREMENTS, model, null);
    if (!this.llm.isConfigured()) return this.unavailable(requirements, SUGGESTION_RUN_STATUS.AI_NOT_CONFIGURED, null, null);
    let catalogue: CatalogueProduct[];
    try {
      catalogue = await this.catalogueClient.activeCatalogue();
    } catch {
      return this.unavailable(requirements, SUGGESTION_RUN_STATUS.CATALOGUE_UNAVAILABLE, model, null);
    }
    if (catalogue.length === 0) return this.unavailable(requirements, SUGGESTION_RUN_STATUS.CATALOGUE_UNAVAILABLE, model, []);
    return this.runBatches(requirements, catalogue, batchSize, model);
  }

  private async runBatches(
    requirements: RfpRequirementRecord[],
    catalogue: CatalogueProduct[],
    batchSize: number,
    model: string | null,
  ): Promise<SuggestionRunResult> {
    const suggestions = new Map<string, SuggestionDraft>();
    let failedBatches = 0;
    for (let start = 0; start < requirements.length; start += batchSize) {
      const batch = requirements.slice(start, start + batchSize);
      const failed = await this.runBatch(batch, catalogue, suggestions, model);
      if (failed) failedBatches++;
    }
    const total = Math.ceil(requirements.length / batchSize);
    const status = failedBatches === 0
      ? SUGGESTION_RUN_STATUS.SUGGESTED
      : failedBatches === total ? SUGGESTION_RUN_STATUS.AI_FAILED : SUGGESTION_RUN_STATUS.PARTIAL;
    return { status, model, catalogueSnapshot: snapshotOf(catalogue), suggestions };
  }

  /** Returns true when the batch failed (its requirements get NOT_AVAILABLE). */
  private async runBatch(
    batch: RfpRequirementRecord[],
    catalogue: CatalogueProduct[],
    into: Map<string, SuggestionDraft>,
    model: string | null,
  ): Promise<boolean> {
    try {
      const input = batch.map((r, i) => ({ ref: i + 1, text: r.requirementText, category: r.category ?? null }));
      const byRef = await this.suggester.suggestBatch(input, catalogue);
      batch.forEach((r, i) => into.set(r.id, byRef.get(i + 1) ?? emptySuggestion(SUGGESTION_STATUS.UNCLASSIFIED, model)));
      return false;
    } catch (error) {
      const code = error instanceof LlmError ? error.code : 'LLM_ERROR';
      this.logger.warn(`Suggestion batch failed (${code}); ${batch.length} requirement(s) left for manual mapping`);
      batch.forEach((r) => into.set(r.id, emptySuggestion(SUGGESTION_STATUS.NOT_AVAILABLE, model, `AI suggestion unavailable (${code})`)));
      return true;
    }
  }

  private unavailable(
    requirements: RfpRequirementRecord[],
    status: SuggestionRunStatus,
    model: string | null,
    snapshot: CatalogueSnapshot | null,
  ): SuggestionRunResult {
    const suggestions = new Map<string, SuggestionDraft>();
    requirements.forEach((r) => suggestions.set(r.id, emptySuggestion(SUGGESTION_STATUS.NOT_AVAILABLE, model, `AI suggestion unavailable (${status})`)));
    return { status, model, catalogueSnapshot: snapshot, suggestions };
  }
}
