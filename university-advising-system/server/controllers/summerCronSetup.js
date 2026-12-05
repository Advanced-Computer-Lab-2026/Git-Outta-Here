
const cron = require('node-cron');
const summerController = require('./summerController');

function setupSummerCron() {
    // Every minute: process expired Summer voting rounds,
    // release expired payment reservations, and notify Coordinators
    // when published Summer offerings reach their registration deadlines.
    cron.schedule('* * * * *', async () => {
        try {
            await summerController.closeExpiredVotingRounds();
            await summerController.releaseExpiredSeats();
            await summerController.processDueSummerOfferings();
        } catch (error) {
            console.error('[Summer Cron] Processing failed:', error);
        }
    });

    console.log('[Summer Cron] Summer scheduled jobs registered');
}

module.exports = setupSummerCron;
