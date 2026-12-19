import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';

import { DOCUMENT_ENTITY_TYPES } from '../common/document-entity-type';

/** Reason codes are short UPPER_SNAKE_CASE labels, e.g. RFP_DELETED. */
export const LINK_END_REASON_PATTERN = /^[A-Z][A-Z0-9_]{2,99}$/;
export const DEFAULT_LINK_END_REASON = 'MANUALLY_DETACHED';

/** End (soft-delete) every active link of one entity, optionally only for one document. */
export class EndEntityLinksDto {
  @ApiProperty({ enum: DOCUMENT_ENTITY_TYPES, example: 'LEAD' })
  @IsString()
  @IsIn([...DOCUMENT_ENTITY_TYPES])
  entityType!: string;

  @ApiProperty({ example: 'lead-uuid' })
  @IsString()
  @MaxLength(100)
  entityId!: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Only end links of this document' })
  @IsOptional()
  @IsUUID()
  documentId?: string;

  @ApiPropertyOptional({ example: 'RFP', description: 'Only end links with this relationship type' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  relationshipType?: string;

  @ApiProperty({ example: 'LEAD_DELETED' })
  @IsString()
  @Matches(LINK_END_REASON_PATTERN, { message: 'reason must be an UPPER_SNAKE_CASE code' })
  reason!: string;
}
