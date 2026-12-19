import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Stores RFP Service provenance and Sales Manager decision snapshots on assignment
 * intake. Nullable columns: legacy API/manual rows are unchanged.
 *
 * DO NOT run against production without backup. This file is prepared only.
 */
export class RfpRequirementTraceability1796500000100 implements MigrationInterface {
  name = 'RfpRequirementTraceability1796500000100';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE rfp_requirements
        ADD COLUMN rfp_requirement_id CHAR(36) NULL COMMENT 'Stable id from rfp-service rfp_requirements.id' AFTER opportunity_id,
        ADD COLUMN rfp_id CHAR(36) NULL COMMENT 'Parent RFP uuid' AFTER rfp_requirement_id,
        ADD COLUMN clause_ref VARCHAR(64) NULL COMMENT 'Clause ref as extracted' AFTER requirement_ref,
        ADD COLUMN page_number INT NULL AFTER details,
        ADD COLUMN evidence TEXT NULL AFTER page_number,
        ADD COLUMN extraction_method VARCHAR(16) NULL AFTER evidence,
        ADD COLUMN text_status VARCHAR(16) NULL AFTER extraction_method,
        ADD COLUMN decision_action VARCHAR(16) NULL COMMENT 'Sales Manager decision, never AI suggestion' AFTER text_status,
        ADD COLUMN decision_at DATETIME(6) NULL AFTER decision_action,
        ADD COLUMN catalogue_product_id VARCHAR(32) NULL COMMENT 'Validated catalogue product id at intake' AFTER decision_at,
        ADD COLUMN catalogue_module_id VARCHAR(32) NULL AFTER catalogue_product_id,
        ADD COLUMN catalogue_module_name VARCHAR(128) NULL AFTER catalogue_module_id,
        ADD UNIQUE KEY uq_rfp_requirements_opp_rfp_req (opportunity_id, rfp_requirement_id),
        ADD KEY ix_rfp_requirements_rfp_req (rfp_requirement_id)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE rfp_requirements
        DROP INDEX uq_rfp_requirements_opp_rfp_req,
        DROP INDEX ix_rfp_requirements_rfp_req,
        DROP COLUMN catalogue_module_name,
        DROP COLUMN catalogue_module_id,
        DROP COLUMN catalogue_product_id,
        DROP COLUMN decision_at,
        DROP COLUMN decision_action,
        DROP COLUMN text_status,
        DROP COLUMN extraction_method,
        DROP COLUMN evidence,
        DROP COLUMN page_number,
        DROP COLUMN clause_ref,
        DROP COLUMN rfp_id,
        DROP COLUMN rfp_requirement_id
    `);
  }
}