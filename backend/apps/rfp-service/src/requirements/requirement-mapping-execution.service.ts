import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { PDF_PROCESSING_STATUS } from '../common/constants/pdf-processing-status.constants';
import { REQUIREMENT_JOB_STATUS } from '../common/constants/rfp-requirement.constants';
import { PdfTextNotReadyError } from '../common/exceptions/information-extraction.errors';
import { RequirementMappingConfig } from '../config/requirement-mapping.config';
import { RfpPdfPageText } from '../entities/rfp-pdf-page-text.entity';
import { RfpPdfProcessingJob } from '../entities/rfp-pdf-processing-job.entity';
import { RfpRequirementMappingJob } from '../entities/rfp-requirement-mapping-job.entity';
import { RfpRequirementRecord } from '../entities/rfp-requirement.entity';
import { RfpRequirementSuggestion } from '../entities/rfp-requirement-suggestion.entity';
import { PageTextInput } from '../field-mapping/extraction-provider.interface';
import { LlmError } from '../llm/llm.errors';
import { chunkPages, LlmRequirementExtractorService } from './llm-requirement-extractor.service';
import { SuggestionDraft } from './llm-product-suggester.service';
import { RequirementDraft } from './requirement-draft';
import { RequirementSuggestionRunner } from './requirement-suggestion-runner';
import { splitRequirements } from './rule-requirement-splitter';

export interface RequirementMappingQueuePayload {
  jobId: string;
}

/**
 * Worker logic: reuse the page text already produced by PDF processing (pdf.js /
 * OCR), extract requirement records, then store AI suggestions. Idempotent: a
 * completed job is skipped; a retried job clears its own partial rows first.
 */
@Injectable()
export class RequirementMappingExecutionService {
  private readonly logger = new Logger(RequirementMappingExecutionService.name);
  private readonly config: RequirementMappingConfig;

  constructor(
    @InjectRepository(RfpRequirementMappingJob) private readonly jobRepo: Repository<RfpRequirementMappingJob>,
    @InjectRepository(RfpRequirementRecord) private readonly requirementRepo: Repository<RfpRequirementRecord>,
    @InjectRepository(RfpRequirementSuggestion) private readonly suggestionRepo: Repository<RfpRequirementSuggestion>,
    @InjectRepository(RfpPdfProcessingJob) private readonly pdfJobRepo: Repository<RfpPdfProcessingJob>,
    @InjectRepository(RfpPdfPageText) private readonly pageRepo: Repository<RfpPdfPageText>,
    private readonly dataSource: DataSource,
    private readonly extractor: LlmRequirementExtractorService,
    private readonly suggestions: RequirementSuggestionRunner,
    configService: ConfigService,
  ) {
    this.config = configService.getOrThrow<RequirementMappingConfig>('requirementMapping');
  }

  async execute(payload: RequirementMappingQueuePayload): Promise<void> {
    const job = await this.jobRepo.findOne({ where: { id: payload.jobId } });
    if (!job || job.status === REQUIREMENT_JOB_STATUS.COMPLETED) return;
    await this.clearPartialRows(job.id);
    await this.jobRepo.update(job.id, { status: REQUIREMENT_JOB_STATUS.PROCESSING, startedAt: new Date(), errorCode: null, errorMessage: null });
    try {
      const pages = await this.loadPages(job);
      const drafts = await this.extract(pages);
      const saved = await this.saveRequirements(job, drafts);
      const run = await this.suggestions.run(saved, this.config.suggestBatchSize);
      await this.saveSuggestions(run.suggestions);
      await this.jobRepo.update(job.id, {
        status: REQUIREMENT_JOB_STATUS.COMPLETED,
        suggestionStatus: run.status,
        model: run.model,
        catalogueSnapshot: run.catalogueSnapshot,
        requirementCount: saved.length,
        completedAt: new Date(),
      });
    } catch (error) {
      await this.markFailed(job.id, error);
      throw error;
    }
  }

