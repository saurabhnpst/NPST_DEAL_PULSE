import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { ok } from '../common/api-response';
import { ActorId, pickActor } from '../common/actor';
import { ProductVerticalsService } from './product-verticals.service';
import { ProductCatalogueService } from './product-catalogue.service';
import {
  CatalogueQueryDto,
  CreateProductModuleDto,
  CreateProductTechLeadDto,
  UpdateProductModuleDto,
  UpdateProductTechLeadDto,
} from './product-verticals.dto';

/**
 * Product catalogue: products (description, P&L owner, vertical, default Tech Lead)
 * and their modules. Reads are open to signed-in users; changes need the admin role.
 */
@ApiTags('Product catalogue')
@ApiSecurity('x-user-id')
@Controller('product-verticals')
export class ProductVerticalsController {
  constructor(
    private readonly service: ProductVerticalsService,
    private readonly catalogue: ProductCatalogueService,
  ) {}

  @Get()
  @ApiQuery({ name: 'activeOnly', required: false, type: Boolean })
  async list(@Query('activeOnly') activeOnly?: string) {
    return ok(await this.service.list(activeOnly === 'true'));
  }

  @Get('catalogue')
  @ApiOperation({ summary: 'Products with their modules; search with q, filter with status' })
  async getCatalogue(@Query() query: CatalogueQueryDto) {
    return ok(await this.catalogue.catalogue(query));
  }

  @Get(':id')
  async get(@Param('id') id: string) {
    return ok(await this.service.get(id));
  }

  @Get(':id/history')
  @ApiOperation({ summary: 'Product and module change history, newest first' })
  async getHistory(@Param('id') id: string) {
    return ok(await this.catalogue.productHistory(id));
  }

  @Post()
  async create(@Body() dto: CreateProductTechLeadDto, @ActorId() actor?: number) {
    return ok(await this.service.create(dto, pickActor(actor, dto.changedByUserId)));
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateProductTechLeadDto,
    @ActorId() actor?: number,
  ) {
    return ok(await this.service.update(id, dto, pickActor(actor, dto.changedByUserId)));
  }

  @Get(':id/modules')
  async listModules(@Param('id') id: string) {
    return ok(await this.catalogue.listModules(id));
  }

  @Post(':id/modules')
  async createModule(
    @Param('id') id: string,
    @Body() dto: CreateProductModuleDto,
    @ActorId() actor?: number,
  ) {
    return ok(await this.catalogue.createModule(id, dto, pickActor(actor, dto.changedByUserId)));
  }

  @Patch(':id/modules/:moduleId')
  async updateModule(
    @Param('id') id: string,
    @Param('moduleId') moduleId: string,
    @Body() dto: UpdateProductModuleDto,
    @ActorId() actor?: number,
  ) {
    return ok(await this.catalogue.updateModule(id, moduleId, dto, pickActor(actor, dto.changedByUserId)));
  }
}
