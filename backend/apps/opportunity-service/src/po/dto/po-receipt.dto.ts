import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { RefIdField } from '../../common/validation';

/**
 * POST /opportunities/:id/po-receipt — PO number and PO file only.
 * PO date / value and "PO received" are recorded by close-won (Closed Won is coupled with PO receipt).
 */
export class PoReceiptDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  poNumber: string;

  /** Document Service id of the uploaded PO file. */
  @RefIdField() poFileDocumentId?: number | null;

  /** Fallback when the `x-user-id` header is missing. */
  @RefIdField() changedByUserId?: number | null;
}
