import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Idempotent repair when `rfp_migrations` lists RfpSynopsis but columns were never applied (managed DB drift).
 */
export class RfpSynopsisRepair1796100000021 implements MigrationInterface {
  name = 'RfpSynopsisRepair1796100000021';

  private async columnExists(
    queryRunner: QueryRunner,
    table: string,
    column: string,
  ): Promise<boolean> {
    const rows = (await queryRunner.query(
      `SELECT COUNT(*) AS c FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
      [table, column],
    )) as { c: number }[];
    return Number(rows[0]?.c ?? 0) > 0;
  }

  private async addColumn(queryRunner: QueryRunner, ddl: string): Promise<void> {
    await queryRunner.query(ddl);
  }

  public async up(queryRunner: QueryRunner): Promise<void> {
    const adds: Array<{ col: string; ddl: string }> = [
      { col: 'synopsis_status', ddl: 'ALTER TABLE `rfps` ADD `synopsis_status` varchar(16) NULL' },
      { col: 'deal_size', ddl: 'ALTER TABLE `rfps` ADD `deal_size` decimal(18,2) NULL' },
      { col: 'context', ddl: 'ALTER TABLE `rfps` ADD `context` text NULL' },
      { col: 'risks', ddl: 'ALTER TABLE `rfps` ADD `risks` text NULL' },
      { col: 'return_note', ddl: 'ALTER TABLE `rfps` ADD `return_note` text NULL' },
      { col: 'presales_owner_id', ddl: 'ALTER TABLE `rfps` ADD `presales_owner_id` varchar(100) NULL' },
    ];
    for (const { col, ddl } of adds) {
      if (!(await this.columnExists(queryRunner, 'rfps', col))) {
        await this.addColumn(queryRunner, ddl);
      }
    }
  }

  public async down(): Promise<void> {
    /* repair migration — no down */
  }
}