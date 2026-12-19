import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import {
  RequirementJobStatus,
  SuggestionRunStatus,
} from '../common/constants/rfp-requirement.constants';

/** Catalogue entries (ids + names) the AI was given in a run. */
export type CatalogueSnapshot = Array<{ id: string; name: string; modules: Array<{ id: string; name: string }> }>;

/** One requirement extraction + AI suggestion run for an RFP document version. */
@Entity('rfp_requirement_mapping_jobs')
@Index('IDX_rfp_req_job_version', ['rfpId', 'versionId'])
export class RfpRequirementMappingJob {
  @ApiProperty({ format: 'uuid' })
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ApiProperty({ format: 'uuid' })
  @Column({ name: 'rfp_id', type: 'char', length: 36 })
  rfpId!: string;

  @ApiProperty({ format: 'uuid' })
  @Column({ name: 'version_id', type: 'char', length: 36 })
  versionId!: string;

  @ApiProperty({ format: 'uuid' })
  @Column({ name: 'document_id', type: 'char', length: 36 })
  documentId!: string;

  @ApiProperty()
  @Column({ type: 'varchar', length: 24 })
  status!: RequirementJobStatus;

  @ApiPropertyOptional()
  @Column({ name: 'suggestion_status', type: 'varchar', length: 32, nullable: true })
  suggestionStatus?: SuggestionRunStatus | null;

  @ApiPropertyOptional({ description: 'OpenRouter model used, when AI ran' })
  @Column({ type: 'varchar', length: 128, nullable: true })
  model?: string | null;

  @ApiPropertyOptional({ description: 'Active catalogue (ids + names) the AI was given, for audit' })
  @Column({ name: 'catalogue_snapshot', type: 'json', nullable: true })
  catalogueSnapshot?: CatalogueSnapshot | null;

  @ApiProperty()
  @Column({ name: 'requirement_count', type: 'int', default: 0 })
  requirementCount!: number;

  @ApiPropertyOptional()
  @Column({ name: 'error_code', type: 'varchar', length: 64, nullable: true })
  errorCode?: string | null;

  @ApiPropertyOptional()
  @Column({ name: 'error_message', type: 'varchar', length: 500, nullable: true })
  errorMessage?: string | null;

  @ApiPropertyOptional()
  @Column({ name: 'requested_by', type: 'varchar', length: 100, nullable: true })
  requestedBy?: string | null;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 6 })
  createdAt!: Date;

  @ApiPropertyOptional()
  @Column({ name: 'started_at', type: 'datetime', precision: 6, nullable: true })
  startedAt?: Date | null;

  @ApiPropertyOptional()
  @Column({ name: 'completed_at', type: 'datetime', precision: 6, nullable: true })
  completedAt?: Date | null;
}
