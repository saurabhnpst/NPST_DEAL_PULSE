describe('assertAssignmentRuntime', () => {
  const env = process.env;

  afterEach(() => {
    process.env = { ...env };
    jest.resetModules();
  });

  it('exits when integration URLs missing', () => {
    process.env.ASSIGNMENT_DB_NAME = 'assignment_db';
    process.env.DB_USER = 'dealpulse';
    process.env.DB_PASSWORD = 'secret';
    process.env.RFP_SERVICE_URL = '';
    const exit = jest.spyOn(process, 'exit').mockImplementation(() => undefined as never);
    const { assertAssignmentRuntime } = require('./runtime.guard');
    assertAssignmentRuntime();
    expect(exit).toHaveBeenCalledWith(1);
  });
});