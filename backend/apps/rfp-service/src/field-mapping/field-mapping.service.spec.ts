import { FieldMappingService } from './field-mapping.service';

describe('FieldMappingService.validateValueForType (dates)', () => {
  const day = (value: string) => new FieldMappingService({} as never).validateValueForType('date', value);

  it.each(['15 January 2027', '15-Jan-2027', '15/01/2027', '2027-01-15', '15th January 2027, 3 PM'])('keeps the written day of "%s"', (value) => {
    expect(day(value)).toEqual({ valid: true, normalized: '2027-01-15T00:00:00.000Z' });
  });

  it('reads 03/04/2027 day first', () => {
    expect(day('03/04/2027').normalized).toBe('2027-04-03T00:00:00.000Z');
  });

  it('refuses text without a date and impossible days', () => {
    expect(day('to be announced')).toMatchObject({ valid: false, reason: 'INVALID_DATE' });
    expect(day('45/01/2027').valid).toBe(false);
  });
});
