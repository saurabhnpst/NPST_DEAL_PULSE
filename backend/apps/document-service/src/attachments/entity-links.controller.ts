import { Body, Controller, Headers, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { EndEntityLinksDto } from '../dto/end-entity-links.dto';

import { AttachmentsService, EndEntityLinksResult } from './attachments.service';

/**
 * Entity-level link operations, used by other services when their record changes
 * (e.g. Lead Service when a lead is deleted, RFP Service when an RFP is deleted or
 * moved to another lead). Shares the `/entity-documents` path already routed by
 * the API Gateway to Document Service.
 */
@ApiTags('Document Attachments')
@Controller('entity-documents')
export class EntityLinksController {
  constructor(private readonly attachmentsService: AttachmentsService) {}

  @Post('end-links')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'End (soft-delete) all active links of an entity, keeping them as history' })
  @ApiResponse({ status: 200, description: 'Number of links ended (0 when none were active)' })
  endLinks(
    @Body() dto: EndEntityLinksDto,
    @Headers('x-user-id') actorId?: string,
  ): Promise<EndEntityLinksResult> {
    return this.attachmentsService.endLinksForEntity(dto, actorId);
  }
}
