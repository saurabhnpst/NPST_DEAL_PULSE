import { istDay } from './ist-date';

describe('istDay', () => {
  it('a date picked in the portal (midnight IST) keeps its day', () => {
    expect(istDay(new Date('2027-03-31T00:00:00.000+05:30'))).toBe('2027-03-31');
  });

  it('follows the Indian calendar around midnight', () => {
    expect(istDay(new Date('2026-12-31T18:29:59.000Z'))).toBe('2026-12-31');
    expect(istDay(new Date('2026-12-31T18:30:00.000Z'))).toBe('2027-01-01');
    expect(istDay(new Date('2027-03-31T00:00:00.000Z'))).toBe('2027-03-31');
  });
});
