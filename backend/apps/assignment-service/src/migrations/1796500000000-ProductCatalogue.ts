import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Initial NPST products and their P&L owners, as supplied by the business.
 * No modules are seeded: real module names are added by authorized users in the
 * catalogue UI once verified (never inferred from product names).
 */
export const INITIAL_CATALOGUE_PRODUCTS: ReadonlyArray<{ product: string; pnlOwner: string }> = [
  { product: 'MMS', pnlOwner: 'Prashant' },
  { product: 'TMS', pnlOwner: 'Prashant' },
  { product: 'UPI', pnlOwner: 'Rajiv' },
  { product: 'IMPS', pnlOwner: 'Rajiv' },
  { product: 'Superapp', pnlOwner: 'Rajiv' },
  { product: 'BBPS', pnlOwner: 'Ben & Pavan' },
  { product: 'RIDP', pnlOwner: 'Prashant' },
  { product: 'Qynx', pnlOwner: 'Prashant' },
  { product: 'Evok', pnlOwner: 'Prashant' },
  { product: 'ONDC', pnlOwner: 'Pavan' },
];

/**
 * Configurable Product Catalogue on top of the existing product master
 * (product_tech_leads): product description + P&L owner label, a modules table,
 * and the 10 initial products. Changes are audited in assignment_history.
 */
export class ProductCatalogue1796500000000 implements MigrationInterface {
  name = 'ProductCatalogue1796500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE product_tech_leads
        ADD COLUMN description TEXT NULL AFTER product_tsp,
        ADD COLUMN pnl_owner VARCHAR(255) NULL
          COMMENT 'P&L owner label: catalogue metadata only, grants no approval rights' AFTER description
    `);
    await queryRunner.query(`
      CREATE TABLE product_modules (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        product_id BIGINT UNSIGNED NOT NULL,
        name VARCHAR(128) NOT NULL,
        description TEXT NULL,
        active TINYINT(1) NOT NULL DEFAULT 1,
        updated_by_user_id BIGINT UNSIGNED NULL,
        created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (id),
        UNIQUE KEY uq_product_modules_name (product_id, name),
        KEY idx_product_modules_active (active),
        CONSTRAINT fk_product_modules_product FOREIGN KEY (product_id)
          REFERENCES product_tech_leads (id) ON DELETE RESTRICT ON UPDATE NO ACTION
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    await this.seedProducts(queryRunner);
  }

  /** Inserts missing products; an existing product only gets a P&L owner if it has none. */
  private async seedProducts(queryRunner: QueryRunner): Promise<void> {
    for (const { product, pnlOwner } of INITIAL_CATALOGUE_PRODUCTS) {
      await queryRunner.query(
        `INSERT INTO product_tech_leads (product_tsp, pnl_owner, vertical, active)
         VALUES (?, ?, 'TSP', 1)
         ON DUPLICATE KEY UPDATE pnl_owner = COALESCE(pnl_owner, VALUES(pnl_owner))`,
        [product, pnlOwner],
      );
      await queryRunner.query(
        `INSERT INTO assignment_history (subject_type, subject_id, action, comment, snapshot)
         SELECT 'PRODUCT_TECH_LEAD', id, 'SEEDED', 'Initial product catalogue seed',
                JSON_OBJECT('productTsp', product_tsp, 'pnlOwner', pnl_owner, 'vertical', vertical, 'active', active = 1)
         FROM product_tech_leads WHERE product_tsp = ?`,
        [product],
      );
    }
  }

  /** Keeps product rows (they may be referenced); refuses while modules exist. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    const rows: Array<{ n: string | number }> = await queryRunner.query(
      'SELECT COUNT(*) AS n FROM product_modules',
    );
    if (Number(rows[0]?.n ?? 0) > 0) {
      throw new Error('product_modules has data; export it before reverting this migration');
    }
    await queryRunner.query('DROP TABLE product_modules');
    await queryRunner.query('ALTER TABLE product_tech_leads DROP COLUMN pnl_owner, DROP COLUMN description');
  }
}
