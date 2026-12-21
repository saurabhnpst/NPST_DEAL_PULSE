import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Idempotent repair when `opportunity_migrations` includes a drop or drift left the
 * service without `opportunity_decisions` while the entity and API remain active.
 */
export class OpportunityDecisionsRepair1796200000012 implements MigrationInterface {
  name = 'OpportunityDecisionsRepair1796200000012';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const existing = (await queryRunner.query(
      `SELECT COUNT(*) AS c FROM INFORMATION_SCHEMA.TABLES
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'opportunity_decisions'`,
    )) as { c: number }[];
    if (Number(existing[0]?.c ?? 0) > 0) return;

    await queryRunner.query(`CREATE TABLE \`opportunity_decisions\` (
      \`id\` bigint unsigned NOT NULL AUTO_INCREMENT,
      \`opportunity_id\` bigint unsigned NOT NULL,
      \`recommendation\` varchar(8) NOT NULL,
      \`synopsis\` text NOT NULL,
      \`concern\` text NULL,
      \`proposal_ref\` varchar(255) NULL,
      \`deal_value\` decimal(18,2) NOT NULL DEFAULT 0,
      \`initial_value\` decimal(18,2) NOT NULL DEFAULT 0,
      \`recommended_by_user_id\` bigint unsigned NULL,
      \`recommended_at\` datetime(6) NOT NULL,
      \`decision\` varchar(16) NULL,
      \`decision_note\` text NULL,
      \`decided_by_user_id\` bigint unsigned NULL,
      \`decided_at\` datetime(6) NULL,
      \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
      INDEX \`idx_decision_opportunity\` (\`opportunity_id\`),
      PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
  }

  public async down(): Promise<void> {
    /* repair migration — no down */
  }
}