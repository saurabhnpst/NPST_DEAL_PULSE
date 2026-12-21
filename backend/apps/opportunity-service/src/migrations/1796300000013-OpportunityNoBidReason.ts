import { MigrationInterface, QueryRunner } from 'typeorm';

/** No Bid reason on the opportunity and on its stage history row. Additive only. */
export class OpportunityNoBidReason1796300000013 implements MigrationInterface {
  name = 'OpportunityNoBidReason1796300000013';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE `opportunities` ADD `no_bid_reason` varchar(255) NULL');
    await queryRunner.query('ALTER TABLE `opportunity_stage_history` ADD `no_bid_reason` varchar(255) NULL');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE `opportunity_stage_history` DROP COLUMN `no_bid_reason`');
    await queryRunner.query('ALTER TABLE `opportunities` DROP COLUMN `no_bid_reason`');
  }
}
