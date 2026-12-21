import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CatalogueClient } from '../clients/catalogue.client';
import { RFP_REQUIREMENT_QUEUE } from '../common/constants/rfp-requirement.constants';
import requirementMappingConfig from '../config/requirement-mapping.config';
import { RfpPdfPageText } from '../entities/rfp-pdf-page-text.entity';
import { RfpPdfProcessingJob } from '../entities/rfp-pdf-processing-job.entity';
import { RfpRequirementDecision } from '../entities/rfp-requirement-decision.entity';
import { RfpRequirementMappingJob } from '../entities/rfp-requirement-mapping-job.entity';
import { RfpRequirementRecord } from '../entities/rfp-requirement.entity';
import { RfpRequirementSuggestion } from '../entities/rfp-requirement-suggestion.entity';
import { Rfp } from '../entities/rfp.entity';
import { InformationExtractionModule } from '../information-extraction/information-extraction.module';
import { LlmModule } from '../llm/llm.module';
import { RequirementMappingProcessor } from '../workers/requirement-mapping.processor';
import { LlmProductSuggesterService } from './llm-product-suggester.service';
import { LlmRequirementExtractorService } from './llm-requirement-extractor.service';
import { RequirementDecisionService } from './requirement-decision.service';
import { RequirementMappingExecutionService } from './requirement-mapping-execution.service';
import { RequirementReviewService } from './requirement-review.service';
import { RequirementSuggestionRunner } from './requirement-suggestion-runner';
import { ConfirmedRequirementsService } from './confirmed-requirements.service';
import { OpportunityRequirementsController } from './opportunity-requirements.controller';
import { RequirementsController } from './requirements.controller';
import { LeadServiceClient } from '../clients/lead-service.client';
import { OpportunityServiceClient } from '../clients/opportunity-service.client';
import { ApplyFinalSelectionsService } from './apply-final-selections.service';
import { LeadRfpOpportunityBridgeService } from './lead-rfp-opportunity-bridge.service';

/** Requirement extraction, AI product/module suggestions (OpenRouter) and Sales Manager review. */
@Module({
  imports: [
    ConfigModule.forFeature(requirementMappingConfig),
    LlmModule,
    InformationExtractionModule,
    TypeOrmModule.forFeature([
      Rfp,
      RfpRequirementMappingJob,
      RfpRequirementRecord,
      RfpRequirementSuggestion,
      RfpRequirementDecision,
      RfpPdfProcessingJob,
      RfpPdfPageText,
    ]),
    BullModule.registerQueue({ name: RFP_REQUIREMENT_QUEUE }),
  ],
  controllers: [RequirementsController, OpportunityRequirementsController],
  providers: [
    LeadServiceClient,
    OpportunityServiceClient,
    LeadRfpOpportunityBridgeService,
    ApplyFinalSelectionsService,
    CatalogueClient,
    LlmRequirementExtractorService,
    LlmProductSuggesterService,
    RequirementSuggestionRunner,
    RequirementMappingExecutionService,
    RequirementReviewService,
    RequirementDecisionService,
    ConfirmedRequirementsService,
    RequirementMappingProcessor,
  ],
  exports: [RequirementReviewService, ApplyFinalSelectionsService, LeadRfpOpportunityBridgeService],
})
export class RequirementsModule {}
