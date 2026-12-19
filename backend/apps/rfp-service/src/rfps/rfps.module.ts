import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DocumentsModule } from '../documents/documents.module';
import { InformationExtractionModule } from '../information-extraction/information-extraction.module';
import { RequirementsModule } from '../requirements/requirements.module';
import { PdfProcessingModule } from '../pdf-processing/pdf-processing.module';
import { Rfp } from '../entities/rfp.entity';
import { RfpsController } from './rfps.controller';
import { RfpsService } from './rfps.service';
import { SynopsisWorkflowService } from './synopsis-workflow.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Rfp]),
    DocumentsModule,
    PdfProcessingModule,
    InformationExtractionModule,
    RequirementsModule,
  ],
  controllers: [RfpsController],
  providers: [RfpsService, SynopsisWorkflowService],
})
export class RfpsModule {}