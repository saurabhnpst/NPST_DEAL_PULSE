import { IsArray, IsOptional } from 'class-validator';

/** Lists as the caller last loaded them (see `assertListsUnchanged`). Omit a list to skip its check. */
export class ExpectedListsDto {
  @IsOptional() @IsArray() stageTasks?: unknown[] | null;
  @IsOptional() @IsArray() dealTeam?: unknown[] | null;
  @IsOptional() @IsArray() reviews?: unknown[] | null;
}
