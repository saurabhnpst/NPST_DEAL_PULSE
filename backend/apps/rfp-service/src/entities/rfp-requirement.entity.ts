import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import {
  ExtractionMethod,
  RequirementTextStatus,
} from '../common/constants/rfp-requirement.constants';

/** One requirement extracted from an RFP, traceable to document, page and clause. Never edited. */
@Entity('rfp_requirements')
@Index('UQ_rfp_req_job_seq', ['jobId', 'seq'], { unique: true })
@Index('IDX_rfp_req_rfp', ['rfpId'])
export class RfpRequirementRecord {
  @ApiProperty({ format: 'uuid' })
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ApiProperty({ format: 'uuid' })
  @Column({ name: 'job_id', type: 'char', length: 36 })
  jobId!: string;

  @ApiProperty({ format: 'uuid' })
  @Column({ name: 'rfp_id', type: 'char', length: 36 })
  rfpId!: string;

  @ApiProperty({ format: 'uuid' })
  @Column({ name: 'version_id', type: 'char', length: 36 })
  versionId!: string;

  @ApiProperty({ format: 'uuid', description: 'Source document (Document Service id)' })
  @Column({ name: 'document_id', type: 'char', length: 36 })
  documentId!: string;

  @ApiProperty({ description: 'Order within the run, from 1' })
  @Column({ type: 'int' })
  seq!: number;

  @ApiProperty()
  @Column({ name: 'requirement_text', type: 'text' })
  requirementText!: string;

  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 32, nullable: true })
  category?: string | null;

  @ApiPropertyOptional()
  @Column({ name: 'page_number', type: 'int', nullable: true })
  pageNumber?: number | null;

  @ApiPropertyOptional({ description: 'Section / clause reference as stated, e.g. 4.2.1' })
  @Column({ name: 'clause_ref', type: 'varchar', length: 64, nullable: true })
  clauseRef?: string | null;

  @ApiPropertyOptional({ description: 'Supporting text from the RFP' })
  @Column({ type: 'text', nullable: true })
  evidence?: string | null;

  @ApiProperty()
  @Column({ name: 'extraction_method', type: 'varchar', length: 16 })
  extractionMethod!: ExtractionMethod;

  @ApiProperty()
  @Column({ name: 'text_status', type: 'varchar', length: 16 })
  textStatus!: RequirementTextStatus;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 6 })
  createdAt!: Date;
}
