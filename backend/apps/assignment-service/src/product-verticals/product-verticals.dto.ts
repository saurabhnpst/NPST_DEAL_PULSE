import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import {
  ActorDto,
  ChoiceField,
  FlagField,
  LongTextField,
  RefIdField,
  RequiredText,
  TextField,
} from '../common/validation';
import { VERTICALS } from '../common/statuses';

/** POST /product-verticals: add a product to the catalogue / master. */
export class CreateProductTechLeadDto extends ActorDto {
  /** Product name, e.g. "UPI". Fixed once created (other records reference it by name). */
  @RequiredText(128) productTsp: string;

  @LongTextField() description?: string | null;

  /** P&L owner label, e.g. "Rajiv". Catalogue metadata only, grants no approval rights. */
  @TextField(255) pnlOwner?: string | null;

  /** Default TSP. */
  @ChoiceField(VERTICALS, false) vertical?: string;

  @RefIdField('Default Tech Lead (Auth user id)') techLeadUserId?: number | null;

  /** Default true. */
  @FlagField() active?: boolean;
}

/** PATCH /product-verticals/:id: change description, P&L owner, vertical, Tech Lead or active flag. */
export class UpdateProductTechLeadDto extends ActorDto {
  @LongTextField() description?: string | null;

  @TextField(255) pnlOwner?: string | null;

  @ChoiceField(VERTICALS, false) vertical?: string;

  /** null = no default Tech Lead (new requirements for this product then go to review). */
  @RefIdField('Default Tech Lead (Auth user id)') techLeadUserId?: number | null;

  @FlagField() active?: boolean;
}

/** POST /product-verticals/:id/modules */
export class CreateProductModuleDto extends ActorDto {
  /** Unique within the product. */
  @RequiredText(128) name: string;

  @LongTextField() description?: string | null;

  /** Default true. */
  @FlagField() active?: boolean;
}

/** PATCH /product-verticals/:id/modules/:moduleId */
export class UpdateProductModuleDto extends ActorDto {
  @TextField(128, false) name?: string;

  @LongTextField() description?: string | null;

  @FlagField() active?: boolean;
}

export const CATALOGUE_STATUS = ['active', 'inactive', 'all'] as const;
export type CatalogueStatus = (typeof CATALOGUE_STATUS)[number];

/** GET /product-verticals/catalogue */
export class CatalogueQueryDto {
  /** Matches product name, description, P&L owner and module name / description. */
  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  /** Product status filter; `active` also hides inactive modules. Default `all`. */
  @ApiPropertyOptional({ enum: CATALOGUE_STATUS })
  @IsOptional()
  @IsIn(CATALOGUE_STATUS as unknown as string[])
  status?: CatalogueStatus;
}
