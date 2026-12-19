import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, Matches } from 'class-validator';

import { LINK_END_REASON_PATTERN } from './end-entity-links.dto';

export class DetachAttachmentQueryDto {
  @ApiPropertyOptional({ example: 'MANUALLY_DETACHED' })
  @IsOptional()
  @IsString()
  @Matches(LINK_END_REASON_PATTERN, { message: 'reason must be an UPPER_SNAKE_CASE code' })
  reason?: string;
}

export class ListAttachmentsQueryDto {
  @ApiPropertyOptional({ enum: ['true', 'false'], description: 'Also return ended links (history)' })
  @IsOptional()
  @IsIn(['true', 'false'])
  includeEnded?: 'true' | 'false';
}
