// Requirements: 149–155 — office hours and meetings

const handle = require('../utils/handle');
const { errorResponse } = require('../utils/response');
const officeHours = require('../services/officeHourService');
const meetings = require('../services/meetingService');
const reminders = require('../services/meetingReminderService');

const body = (req) => req.body || {};

// Req. 149
exports.getMySlots = handle(async (req) => ({ data: await officeHours.listMine(req.user.id) }));

// Req. 149
exports.publishSlots = handle(async (req) => ({ status: 201, data: await officeHours.publish(req.user.id, body(req)) }));

// Req. 149
exports.updateSlot = handle(async (req) => ({ data: await officeHours.update(req.user.id, req.params.slotId, body(req)) }));

// Req. 149
exports.withdrawSlot = handle(async (req) => ({ data: await officeHours.withdraw(req.user.id, req.params.slotId) }));

// Req. 150
exports.getAvailableSlots = handle(async (req) => ({ data: await officeHours.listAvailable(req.user.id) }));

// Req. 150
exports.book = handle(async (req) => ({ status: 201, data: await meetings.book(req.user.id, body(req)) }));

// Reqs. 151, 154, 155
exports.list = handle(async (req) => ({ data: await meetings.list(req.user.id, { scope: req.query.scope }) }));

// Reqs. 151, 155
exports.getOne = handle(async (req) => ({ data: await meetings.getOne(req.user.id, req.params.meetingId) }));

// Req. 155
exports.getFollowUps = handle(async (req) => ({ data: await meetings.followUps(req.user.id) }));

// Req. 184
exports.submitFollowUp = handle(async (req) => ({
  data: await meetings.submitFollowUp(req.user.id, req.params.meetingId, req.params.followUpId, body(req)),
}));


// Reqs. 186–188
exports.reviewFollowUp = handle(async (req) => ({
  data: await meetings.reviewFollowUp(req.user.id, req.params.meetingId, req.params.followUpId, body(req)),
}));

// Req. 151
exports.cancel = handle(async (req) => ({ data: await meetings.cancel(req.user.id, req.params.meetingId, body(req)) }));

// Req. 151
exports.getRescheduleSlots = handle(async (req) => ({ data: await meetings.rescheduleSlots(req.user.id, req.params.meetingId) }));

// Req. 151
exports.requestChange = handle(async (req) => ({
  status: 201,
  data: await meetings.changeMeeting(req.user.id, req.params.meetingId, body(req)),
}));

// Req. 154
exports.record = handle(async (req) => ({ data: await meetings.record(req.user.id, req.params.meetingId, body(req)) }));

// Req. 152
exports.getReminderPreferences = handle(async (req) => ({ data: await reminders.getPreferences(req.user.id) }));

// Req. 152
exports.setReminderPreferences = handle(async (req) => ({ data: await reminders.setPreferences(req.user.id, body(req)) }));

// Req. 153 - GET /api/meetings/calendar.ics
exports.downloadUpcomingCalendarFile = async (req, res, next) => {
  try {
    const { filename, ics } = await meetings.upcomingCalendarFile(req.user.id);
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.status(200).send(ics);
  } catch (err) {
    if (err.statusCode) return errorResponse(res, err.message, err.statusCode);
    return next(err);
  }
};

// Req. 153 - GET /api/meetings/:meetingId/calendar.ics
exports.downloadCalendarFile = async (req, res, next) => {
  try {
    const { filename, ics } = await meetings.calendarFile(req.user.id, req.params.meetingId);
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.status(200).send(ics);
  } catch (err) {
    if (err.statusCode) return errorResponse(res, err.message, err.statusCode);
    return next(err);
  }
};
