import {
  mergeSelectionsIntoLeadForm,
  mergeSelectionsIntoOpportunityProducts,
  matchPicklist,
} from './apply-product-merge';

describe('apply-product-merge', () => {
  it('maps catalogue names to lead picklist entries', () => {
    expect(matchPicklist('MMS', ['MMS (Merchant Management Suite)'])).toBe('MMS (Merchant Management Suite)');
  });

  it('fills empty lead slots without duplicating products', () => {
    const r = mergeSelectionsIntoLeadForm(
      [
        { productName: 'UPI', modules: [] },
        { productName: 'BBPS', modules: [] },
        { productName: 'UPI', modules: [] },
      ],
      {},
    );
    expect(r.productTsp).toBe('UPI');
    expect(r.productTsp2).toBe('BBPS');
    expect(r.applied).toEqual(['UPI', 'BBPS']);
  });

  it('does not overwrite filled lead slots', () => {
    const r = mergeSelectionsIntoLeadForm([{ productName: 'IMPS', modules: [] }], { productTsp: 'UPI' });
    expect(r.productTsp).toBeUndefined();
    expect(r.productTsp2).toBe('IMPS');
  });

  it('merges opportunity slots without duplicate productTsp', () => {
    const merged = mergeSelectionsIntoOpportunityProducts(
      [{ productSlot: 1, productTsp: 'UPI', modules: [] }],
      [{ productName: 'UPI', modules: [] }, { productName: 'BBPS', modules: [] }],
    );
    expect(merged).toHaveLength(2);
    expect(merged[1].productTsp).toBe('BBPS');
  });
});