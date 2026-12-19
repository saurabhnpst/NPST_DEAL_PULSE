import { OmitType } from '@nestjs/swagger';

import { RequiredFirstName } from './first-name';
import { LeadFieldsDto } from './lead-fields.dto';

export class CreateLeadDto extends OmitType(LeadFieldsDto, ['firstName'] as const) {
  @RequiredFirstName()
  firstName!: string;
}
