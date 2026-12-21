import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class AttachLeadOpportunityDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  opportunityId!: string;
}