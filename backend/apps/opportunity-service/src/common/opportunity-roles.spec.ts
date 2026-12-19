import { isRfpDeal, refusalMessage, rolesFor } from './opportunity-roles';

const rfp = (stage: string) => ({ stage, presalesUserId: '3', tender: 'RFP' });
const nonRfp = (stage: string) => ({ stage, presalesUserId: null, tender: 'Non RFP' });

describe('opportunity roles', () => {
  it('RFP deal: Pre-Sales edits from Qualification through Proposal, Sales from Negotiation', () => {
    for (const s of ['Qualification', 'Needs Analysis', 'Impact Analysis', 'Proposal']) expect(rolesFor('edit', rfp(s))).toEqual(['presales']);
    for (const s of ['Negotiation', 'On Hold', 'Closed Won']) expect(rolesFor('edit', rfp(s))).toEqual(['sales']);
  });

  it('non-RFP deal: Sales at every stage', () => {
    for (const s of ['Qualification', 'Proposal', 'Negotiation']) expect(rolesFor('edit', nonRfp(s))).toEqual(['sales']);
  });

  it('hold, PO and create are Sales; fallback and reopen are the P&L Head', () => {
    expect(rolesFor('hold')).toEqual(['sales']);
    expect(rolesFor('po')).toEqual(['sales']);
    expect(rolesFor('create')).toEqual(['sales']);
    expect(rolesFor('reopen')).toEqual(['pl_head']);
    expect(rolesFor('fallback')).toEqual(['pl_head']);
    expect(rolesFor('request-reevaluation')).toEqual(['sales']);
    expect(rolesFor('tag-presales')).toEqual(['sales']);
  });

  it('pre-PO evaluations are Pre-Sales only', () => {
    expect(rolesFor('evaluate')).toEqual(['presales']);
    expect(refusalMessage('evaluate', ['presales'])).toBe('Only Pre-Sales can do this');
  });

  it('a tender type or a Pre-Sales owner makes it an RFP deal, like the portal', () => {
    expect(isRfpDeal({ stage: 'Proposal', presalesUserId: null, tender: 'Tender' })).toBe(true);
    expect(isRfpDeal({ stage: 'Proposal', presalesUserId: '3', tender: null })).toBe(true);
    expect(isRfpDeal({ stage: 'Proposal', presalesUserId: null, tender: null })).toBe(false);
  });

  it('explains the refusal', () => {
    expect(refusalMessage('edit', ['presales'], rfp('Proposal'))).toBe('Only Pre-Sales can change an RFP deal at Proposal');
    expect(refusalMessage('reopen', ['pl_head'])).toBe('Only the P&L Head can do this');
  });
});
