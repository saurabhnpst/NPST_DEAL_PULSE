import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';

import { Document } from './document.entity';

/**
 * A link between a document and a CRM entity. Links are never hard-deleted:
 * ending one sets endedAt / endedBy / endReason and keeps the row as history.
 * Uniqueness of ACTIVE links is enforced in the database by `UQ_da_active_link`
 * over a generated `activeLinkKey` column (see migration 1796400000000), which is
 * deliberately not mapped here.
 */
@Entity('document_attachments')
@Index(['entityType', 'entityId'])
@Index(['documentId'])
export class DocumentAttachment {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 36 })
  documentId!: string;

  @ManyToOne(() => Document, (document) => document.attachments, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'documentId' })
  document!: Document;

  @Column({ length: 50 })
  entityType!: string;

  @Column({ length: 100 })
  entityId!: string;

  @Column({ length: 50, default: 'ATTACHMENT' })
  relationshipType!: string;

  @CreateDateColumn()
  createdAt!: Date;

  /** When the link was ended; null while it is active. */
  @Column({ type: 'datetime', precision: 6, nullable: true })
  endedAt!: Date | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  endedBy!: string | null;

  /** Why the link was ended, e.g. RFP_MOVED_TO_OTHER_LEAD, RFP_DELETED, LEAD_DELETED. */
  @Column({ type: 'varchar', length: 100, nullable: true })
  endReason!: string | null;
}