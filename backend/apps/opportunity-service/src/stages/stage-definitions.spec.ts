import { STAGES, nextOpenStage, stageMeta } from './stage-definitions';

describe('stage-definitions', () => {
  it('exposes all frontend stages with probability and forecast', () => {
    expect(STAGES.map((s) => s.name)).toEqual([
      'Qualification',
      'Needs Analysis',
      'Impact Analysis',
      'Proposal',
      'Negotiation',
      'Closed Won',
      'Closed Lost',
      'No Bid',
      'On Hold',
    ]);
    expect(stageMeta('Proposal')).toEqual({
      name: 'Proposal',
      prob: 60,
      forecast: 'Best Case',
      open: true,
    });
  });

  it('uses the PRD source probabilities', () => {
    expect(STAGES.map((s) => [s.name, s.prob, s.forecast])).toEqual([
      ['Qualification', 10, 'Pipeline'],
      ['Needs Analysis', 35, 'Pipeline'],
      ['Impact Analysis', 50, 'Pipeline'],
      ['Proposal', 60, 'Best Case'],
      ['Negotiation', 90, 'Commit'],
      ['Closed Won', 100, 'Closed'],
      ['Closed Lost', 0, 'Omitted'],
      ['No Bid', 0, 'Omitted'],
      ['On Hold', 0, 'Omitted'],
    ]);
  });

  it('maps open stage progression', () => {
    expect(nextOpenStage('Qualification')).toBe('Needs Analysis');
    expect(nextOpenStage('Negotiation')).toBeNull();
    expect(stageMeta('Closed Lost').forecast).toBe('Omitted');
  });
});