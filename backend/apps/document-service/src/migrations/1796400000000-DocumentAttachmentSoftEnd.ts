import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Document links are no longer hard-deleted: an ended link keeps its row with
 * endedAt / endedBy / endReason as a permanent record.
 *
 * Only ACTIVE links must be unique, so the old unique index on
 * (documentId, entityType, entityId, relationshipType) is replaced by one that
 * also includes `activeLinkKey`, a generated column that is 1 for an active link
 * and NULL for an ended one (MySQL allows any number of NULLs in a unique index).
 * The same document can therefore be re-linked after an earlier link was ended.
 */
export class DocumentAttachmentSoftEnd1796400000000 implements MigrationInterface {
  name = 'DocumentAttachmentSoftEnd1796400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE `document_attachments` ' +
        'ADD `endedAt` datetime(6) NULL, ' +
        'ADD `endedBy` varchar(100) NULL, ' +
        'ADD `endReason` varchar(100) NULL, ' +
        'ADD `activeLinkKey` tinyint GENERATED ALWAYS AS (IF(`endedAt` IS NULL, 1, NULL)) STORED',
    );
    await queryRunner.query('DROP INDEX `UQ_da_link` ON `document_attachments`');
    await queryRunner.query(
      'CREATE UNIQUE INDEX `UQ_da_active_link` ON `document_attachments` ' +
        '(`documentId`, `entityType`, `entityId`, `relationshipType`, `activeLinkKey`)',
    );
  }

  /**
   * Reverting restores "one row per link". Ended links cannot be represented in
   * the old schema, so this down() refuses to run while any exist instead of
   * silently deleting that history.
   */
  public async down(queryRunner: QueryRunner): Promise<void> {
    const rows: unknown = await queryRunner.query(
      'SELECT COUNT(*) AS n FROM `document_attachments` WHERE `endedAt` IS NOT NULL',
    );
    const endedCount = Array.isArray(rows) ? Number((rows[0] as { n?: unknown })?.n ?? 0) : 0;
    if (endedCount > 0) {
      throw new Error(
        `Cannot revert: ${endedCount} ended document link(s) would be lost. Export them first.`,
      );
    }
    await queryRunner.query('DROP INDEX `UQ_da_active_link` ON `document_attachments`');
    await queryRunner.query(
      'CREATE UNIQUE INDEX `UQ_da_link` ON `document_attachments` ' +
        '(`documentId`, `entityType`, `entityId`, `relationshipType`)',
    );
    await queryRunner.query(
      'ALTER TABLE `document_attachments` ' +
        'DROP COLUMN `activeLinkKey`, DROP COLUMN `endReason`, DROP COLUMN `endedBy`, DROP COLUMN `endedAt`',
    );
  }
}
