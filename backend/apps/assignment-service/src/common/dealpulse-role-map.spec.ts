import { assignmentRoleSatisfied, expandAuthRolesForAssignment } from './dealpulse-role-map';

describe('dealpulse role map (Pre-Sales/Solution = presales)', () => {
  it('expands auth presales to assignment PRESALES and manager checks', () => {
    const expanded = expandAuthRolesForAssignment(['presales']);
    expect(expanded).toContain('PRESALES');
    expect(expanded).toContain('SOLUTION_MANAGER');
    expect(expanded).not.toContain('SALES');
  });

  it('sales and pl_head do not receive Pre-Sales/Solution manager capabilities', () => {
    expect(assignmentRoleSatisfied(['sales'], 'SOLUTION_MANAGER')).toBe(false);
    expect(assignmentRoleSatisfied(['pl_head'], 'SOLUTION_MANAGER')).toBe(false);
    expect(assignmentRoleSatisfied(['presales'], 'SOLUTION_MANAGER')).toBe(true);
    expect(assignmentRoleSatisfied(['presales'], 'PRESALES')).toBe(true);
  });

  it('legacy mock uppercase roles still satisfy checks', () => {
    expect(assignmentRoleSatisfied(['SOLUTION_MANAGER', 'PRESALES'], 'SOLUTION_MANAGER')).toBe(true);
  });
});