  private async clearPartialRows(jobId: string): Promise<void> {
    const ids = (await this.requirementRepo.find({ where: { jobId }, select: { id: true } })).map((r) => r.id);
    if (ids.length === 0) return;
    await this.suggestionRepo.delete({ requirementId: In(ids) });
    await this.requirementRepo.delete({ jobId });
  }

  /** Page text from the latest finished PDF processing of this document (no re-OCR). */
  private async loadPages(job: RfpRequirementMappingJob): Promise<PageTextInput[]> {
    const pdfJob = await this.pdfJobRepo.findOne({
      where: { rfpId: job.rfpId, documentId: job.documentId },
      order: { attempt: 'DESC' },
    });
    const ready = pdfJob && (pdfJob.status === PDF_PROCESSING_STATUS.COMPLETED || pdfJob.status === PDF_PROCESSING_STATUS.PARTIAL);
    if (!ready) throw new PdfTextNotReadyError();
    const pages = await this.pageRepo.find({ where: { jobId: pdfJob.id, hasUsableText: true }, order: { pageNumber: 'ASC' } });
    if (pages.length === 0) throw new PdfTextNotReadyError();
    return pages.map((p) => ({ pageNumber: p.pageNumber, text: p.textContent }));
  }

  /** LLM per chunk when configured; a chunk whose LLM call fails falls back to the rules. */
  private async extract(pages: PageTextInput[]): Promise<RequirementDraft[]> {
    const max = this.config.maxRequirements;
    if (!this.extractor.isAvailable()) return splitRequirements(pages, max);
    const out: RequirementDraft[] = [];
    for (const chunk of chunkPages(pages, this.config.chunkChars)) {
      out.push(...(await this.extractChunk(chunk)));
      if (out.length >= max) break;
    }
    return out.slice(0, max);
  }

  private async extractChunk(chunk: PageTextInput[]): Promise<RequirementDraft[]> {
    try {
      return await this.extractor.extractChunk(chunk);
    } catch (error) {
      const code = error instanceof LlmError ? error.code : 'LLM_ERROR';
      this.logger.warn(`Requirement extraction chunk failed (${code}); using rule-based extraction for pages ${chunk[0]?.pageNumber}-${chunk[chunk.length - 1]?.pageNumber}`);
      return splitRequirements(chunk, Number.MAX_SAFE_INTEGER);
    }
  }

  private saveRequirements(job: RfpRequirementMappingJob, drafts: RequirementDraft[]): Promise<RfpRequirementRecord[]> {
    const rows = drafts.map((d, i) =>
      this.requirementRepo.create({
        jobId: job.id,
        rfpId: job.rfpId,
        versionId: job.versionId,
        documentId: job.documentId,
        seq: i + 1,
        requirementText: d.text,
        category: d.category,
        pageNumber: d.pageNumber,
        clauseRef: d.clauseRef,
        evidence: d.evidence,
        extractionMethod: d.method,
        textStatus: d.textStatus,
      }),
    );
    return rows.length ? this.requirementRepo.save(rows, { chunk: 100 }) : Promise.resolve([]);
  }

  private async saveSuggestions(drafts: Map<string, SuggestionDraft>): Promise<void> {
    const rows = [...drafts.entries()].map(([requirementId, d]) => this.suggestionRepo.create({ requirementId, ...d }));
    if (rows.length === 0) return;
    await this.dataSource.transaction((manager) => manager.save(rows, { chunk: 100 }));
  }

  private async markFailed(jobId: string, error: unknown): Promise<void> {
    await this.jobRepo.update(jobId, {
      status: REQUIREMENT_JOB_STATUS.FAILED,
      completedAt: new Date(),
      errorCode: error instanceof LlmError ? error.code : error instanceof Error ? error.name.slice(0, 64) : 'REQUIREMENT_MAPPING_ERROR',
      errorMessage: error instanceof Error ? error.message.slice(0, 480) : 'Requirement mapping failed',
    });
  }
}
