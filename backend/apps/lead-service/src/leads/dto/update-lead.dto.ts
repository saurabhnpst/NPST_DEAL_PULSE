import { ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { ValidateIf } from 'class-validator';

import { CreateLeadDto } from './create-lead.dto';
import { RequiredFirstName } from './first-name';

/**
 * Every field is optional on update, but First Name may only be omitted, never
 * blanked: null, "" or whitespace is rejected (ValidateIf runs the checks for
 * every value except undefined, unlike IsOptional which also skips null).
 */
export class UpdateLeadDto extends PartialType(OmitType(CreateLeadDto, ['firstName'] as const)) {
  @ApiPropertyOptional({ maxLength: 40 })
  @ValidateIf((_dto: object, value: unknown) => value !== undefined)
  @RequiredFirstName()
  firstName?: string;
}
