import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { SuggestionStatus } from '../common/constants/rfp-requirement.constants';

const decimalToNumber = {
  to: (value?: number | null) => value,
  from: (value?: string | null) => (value == null ? null : Number(value)),
};

/**
 * The AI's product/module suggestion for one requirement, kept unchanged even when
 * the Sales Manager decides differently. Product/module ids are catalogue ids
 * (Assignment Service) validated on save; names are snapshots at suggestion time.
 */
@Entity('rfp_requirement_suggestions')
@Index('UQ_rfp_req_suggestion', ['requirementId'], { unique: true })
export class RfpRequirementSuggestion {
  @ApiProperty({ format: 'uuid' })
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ApiProperty({ format: 'uuid' })
  @Column({ name: 'requirement_id', type: 'char', length: 36 })
  requirementId!: string;

  @ApiProperty()
  @Column({ type: 'varchar', length: 24 })
  status!: SuggestionStatus;

  @ApiPropertyOptional()
  @Column({ name: 'product_id', type: 'varchar', length: 32, nullable: true })
  productId?: string | null;

  @ApiPropertyOptional()
  @Column({ name: 'product_name', type: 'varchar', length: 128, nullable: true })
  productName?: string | null;

  @ApiPropertyOptional()
  @Column({ name: 'module_id', type: 'varchar', length: 32, nullable: true })
  moduleId?: string | null;

  @ApiPropertyOptional()
  @Column({ name: 'module_name', type: 'varchar', length: 128, nullable: true })
  moduleName?: string | null;

  @ApiPropertyOptional({ description: '0..1, advisory only' })
  @Column({ type: 'decimal', precision: 5, scale: 4, nullable: true, transformer: decimalToNumber })
  confidence?: number | null;

  @ApiPropertyOptional()
  @Column({ type: 'text', nullable: true })
  rationale?: string | null;

  @ApiPropertyOptional()
  @Column({ type: 'text', nullable: true })
  evidence?: string | null;

  @ApiProperty()
  @Column({ type: 'boolean', default: false })
  ambiguous!: boolean;

  @ApiPropertyOptional({ description: 'What the AI returned when it was not in the catalogue' })
  @Column({ name: 'invalid_reference', type: 'varchar', length: 255, nullable: true })
  invalidReference?: string | null;

  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 128, nullable: true })
  model?: string | null;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 6 })
  createdAt!: Date;
}
