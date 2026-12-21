import { FieldMappingService } from './field-mapping.service';
import { LEAD_FIELDS } from './lead-fields';
import { RuleBasedExtractorService } from './rule-based-extractor.service';

const byRules = (text: string) =>
  Object.fromEntries(
    new RuleBasedExtractorService()
      .extract([{ pageNumber: 1, text }], LEAD_FIELDS.map((f) => ({ fieldKey: f.fieldKey, patterns: f.patterns })))
      .map((c) => [c.fieldKey, c.value]),
  );

describe('lead fields', () => {
  it('are found by the rules when the RFP labels them', () => {
    expect(byRules(
      'Contact person: Ms. Asha Verma Designation: General Manager (IT) E-mail: it@bank.example.com Phone: +91 20 5550 0142 '
      + 'Mobile: 9100000001 Website: www.bank.example.com City: Pune State: Maharashtra 411001 PIN: 411001',
    )).toEqual({
      contact_name: 'Ms. Asha Verma',
      contact_designation: 'General Manager (IT)',
      contact_email: 'it@bank.example.com',
      contact_phone: '+91 20 5550 0142',
      contact_mobile: '9100000001',
      issuer_website: 'www.bank.example.com',
      issuer_city: 'Pune',
      issuer_state: 'Maharashtra',
      issuer_pin_code: '411001',
    });
  });

  it('do not read an address into other text', () => {
    expect(byRules('UPI, BBPS and IMPS are only possible matches. Courts of Delhi have jurisdiction.')).toEqual({});
  });

  it('join the tender fields of the database; a database row with the same key wins, also when switched off', async () => {
    const row = (fieldKey: string, active: boolean) => ({ fieldKey, active, displayName: 'From the database' });
    const repo = { find: jest.fn().mockResolvedValue([row('issuer_name', true), row('contact_email', false), row('contact_phone', true)]) };
    const keys = await new FieldMappingService(repo as never).listActiveMappings();
    expect(keys).toHaveLength(2 + LEAD_FIELDS.length - 2);
    expect(keys.filter((f) => f.fieldKey === 'contact_email')).toEqual([]);
    expect(keys.find((f) => f.fieldKey === 'contact_phone')?.displayName).toBe('From the database');
  });
});
