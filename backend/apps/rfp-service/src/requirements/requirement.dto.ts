import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength, ValidateIf } from 'class-validator';
import { DECISION_REQUEST, DecisionRequest } from '../common/constants/rfp-requirement.constants';

/** POST /rfps/:rfpId/requirements/extraction */
export class RequestRequirementMappingDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Document version; latest when omitted' })
  @IsOptional()
  @IsUUID()
  versionId?: string;
}

/** GET /rfps/:rfpId/requirements */
export class RequirementReviewQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  versionId?: string;
}

/**
 * PUT /rfps/:rfpId/requirements/:requirementId/decision
 * ACCEPT the AI suggestion, SELECT a product/module (change or manual entry),
 * REJECT the AI suggestion, KEEP the requirement without a product, or CLEAR the
 * decision (leave unfilled).
 */
export class DecideRequirementDto {
  @ApiProperty({ enum: DECISION_REQUEST })
  @IsIn(DECISION_REQUEST as unknown as string[])
  action!: DecisionRequest;

  @ApiPropertyOptional({ description: 'Catalogue product id (required for SELECT)' })
  @ValidateIf((dto: DecideRequirementDto) => dto.action === 'SELECT' || dto.productId !== undefined)
  @IsString()
  @MaxLength(32)
  productId?: string;

  @ApiPropertyOptional({ description: 'Catalogue module id of that product', nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  moduleId?: string | null;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}
