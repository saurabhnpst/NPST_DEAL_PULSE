import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  DecisionAction,
  ExtractionMethod,
  RequirementTextStatus,
} from '../common/constants/rfp-requirement.constants';

/** Current Sales Manager decision exposed to downstream services (never AI suggestion fields). */
export class RequirementDecisionSnapshotDto {
  @ApiProperty()
  action!: DecisionAction;

  @ApiPropertyOptional()
  productId?: string | null;

  @ApiPropertyOptional()
  productName?: string | null;

  @ApiPropertyOptional()
  moduleId?: string | null;

  @ApiPropertyOptional()
  moduleName?: string | null;

  @ApiProperty()
  decidedAt!: string;

  @ApiProperty()
  decidedBy!: string;
}

/**
 * Sales Manager–reviewed requirement for Assignment Service intake.
 * `productTsp` / `products` come only from validated decisions, never from AI suggestions.
 */
export class ConfirmedRequirementForAssignmentDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  rfpId!: string;

  @ApiPropertyOptional({ description: 'Clause / section ref (duplicate of clauseRef for assignment intake)' })
  requirementRef?: string | null;

  @ApiProperty()
  title!: string;

  @ApiPropertyOptional()
  details?: string | null;

  @ApiPropertyOptional()
  pageNumber?: number | null;

  @ApiPropertyOptional()
  clauseRef?: string | null;

  @ApiPropertyOptional()
  evidence?: string | null;

  @ApiProperty()
  textStatus!: RequirementTextStatus;

  @ApiProperty()
  extractionMethod!: ExtractionMethod;

  @ApiPropertyOptional({ type: RequirementDecisionSnapshotDto })
  decision?: RequirementDecisionSnapshotDto | null;

  @ApiPropertyOptional({
    description: 'NPST product name from a validated Sales Manager decision only',
  })
  productTsp?: string | null;

  @ApiPropertyOptional({ type: [String] })
  products?: string[] | null;
}