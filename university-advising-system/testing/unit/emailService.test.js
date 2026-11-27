// Requirements 2, 13, 118, 121: transactional email. Tests never send mail (console fallback).
const { service } = require('../helpers');

describe('email service (console fallback)', () => {
  const email = service('emailService');

  test('the test environment never sends real mail', () => {
    expect(email.usingConsoleFallback).toBe(true);
  });

  test('TC-008: the password-reset OTP email goes to the GUC address and carries the OTP', async () => {
    const spy = jest.spyOn(console, 'log').mockImplementation(() => {});
    const result = await email.execute({ template: 'PASSWORD_RESET_OTP', email: 'ahmed.ali@student.guc.edu.eg', name: 'Ahmed', token: '123456' });
    spy.mockRestore();
    expect(result.success).toBe(true);
    const rendered = email.render({ template: 'PASSWORD_RESET_OTP', email: 'ahmed.ali@student.guc.edu.eg', name: 'Ahmed', token: '123456' });
    expect(rendered.body).toContain('123456');
  });

  test('TC-031, TC-032: advisor added and removed emails exist', () => {
    for (const template of ['ADVISOR_INVITATION', 'ADVISOR_REMOVED']) {
      const rendered = email.render({ template, email: 'mina.abdelmassih@guc.edu.eg', name: 'Mina', token: 'abc' });
      expect(rendered.subject).toBeTruthy();
      expect(rendered.body).toContain('Mina');
    }
  });
});
