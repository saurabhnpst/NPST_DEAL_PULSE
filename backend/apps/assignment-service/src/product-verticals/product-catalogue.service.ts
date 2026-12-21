import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AssignmentHistory, ProductModule, ProductTechLead } from '../entities';
import { SUBJECT } from '../common/statuses';
import { HistoryService } from '../history/history.service';
import { CatalogueAccessService } from './catalogue-access.service';
import {
  CatalogueQueryDto,
  CatalogueStatus,
  CreateProductModuleDto,
  UpdateProductModuleDto,
} from './product-verticals.dto';
import { cleanText } from './product-verticals.service';

export interface CatalogueModuleView {
  id: string;
  name: string;
  description: string | null;
  active: boolean;
}

export interface CatalogueProductView {
  id: string;
  name: string;
  description: string | null;
  pnlOwner: string | null;
  vertical: string;
  active: boolean;
  updatedAt: Date;
  modules: CatalogueModuleView[];
}

const toModuleView = (m: ProductModule): CatalogueModuleView => ({
  id: m.id,
  name: m.name,
  description: m.description,
  active: m.active,
});

/** Products with their modules (search / filter), and module maintenance. */
@Injectable()
export class ProductCatalogueService {
  constructor(
    @InjectRepository(ProductTechLead) private readonly products: Repository<ProductTechLead>,
    @InjectRepository(ProductModule) private readonly modules: Repository<ProductModule>,
    private readonly dataSource: DataSource,
    private readonly history: HistoryService,
    private readonly access: CatalogueAccessService,
  ) {}

  /** Read live on every call, so catalogue edits reach AI mapping without a redeploy. */
  async catalogue(query: CatalogueQueryDto): Promise<CatalogueProductView[]> {
    const status: CatalogueStatus = query.status ?? 'all';
    const rows = await this.products.find({
      where: status === 'all' ? {} : { active: status === 'active' },
      relations: { modules: true },
      order: { productTsp: 'ASC', modules: { name: 'ASC' } },
    });
    const views = rows.map((p) => this.toProductView(p, status === 'active'));
    const term = query.q?.trim().toLowerCase();
    return term ? views.filter((v) => this.matches(v, term)) : views;
  }

  private toProductView(p: ProductTechLead, activeModulesOnly: boolean): CatalogueProductView {
    const modules = (p.modules ?? []).filter((m) => !activeModulesOnly || m.active);
    return {
      id: p.id,
      name: p.productTsp,
      description: p.description,
      pnlOwner: p.pnlOwner,
      vertical: p.vertical,
      active: p.active,
      updatedAt: p.updatedAt,
      modules: modules.map(toModuleView),
    };
  }

  private matches(v: CatalogueProductView, term: string): boolean {
    const texts = [v.name, v.description, v.pnlOwner, ...v.modules.flatMap((m) => [m.name, m.description])];
    return texts.some((t) => t?.toLowerCase().includes(term));
  }

  async listModules(productId: string): Promise<ProductModule[]> {
    await this.product(productId);
    return this.modules.find({ where: { productId }, order: { name: 'ASC' } });
  }

  async createModule(productId: string, dto: CreateProductModuleDto, actorUserId?: number): Promise<ProductModule> {
    await this.access.requireAdmin(actorUserId);
    await this.product(productId);
    const name = dto.name.trim();
    await this.assertNameFree(productId, name);
    const row = this.modules.create({
      productId,
      name,
      description: cleanText(dto.description) ?? null,
      active: dto.active ?? true,
      updatedByUserId: actorUserId != null ? String(actorUserId) : null,
    });
    return this.saveWithHistory(row, 'CREATED', actorUserId);
  }

  async updateModule(
    productId: string,
    moduleId: string,
    dto: UpdateProductModuleDto,
    actorUserId?: number,
  ): Promise<ProductModule> {
    await this.access.requireAdmin(actorUserId);
    const row = await this.module(productId, moduleId);
    const before = row.active;
    const name = dto.name?.trim();
    if (name && name.toLowerCase() !== row.name.toLowerCase()) await this.assertNameFree(productId, name);
    if (name) row.name = name;
    const description = cleanText(dto.description);
    if (description !== undefined) row.description = description;
    if (dto.active !== undefined) row.active = dto.active;
    if (actorUserId != null) row.updatedByUserId = String(actorUserId);
    const action = before === row.active ? 'UPDATED' : row.active ? 'ACTIVATED' : 'DEACTIVATED';
    return this.saveWithHistory(row, action, actorUserId);
  }

  /** Product and module changes for one product, newest first. */
  async productHistory(productId: string): Promise<AssignmentHistory[]> {
    await this.product(productId);
    const moduleIds = (await this.modules.find({ where: { productId }, select: { id: true } })).map((m) => m.id);
    const lists = await Promise.all([
      this.history.list(SUBJECT.PRODUCT_TECH_LEAD, productId),
      ...moduleIds.map((id) => this.history.list(SUBJECT.PRODUCT_MODULE, id)),
    ]);
    return lists.flat().sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || Number(b.id) - Number(a.id));
  }

  private async product(productId: string): Promise<ProductTechLead> {
    const row = await this.products.findOneBy({ id: productId });
    if (!row) throw new NotFoundException(`Product ${productId} not found`);
    return row;
  }

  private async module(productId: string, moduleId: string): Promise<ProductModule> {
    const row = await this.modules.findOneBy({ id: moduleId, productId });
    if (!row) throw new NotFoundException(`Module ${moduleId} not found for product ${productId}`);
    return row;
  }

  /** Names compare case-insensitively (database collation), so "Switch" and "switch" clash. */
  private async assertNameFree(productId: string, name: string): Promise<void> {
    if (await this.modules.findOneBy({ productId, name })) {
      throw new ConflictException(`Module "${name}" already exists for this product`);
    }
  }

  private saveWithHistory(row: ProductModule, action: string, actorUserId?: number): Promise<ProductModule> {
    return this.dataSource.transaction(async (manager) => {
      const saved = await manager.save(row);
      const { product: _product, ...snapshot } = saved;
      await this.history.record(manager, {
        subjectType: SUBJECT.PRODUCT_MODULE,
        subjectId: saved.id,
        action,
        actorUserId,
        comment: `Module of product ${saved.productId}`,
        snapshot,
      });
      return saved;
    });
  }
}
