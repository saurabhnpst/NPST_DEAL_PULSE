import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { ProductTechLead } from '../entities';
import { SUBJECT } from '../common/statuses';
import { LookupService } from '../common/lookup.service';
import { HistoryService } from '../history/history.service';
import { CatalogueAccessService } from './catalogue-access.service';
import { CreateProductTechLeadDto, UpdateProductTechLeadDto } from './product-verticals.dto';

/** Trimmed text; '' / whitespace / null clear the value, undefined means "not given". */
export function cleanText(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  const trimmed = value?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
}

/** Catalogue product: name, description, P&L owner, vertical, default Tech Lead, active flag. */
@Injectable()
export class ProductVerticalsService {
  constructor(
    @InjectRepository(ProductTechLead)
    private readonly repo: Repository<ProductTechLead>,
    private readonly dataSource: DataSource,
    private readonly lookup: LookupService,
    private readonly history: HistoryService,
    private readonly access: CatalogueAccessService,
  ) {}

  list(activeOnly: boolean): Promise<ProductTechLead[]> {
    return this.repo.find({
      where: activeOnly ? { active: true } : {},
      order: { productTsp: 'ASC' },
    });
  }

  async get(id: string): Promise<ProductTechLead> {
    const row = await this.repo.findOneBy({ id });
    if (!row) throw new NotFoundException(`Product ${id} not found`);
    return row;
  }

  /** Looks up a product by name (used by the assignment flow). */
  findByProduct(productTsp: string): Promise<ProductTechLead | null> {
    return this.repo.findOneBy({ productTsp });
  }

  async create(dto: CreateProductTechLeadDto, actorUserId?: number): Promise<ProductTechLead> {
    await this.access.requireAdmin(actorUserId);
    const productTsp = dto.productTsp.trim();
    if (await this.findByProduct(productTsp)) {
      throw new ConflictException(`${productTsp} is already in the catalogue; use PATCH to change it`);
    }
    const lead = dto.techLeadUserId != null
      ? await this.lookup.activeUser(dto.techLeadUserId, 'Tech Lead')
      : null;
    const row = this.repo.create({
      productTsp,
      description: cleanText(dto.description) ?? null,
      pnlOwner: cleanText(dto.pnlOwner) ?? null,
      vertical: dto.vertical ?? 'TSP',
      techLeadUserId: lead?.id ?? null,
      techLeadName: lead?.name ?? null,
      active: dto.active ?? true,
      updatedByUserId: actorUserId != null ? String(actorUserId) : null,
    });
    return this.saveWithHistory(row, 'CREATED', actorUserId);
  }

  async update(id: string, dto: UpdateProductTechLeadDto, actorUserId?: number): Promise<ProductTechLead> {
    await this.access.requireAdmin(actorUserId);
    const row = await this.get(id);
    const before = row.active;
    if (dto.techLeadUserId !== undefined) {
      const lead = dto.techLeadUserId != null
        ? await this.lookup.activeUser(dto.techLeadUserId, 'Tech Lead')
        : null;
      row.techLeadUserId = lead?.id ?? null;
      row.techLeadName = lead?.name ?? null;
    }
    this.applyFields(row, dto);
    if (actorUserId != null) row.updatedByUserId = String(actorUserId);
    const action = before === row.active ? 'UPDATED' : row.active ? 'ACTIVATED' : 'DEACTIVATED';
    return this.saveWithHistory(row, action, actorUserId);
  }

  private applyFields(row: ProductTechLead, dto: UpdateProductTechLeadDto): void {
    const description = cleanText(dto.description);
    const pnlOwner = cleanText(dto.pnlOwner);
    if (description !== undefined) row.description = description;
    if (pnlOwner !== undefined) row.pnlOwner = pnlOwner;
    if (dto.vertical !== undefined) row.vertical = dto.vertical;
    if (dto.active !== undefined) row.active = dto.active;
  }

  private saveWithHistory(row: ProductTechLead, action: string, actorUserId?: number): Promise<ProductTechLead> {
    return this.dataSource.transaction(async (manager) => {
      const saved = await manager.save(row);
      const { modules: _modules, ...snapshot } = saved;
      await this.history.record(manager, {
        subjectType: SUBJECT.PRODUCT_TECH_LEAD,
        subjectId: saved.id,
        action,
        actorUserId,
        snapshot,
      });
      return saved;
    });
  }
}
