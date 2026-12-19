import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { DecisionAction } from '../common/constants/rfp-requirement.constants';

/**
 * Sales Manager decision on a requirement. Append-only: a new decision supersedes
 * the previous one (superseded_at set), so every change stays on record. Only one
 * current decision per requirement (unique index on a generated column).
 */
@Entity('rfp_requirement_decisions')
@Index('IDX_rfp_req_decision_req', ['requirementId'])
@Index('IDX_rfp_req_decision_rfp', ['rfpId'])
export class RfpRequirementDecision {
  @ApiProperty({ format: 'uuid' })
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ApiProperty({ format: 'uuid' })
  @Column({ name: 'requirement_id', type: 'char', length: 36 })
  requirementId!: string;

  @ApiProperty({ format: 'uuid' })
  @Column({ name: 'rfp_id', type: 'char', length: 36 })
  rfpId!: string;

  @ApiProperty()
  @Column({ type: 'varchar', length: 16 })
  action!: DecisionAction;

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

  @ApiPropertyOptional({ format: 'uuid', description: 'AI suggestion this decision responds to' })
  @Column({ name: 'suggestion_id', type: 'char', length: 36, nullable: true })
  suggestionId?: string | null;

  @ApiPropertyOptional()
  @Column({ type: 'text', nullable: true })
  note?: string | null;

  @ApiProperty()
  @Column({ name: 'decided_by', type: 'varchar', length: 100 })
  decidedBy!: string;

  @ApiProperty()
  @Column({ name: 'decided_at', type: 'datetime', precision: 6 })
  decidedAt!: Date;

  @ApiPropertyOptional()
  @Column({ name: 'superseded_at', type: 'datetime', precision: 6, nullable: true })
  supersededAt?: Date | null;
}
