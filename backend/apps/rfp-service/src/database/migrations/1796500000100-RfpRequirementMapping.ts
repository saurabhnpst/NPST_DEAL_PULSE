import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Requirement-level extraction and AI-assisted product/module mapping:
 * runs (jobs), extracted requirements, AI suggestions (never edited) and Sales
 * Manager decisions (append-only; one current decision per requirement).
 */
export class RfpRequirementMapping1796500000100 implements MigrationInterface {
  name = 'RfpRequirementMapping1796500000100';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE \`rfp_requirement_mapping_jobs\` (
        \`id\` char(36) NOT NULL,
        \`rfp_id\` char(36) NOT NULL,
        \`version_id\` char(36) NOT NULL,
        \`document_id\` char(36) NOT NULL,
        \`status\` varchar(24) NOT NULL,
        \`suggestion_status\` varchar(32) NULL,
        \`model\` varchar(128) NULL,
        \`catalogue_snapshot\` json NULL,
        \`requirement_count\` int NOT NULL DEFAULT 0,
        \`error_code\` varchar(64) NULL,
        \`error_message\` varchar(500) NULL,
        \`requested_by\` varchar(100) NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`started_at\` datetime(6) NULL,
        \`completed_at\` datetime(6) NULL,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_rfp_req_job_version\` (\`rfp_id\`, \`version_id\`)
      ) ENGINE=InnoDB
    `);
    await queryRunner.query(`
      CREATE TABLE \`rfp_requirements\` (
        \`id\` char(36) NOT NULL,
        \`job_id\` char(36) NOT NULL,
        \`rfp_id\` char(36) NOT NULL,
        \`version_id\` char(36) NOT NULL,
        \`document_id\` char(36) NOT NULL,
        \`seq\` int NOT NULL,
        \`requirement_text\` text NOT NULL,
        \`category\` varchar(32) NULL,
        \`page_number\` int NULL,
        \`clause_ref\` varchar(64) NULL,
        \`evidence\` text NULL,
        \`extraction_method\` varchar(16) NOT NULL,
        \`text_status\` varchar(16) NOT NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`UQ_rfp_req_job_seq\` (\`job_id\`, \`seq\`),
        INDEX \`IDX_rfp_req_rfp\` (\`rfp_id\`),
        CONSTRAINT \`FK_rfp_req_job\` FOREIGN KEY (\`job_id\`)
          REFERENCES \`rfp_requirement_mapping_jobs\` (\`id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB
    `);
    await queryRunner.query(`
      CREATE TABLE \`rfp_requirement_suggestions\` (
        \`id\` char(36) NOT NULL,
        \`requirement_id\` char(36) NOT NULL,
        \`status\` varchar(24) NOT NULL,
        \`product_id\` varchar(32) NULL,
        \`product_name\` varchar(128) NULL,
        \`module_id\` varchar(32) NULL,
        \`module_name\` varchar(128) NULL,
        \`confidence\` decimal(5,4) NULL,
        \`rationale\` text NULL,
        \`evidence\` text NULL,
        \`ambiguous\` tinyint(1) NOT NULL DEFAULT 0,
        \`invalid_reference\` varchar(255) NULL,
        \`model\` varchar(128) NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`UQ_rfp_req_suggestion\` (\`requirement_id\`),
        CONSTRAINT \`FK_rfp_req_suggestion_req\` FOREIGN KEY (\`requirement_id\`)
          REFERENCES \`rfp_requirements\` (\`id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB
    `);
    await queryRunner.query(`
      CREATE TABLE \`rfp_requirement_decisions\` (
        \`id\` char(36) NOT NULL,
        \`requirement_id\` char(36) NOT NULL,
        \`rfp_id\` char(36) NOT NULL,
        \`action\` varchar(16) NOT NULL,
        \`product_id\` varchar(32) NULL,
        \`product_name\` varchar(128) NULL,
        \`module_id\` varchar(32) NULL,
        \`module_name\` varchar(128) NULL,
        \`suggestion_id\` char(36) NULL,
        \`note\` text NULL,
        \`decided_by\` varchar(100) NOT NULL,
        \`decided_at\` datetime(6) NOT NULL,
        \`superseded_at\` datetime(6) NULL,
        \`current_key\` tinyint GENERATED ALWAYS AS (IF(\`superseded_at\` IS NULL, 1, NULL)) STORED,
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`UQ_rfp_req_decision_current\` (\`requirement_id\`, \`current_key\`),
        INDEX \`IDX_rfp_req_decision_req\` (\`requirement_id\`),
        INDEX \`IDX_rfp_req_decision_rfp\` (\`rfp_id\`),
        CONSTRAINT \`FK_rfp_req_decision_req\` FOREIGN KEY (\`requirement_id\`)
          REFERENCES \`rfp_requirements\` (\`id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB
    `);
  }

  /** Refuses when any review data exists, so decisions are never dropped silently. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    const rows: Array<{ n: string | number }> = await queryRunner.query(
      'SELECT COUNT(*) AS n FROM `rfp_requirement_mapping_jobs`',
    );
    if (Number(rows[0]?.n ?? 0) > 0) {
      throw new Error('Requirement mapping data exists; export it before reverting this migration');
    }
    await queryRunner.query('DROP TABLE `rfp_requirement_decisions`');
    await queryRunner.query('DROP TABLE `rfp_requirement_suggestions`');
    await queryRunner.query('DROP TABLE `rfp_requirements`');
    await queryRunner.query('DROP TABLE `rfp_requirement_mapping_jobs`');
  }
}
