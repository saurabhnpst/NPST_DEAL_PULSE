import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { OVERRIDE_REASONS } from '../stage-definitions';
import { StageActorDto } from './stage-actor.dto';

export class CloseNoBidDto extends StageActorDto {
  /** Why NPST is not bidding (required by the PRD: No Bid captures reason, owner and date). */
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  noBidReason: string;

  @IsOptional()
  @IsIn(OVERRIDE_REASONS)
  overrideReason?: string;

  @IsOptional()
  @IsString()
  overrideJustification?: string;
}