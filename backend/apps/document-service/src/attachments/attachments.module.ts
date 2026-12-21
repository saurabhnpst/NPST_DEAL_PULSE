import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Document as DocumentEntity } from '../entities/document.entity';
import { DocumentAttachment } from '../entities/document-attachment.entity';

import { AttachmentsController } from './attachments.controller';
import { AttachmentsService } from './attachments.service';
import { EntityLinksController } from './entity-links.controller';
import { UnlinkPermissionService } from './unlink-permission.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([DocumentEntity, DocumentAttachment]),
  ],
  controllers: [AttachmentsController, EntityLinksController],
  providers: [AttachmentsService, UnlinkPermissionService],
  exports: [AttachmentsService],
})
export class AttachmentsModule {}