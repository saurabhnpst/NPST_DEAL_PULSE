import { Column, CreateDateColumn, Entity, OneToMany, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { ProductModule } from './product-module.entity';

/**
 * Product catalogue / master data: product, description, P&L owner label, vertical,
 * default Tech Lead and modules (maintained by catalogue admins). The product name is
 * fixed once created because other records reference it by name; deactivate instead.
 */
@Entity('product_tech_leads')
export class ProductTechLead {
  @PrimaryGeneratedColumn({ type: 'bigint', unsigned: true })
  id: string;

  @Column({ name: 'product_tsp', type: 'varchar', length: 128, unique: true })
  productTsp: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  /** P&L owner label (catalogue metadata only; grants no approval or mapping rights). */
  @Column({ name: 'pnl_owner', type: 'varchar', length: 255, nullable: true })
  pnlOwner: string | null;

  @Column({ type: 'varchar', length: 16, default: 'TSP' })
  vertical: string;

  @Column({ name: 'tech_lead_user_id', type: 'bigint', unsigned: true, nullable: true })
  techLeadUserId: string | null;

  @Column({ name: 'tech_lead_name', type: 'varchar', length: 255, nullable: true })
  techLeadName: string | null;

  @Column({ type: 'bool', default: true })
  active: boolean;

  @Column({ name: 'updated_by_user_id', type: 'bigint', unsigned: true, nullable: true })
  updatedByUserId: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 6 })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime', precision: 6 })
  updatedAt: Date;

  @OneToMany(() => ProductModule, (module) => module.product)
  modules?: ProductModule[];
}
