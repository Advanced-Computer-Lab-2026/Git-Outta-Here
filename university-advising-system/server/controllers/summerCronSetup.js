const cron = require('node-cron');
const summerController = require('./summerController');

function setupSummerCron() {
  // Every minute: release expired seats
  cron.schedule('* * * * *', async () => {
    await summerController.releaseExpiredSeats();
  });
  console.log('[Summer Cron] Seat release job registered');
}

module.exports = setupSummerCron;