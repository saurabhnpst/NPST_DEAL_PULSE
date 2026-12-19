import { MigrationInterface, QueryRunner } from 'typeorm';

const TABLES = ['rfp_requirement_mapping_jobs', 'rfp_requirements', 'rfp_requirement_suggestions', 'rfp_requirement_decisions'];

/**
 * Aligns the requirement-mapping tables with the rfp_db default collation used by every
 * other RFP table (they were first created with utf8mb4_unicode_ci). No-op when they
 * already match, e.g. on a fresh database.
 */
export class RfpRequirementCollation1796500000200 implements MigrationInterface {
  name = 'RfpRequirementCollation1796500000200';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const [db]: Array<{ c: string }> = await queryRunner.query('SELECT @@collation_database AS c');
    const rows: Array<{ t: string; c: string }> = await queryRunner.query(
      'SELECT table_name AS t, table_collation AS c FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name IN (?, ?, ?, ?)',
      TABLES,
    );
    const pending = TABLES.filter((t) => rows.some((r) => r.t === t && r.c !== db.c));
    if (pending.length === 0) return;
    await queryRunner.query('SET FOREIGN_KEY_CHECKS = 0');
    try {
      for (const table of pending) {
        await queryRunner.query(`ALTER TABLE \`${table}\` CONVERT TO CHARACTER SET utf8mb4 COLLATE ${db.c}`);
      }
    } finally {
      await queryRunner.query('SET FOREIGN_KEY_CHECKS = 1');
    }
  }

  /** Collation alignment is not reverted. */
  public async down(): Promise<void> {
    return undefined;
  }
}
