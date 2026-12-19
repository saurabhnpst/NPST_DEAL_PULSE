import { applyDecorators } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ValidateBy } from 'class-validator';

export const FIRST_NAME_REQUIRED_MESSAGE = 'First Name is required';
export const FIRST_NAME_MAX_LENGTH = 40;
export const FIRST_NAME_TOO_LONG_MESSAGE = `First Name must be at most ${FIRST_NAME_MAX_LENGTH} characters`;

/** Trims strings so "   " counts as empty; leaves other values for the validators to reject. */
const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

const isNonEmptyString = (value: unknown): boolean =>
  typeof value === 'string' && value.length > 0;

/** Only judges length of a real string, so a missing name reports just "required". */
const fitsMaxLength = (value: unknown): boolean =>
  !isNonEmptyString(value) || (value as string).length <= FIRST_NAME_MAX_LENGTH;

/**
 * First Name is the mandatory name field of a lead (Last Name is optional),
 * matching the Lead form. Server-side so no client can create or blank it.
 */
export function RequiredFirstName(): PropertyDecorator {
  return applyDecorators(
    ApiProperty({ maxLength: FIRST_NAME_MAX_LENGTH, example: 'Asha' }),
    Transform(trimString),
    ValidateBy({ name: 'firstNameRequired', validator: { validate: isNonEmptyString, defaultMessage: () => FIRST_NAME_REQUIRED_MESSAGE } }),
    ValidateBy({ name: 'firstNameMaxLength', validator: { validate: fitsMaxLength, defaultMessage: () => FIRST_NAME_TOO_LONG_MESSAGE } }),
  );
}
