// Requirements: 167, 170, 171, 172 — exam voting closes by itself at the deadline the Coordinator set

const ExamSchedule = require('../models/ExamSchedule');
const ExamScheduleLog = require('../models/ExamScheduleLog');
const User = require('../models/User');
const notificationService = require('./notificationService');
const templates = require('./notificationTemplates');
const { VOTING_MAX_MINUTES } = require('./examScheduleRules');

const INTERVAL_MS = 30 * 1000;

/** Reqs. 171, 172, 176 — every active student, advisor, coordinator and administrator, 50 at a time. */
async function broadcast(payload) {
  try {
    const users = await User.find({ status: 'ACTIVE', role: { $in: ['STUDENT', 'ADVISOR', 'COORDINATOR', 'ADMINISTRATOR'] } })
      .select('_id')
      .lean();
    const ids = users.map((u) => u._id);
    for (let i = 0; i < ids.length; i += 50) {
      // eslint-disable-next-line no-await-in-loop
      await notificationService.notifyMany({ ...payload, userIds: ids.slice(i, i + 50) });
    }
  } catch (err) {
    console.error('[exam schedules] Broadcast failed:', err.message);
  }
}

/** True when an open vote has reached its deadline, or has none yet. */
const needsAttention = (schedule, now = new Date()) => schedule.voting?.status === 'OPEN'
  && (!schedule.voting.closesAt || schedule.voting.closesAt <= now);

/**
 * Closes one schedule's voting when its deadline has passed. A vote opened before deadlines existed gets the longest
 * one, counted from now. The conditional updates make sure only one caller closes it, so everyone is told once.
 */
async function closeIfDue(schedule, now = new Date()) {
  if (!needsAttention(schedule, now)) return false;
  if (!schedule.voting.closesAt) {
    await ExamSchedule.updateOne(
      { _id: schedule._id, 'voting.status': 'OPEN', 'voting.closesAt': null },
      { $set: { 'voting.closesAt': new Date(now.getTime() + VOTING_MAX_MINUTES * 60 * 1000) } }
    );
    return true;
  }
  const closed = await ExamSchedule.findOneAndUpdate(
    { _id: schedule._id, 'voting.status': 'OPEN', 'voting.closesAt': { $lte: now } },
    { $set: { 'voting.status': 'CLOSED', 'voting.closedAt': schedule.voting.closesAt } },
    { new: true }
  );
  // Someone else closed it first; the caller still reads the schedule again.
  if (!closed) return true;
  try {
    await ExamScheduleLog.create({
      schedule: closed._id,
      termName: closed.termName,
      examType: closed.type,
      action: 'VOTING_CLOSED',
      note: 'Closed at the voting deadline',
      actor: { fullName: 'System', role: 'SYSTEM' },
    });
  } catch (err) {
    console.error('[exam schedules] History entry failed:', err.message);
  }
  await broadcast(templates.examVotingClosed({ examType: closed.type, term: closed.termName }));
  return true;
}

/** One pass over every open vote. Safe to run repeatedly. */
async function runExamVotingJobs(now = new Date()) {
  const open = await ExamSchedule.find({ 'voting.status': 'OPEN' });
  for (const schedule of open) {
    // eslint-disable-next-line no-await-in-loop
    await closeIfDue(schedule, now);
  }
}

let timer = null;
let kickoff = null;
let running = false;

function startScheduler(intervalMs = INTERVAL_MS) {
  if (timer || process.env.NODE_ENV === 'test') return;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      await runExamVotingJobs();
    } catch (err) {
      console.error('[exam voting] Scheduled run failed:', err.message);
    } finally {
      running = false;
    }
  };
  kickoff = setTimeout(run, 5000);
  timer = setInterval(run, intervalMs);
  kickoff.unref?.();
  timer.unref?.();
}

function stopScheduler() {
  clearTimeout(kickoff);
  clearInterval(timer);
  kickoff = null;
  timer = null;
}

module.exports = { broadcast, needsAttention, closeIfDue, runExamVotingJobs, startScheduler, stopScheduler };
