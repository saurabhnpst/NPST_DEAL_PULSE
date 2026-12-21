import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RFP_FIELD_REVIEW_STATUS } from '../common/constants/rfp-extraction.constants';
import { RfpExtractedField } from '../entities/rfp-extracted-field.entity';
import { RfpInformationExtractionJob } from '../entities/rfp-information-extraction-job.entity';

const OPEN_STATUSES: string[] = [RFP_FIELD_REVIEW_STATUS.DRAFT, RFP_FIELD_REVIEW_STATUS.UNRESOLVED];

/** True when AI filled the value and nobody has accepted, corrected or cleared it yet. */
export function needsAiReview(field: Pick<RfpExtractedField, 'extractedValue' | 'reviewStatus' | 'metadataJson'>): boolean {
  const provider = field.metadataJson?.provider;
  return Boolean(field.extractedValue) && typeof provider === 'string' && provider.includes('llm') && OPEN_STATUSES.includes(field.reviewStatus);
}

/** Stops a synopsis from being submitted while AI-filled values are waiting for Sales. */
@Injectable()
export class AiFieldReviewService {
  constructor(
    @InjectRepository(RfpInformationExtractionJob) private readonly jobRepo: Repository<RfpInformationExtractionJob>,
    @InjectRepository(RfpExtractedField) private readonly fieldRepo: Repository<RfpExtractedField>,
  ) {}

  async assertReviewed(rfpId: string): Promise<void> {
    const job = await this.jobRepo.findOne({ where: { rfpId }, order: { createdAt: 'DESC' } });
    if (!job) return;
    const fields = await this.fieldRepo.find({ where: { extractionJobId: job.id } });
    const waiting = fields.filter(needsAiReview).map((f) => f.displayName);
    if (waiting.length > 0) {
      throw new ConflictException(`Accept or clear the AI-filled fields before submitting: ${waiting.join(', ')}`);
    }
  }
}
