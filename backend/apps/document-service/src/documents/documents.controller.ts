import {
  Body,
  Controller,
  Delete,
  Get,
  MethodNotAllowedException,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { Response } from 'express';
import {
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { PaginationQueryDto } from '../dto/pagination-query.dto';
import { UpdateDocumentMetadataDto } from '../dto/update-document-metadata.dto';

import { DocumentsService } from './documents.service';

@ApiTags('Documents')
@Controller('documents')
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Get()
  @ApiOperation({ summary: 'List documents with pagination' })
  list(@Query() query: PaginationQueryDto) {
    return this.documentsService.listDocuments(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get document metadata by ID' })
  @ApiParam({ name: 'id', description: 'Document UUID' })
  getById(@Param('id', ParseUUIDPipe) id: string) {
    return this.documentsService.getById(id);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Update editable metadata fields (originalName, uploadedBy)',
  })
  updateMetadata(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDocumentMetadataDto,
  ) {
    return this.documentsService.updateMetadata(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Disabled: files are never permanently deleted, only unlinked' })
  @ApiResponse({ status: 405, description: 'Files cannot be deleted; end the link instead' })
  deleteDocument(): never {
    throw new MethodNotAllowedException('Files cannot be deleted; unlink the file from the record instead');
  }

  @Get(':id/download')
  @ApiOperation({ summary: 'Download the current version of a document' })
  @ApiParam({ name: 'id', description: 'Document UUID' })
  @ApiResponse({ status: 200, description: 'Document downloaded successfully' })
  @ApiResponse({ status: 404, description: 'Document not found' })
  async downloadDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const document = await this.documentsService.getDocumentForDownload(id);
    res.set({
      'Content-Type': document.mimeType,
      'Content-Disposition': `attachment; filename="${encodeURIComponent(document.originalName)}"`,
      'Content-Length': document.size.toString(),
    });
    return new StreamableFile(document.stream);
  }
}