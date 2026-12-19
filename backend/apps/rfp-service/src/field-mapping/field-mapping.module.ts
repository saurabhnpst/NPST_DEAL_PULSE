import { LlmModule } from '../llm/llm.module';
import { LlmFieldExtractorService } from './llm-field-extractor.service';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RfpFieldMappingConfig } from '../entities/rfp-field-mapping-config.entity';
import { FieldMappingService } from './field-mapping.service';
import { RuleBasedExtractorService } from './rule-based-extractor.service';

@Module({
  imports: [TypeOrmModule.forFeature([RfpFieldMappingConfig]), LlmModule],
  providers: [FieldMappingService, RuleBasedExtractorService, LlmFieldExtractorService],
  exports: [FieldMappingService, RuleBasedExtractorService, LlmFieldExtractorService],
})
export class FieldMappingModule {}