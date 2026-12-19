import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

/** POST /opportunities/:id/reevaluation/request: the owning Sales user asks for the deal to be reopened. */
export class RequestReevaluationDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  reason: string;
}

/** POST /opportunities/:id/reevaluation/decline: the P&L Head keeps the deal On Hold. */
export class DeclineReevaluationDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  comment: string;
}
