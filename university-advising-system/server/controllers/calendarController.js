// Requirements: 116, 153 — third-party calendar sync

const calendarService = require('../services/calendarService');
const meetingCalendarService = require('../services/meetingCalendarService');
const { successResponse, errorResponse } = require('../utils/response');

// Wraps an async action: sends { success, message, data } or a structured error.
const handle = (action, { status = 200, message = 'Success' } = {}) => async (req, res, next) => {
  try {
    const data = await action(req);
    return successResponse(res, data, message, status);
  } catch (err) {
    if (err.statusCode) {
      return errorResponse(res, err.message, err.statusCode, err.details || null);
    }
    return next(err);
  }
};

// Req. 116 - GET /api/calendar/status
exports.getStatus = handle(
  async (req) => calendarService.getStatus(req.user.id),
  { message: 'Calendar synchronization status fetched' }
);

// Req. 116 - GET /api/calendar/connect/:provider
// Returns the provider consent URL; the SPA redirects the browser to it.
exports.getConnectUrl = handle(
  async (req) => calendarService.getAuthorizationUrl(req.user.id, req.params.provider || 'google'),
  { message: 'Calendar authorization URL generated' }
);

// Req. 116 - POST /api/calendar/connect
// Exchanges the OAuth authorization code (no calendar password is ever handled).
exports.connect = handle(
  async (req) => {
    await calendarService.completeConnection({
      userId: req.user.id,
      code: req.body?.code,
      state: req.body?.state,
    });
    // Req. 153 - upcoming meetings are added as soon as the calendar is linked.
    await meetingCalendarService.syncUserMeetings(req.user.id);
    // Read after the meetings were added, so the answer counts them.
    return calendarService.getStatus(req.user.id);
  },
  { message: 'Google Calendar connected' }
);

// Req. 116 - POST /api/calendar/sync
exports.sync = handle(
  async (req) => calendarService.syncSchedule({
    userId: req.user.id,
    termId: req.body?.termId,
    calendarId: req.body?.calendarId,
  }),
  { message: 'Processed schedule synchronized' }
);

// Req. 116 - POST /api/calendar/disconnect
exports.disconnect = handle(
  async (req) => {
    // Req. 153 - the meeting events this app created leave the calendar with the connection.
    await meetingCalendarService.removeUserEvents(req.user.id);
    return calendarService.disconnect(req.user.id);
  },
  { message: 'Google Calendar disconnected' }
);

// Req. 116 - GET /api/calendar/export
// iCalendar (.ics) download of the same recurring events, for any client that
// prefers a subscription file over an OAuth connection.
exports.exportIcs = async (req, res, next) => {
  try {
    const { filename, ics, eventCount, timezone } = await calendarService.buildScheduleExport({
      userId: req.user.id,
      termId: req.query.termId,
    });

    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('X-Calendar-Timezone', timezone);
    res.setHeader('X-Calendar-Event-Count', String(eventCount));
    return res.status(200).send(ics);
  } catch (err) {
    if (err.statusCode) {
      return errorResponse(res, err.message, err.statusCode, err.details || null);
    }
    return next(err);
  }
};
