import { datesIn, findOnPage } from './value-evidence';

const stored = (type: string, value: string, page: string) => findOnPage(type, value, page)?.value ?? null;

describe('findOnPage', () => {
  it.each([
    'Last date: 15 January 2027', 'on 15th Jan, 2027 at 3 PM', 'January 15, 2027', 'by 15/01/2027', '15-01-27', 'due 2027-01-15', '15-Jan-2027', '15.01.2027',
  ])('finds the same day in "%s"', (page) => {
    expect(stored('date', '2027-01-15', page)).toBe('2027-01-15');
  });

  it('refuses a different day, a partial date and swapped day and month', () => {
    expect(stored('date', '2027-01-16', 'Last date: 15 January 2027')).toBeNull();
    expect(stored('date', '2027-01-15', 'in January 2027')).toBeNull();
    expect(stored('date', '2027-03-04', 'by 03/04/2027')).toBeNull();
    expect(stored('date', 'soon', 'by 03/04/2027')).toBeNull();
  });

  it('keeps only the day of a date with a time, and reads a date given as written', () => {
    expect(stored('date', '2027-01-15T15:00', '15 January 2027, 3 PM')).toBe('2027-01-15');
    expect(stored('date', '15 January 2027, 15:00 hrs', 'by 15 January 2027')).toBe('2027-01-15');
    expect([...datesIn('no dates, only 24x7 support')]).toEqual([]);
  });

  it('text must be there word for word and as whole words', () => {
    expect(stored('string', 'Example  bank', 'Issued by\nExample Bank')).toBe('Example  bank');
    expect(stored('string', 'Other Bank', 'Issued by Example Bank')).toBeNull();
    expect(stored('text', 'a summary in other words', 'Scope: UPI switch')).toBeNull();
    expect(stored('string', 'ERP', 'an enterprise interpretation')).toBeNull();
    expect(stored('string', 'IT', 'with the IT team')).toBe('IT');
  });

  it('numbers must be there; yes/no values cannot be checked', () => {
    expect(stored('number', '500000', 'EMD Rs. 5,00,000')).toBe('500000');
    expect(stored('number', '600000', 'EMD Rs. 5,00,000')).toBeNull();
    expect(stored('boolean', 'yes', 'EMD required: yes')).toBeNull();
  });

  it('quotes the page around the value, in whole words', () => {
    const page = `${'Earlier words. '.repeat(20)}Write to cio@bank.example.com before noon. ${'Later words. '.repeat(20)}`;
    const excerpt = findOnPage('string', 'cio@bank.example.com', page)?.excerpt ?? '';
    expect(page).toContain(excerpt);
    expect(excerpt).toContain('Write to cio@bank.example.com before noon.');
    expect(excerpt.length).toBeLessThan(170);
    expect(excerpt).toMatch(/^(Earlier|words)/);
  });
});
