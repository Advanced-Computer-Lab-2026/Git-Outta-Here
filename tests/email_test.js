require('../university-advising-system/server/config/env'); // use your actual env loader path
const emailService = require('../university-advising-system/server/services/emailService');

(async () => {
  console.log('Console fallback?', emailService.usingConsoleFallback);
  const result = await emailService.execute({
    template: 'PASSWORD_RESET_OTP',
    email: 'rodainatarek245@gmail.com', // send to yourself
    name: 'Test User',
    token: '123456',
  });
  console.log('Result:', result);
})();