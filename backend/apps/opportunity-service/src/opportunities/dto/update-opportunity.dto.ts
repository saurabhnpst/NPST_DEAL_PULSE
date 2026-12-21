import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsObject,
  IsOptional,
  ValidateNested,
} from 'class-validator';
import { AmountField, ChoiceField, DateField, LockedField, TextField } from '../../common/validation';
import { CURRENCIES } from './create-opportunity.dto';
import { OpportunityFieldsDto } from './opportunity-fields.dto';
import { OpportunityProductDto } from './opportunity-product.dto';
import { ExpectedListsDto } from './expected-lists.dto';

const PO_LOCKED = 'PO receipt cannot be edited directly; it is recorded when the deal is closed as Won';

/**
 * PATCH /opportunities/:id: send only what changed.
 * Missing field = unchanged, `null` = cleared (core fields below cannot be cleared).
 * Stage and PO receipt are not editable here: sending them is refused (400), not ignored.
 */
export class UpdateOpportunityDto extends OpportunityFieldsDto {
  @TextField(120, false) name?: string;
  @TextField(255, false) accountName?: string;
  @DateField(false) closeDate?: string;
  @ChoiceField(CURRENCIES, false) currency?: string;
  @AmountField(false) arr?: number;
  @AmountField(false) oneTime?: number;

  @LockedField('The stage cannot be edited directly; use Proceed, Put on hold, Close deal or Reopen') stage?: never;
  @LockedField(PO_LOCKED) poReceived?: never;
  @LockedField(PO_LOCKED) poDate?: never;
  @LockedField(PO_LOCKED) poValue?: never;
  @LockedField(PO_LOCKED) closedValue?: never;

  /** Replaces all product slots when present. */
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(4)
  @ValidateNested({ each: true })
  @Type(() => OpportunityProductDto)
  products?: OpportunityProductDto[];

  /** Optimistic concurrency for whole-list fields (tasks, deal team, reviews): 409 when they changed since loaded. */
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ExpectedListsDto)
  expected?: ExpectedListsDto;
}
