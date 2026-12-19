import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import {
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { AttachDocumentDto } from '../dto/attach-document.dto';
import {
  DetachAttachmentQueryDto,
  ListAttachmentsQueryDto,
} from '../dto/attachment-queries.dto';

import type { IdentityRequest } from '../../../../libs/common/src/auth/require-internal-identity';

import { AttachmentsService } from './attachments.service';
import { assertMayUploadRfp, isRfpLink } from './rfp-upload.rule';
import { UnlinkPermissionService } from './unlink-permission.service';

@ApiTags('Document Attachments')
@Controller('documents/:documentId/attachments')
export class AttachmentsController {
  constructor(
    private readonly attachmentsService: AttachmentsService,
    private readonly unlinkPermission: UnlinkPermissionService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Attach a document to a CRM entity' })
  @ApiParam({ name: 'documentId', description: 'Document UUID' })
  attach(
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @Body() dto: AttachDocumentDto,
    @Req() req: IdentityRequest,
  ) {
    if (isRfpLink(dto)) assertMayUploadRfp(req.dealpulseIdentity);
    return this.attachmentsService.attach(documentId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List active attachments for a document (includeEnded=true adds history)' })
  list(
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @Query() query: ListAttachmentsQueryDto,
  ) {
    return this.attachmentsService.listDocumentAttachments(
      documentId,
      query.includeEnded === 'true',
    );
  }

  @Delete(':attachmentId')
  @ApiOperation({ summary: 'End a link (soft delete): the file stays and the link is kept as history' })
  @ApiResponse({ status: 200, description: 'Link ended' })
  async detach(
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
    @Query() query: DetachAttachmentQueryDto,
    @Req() req: IdentityRequest,
    @Headers('x-user-id') actorId?: string,
  ) {
    const link = await this.attachmentsService.getAttachment(documentId, attachmentId);
    await this.unlinkPermission.assertMayUnlink(req.dealpulseIdentity, link);
    return this.attachmentsService.detach(documentId, attachmentId, {
      reason: query.reason,
      endedBy: actorId,
    });
  }
}
