import {
  extractRecognizedPortal,
  isPortalPatternFalsePositive,
  isValidPortalCandidate,
  normalizePortalToken,
} from './rule-field-guards';

describe('portal guards', () => {
  it('rejects GEM substring inside arrangements', () => {
    expect(extractRecognizedPortal('disaster recovery, and support arrangements.')).toBeNull();
    expect(isPortalPatternFalsePositive('support arrangements.', 20, 'gem')).toBe(true);
  });

  it('rejects NIC substring inside technical', () => {
    expect(extractRecognizedPortal('a technical integration clause')).toBeNull();
    expect(isPortalPatternFalsePositive('technical', 2, 'nic')).toBe(true);
  });

  it('accepts whole-word GeM portal mentions', () => {
    expect(normalizePortalToken('GEM')).toBe('GeM');
    const hit = extractRecognizedPortal('Published on GeM portal for bidder registration.');
    expect(hit?.value).toBe('GeM');
  });

  it('rejects portal values not evidenced in the excerpt', () => {
    expect(isValidPortalCandidate('gem', 'disaster recovery, and support arrangements.')).toBe(false);
    expect(
      isValidPortalCandidate('GeM', 'Published on GeM portal for bidder registration.'),
    ).toBe(true);
  });
});