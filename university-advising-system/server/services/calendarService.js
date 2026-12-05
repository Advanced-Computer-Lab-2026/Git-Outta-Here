// Requirements: 116, 150, 153 — third-party calendar sync and calendar files

const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const config = require('../config/env');
const CalendarIntegration = require('../models/CalendarIntegration');
const Student = require('../models/Student');
const ProcessedSchedule = require('../models/ProcessedSchedule');
const Meeting = require('../models/Meeting');
const { currentScheduleFilter } = require('../utils/currentSchedule');
const AcademicTerm = require('../models/AcademicTerm');
const { encrypt, decrypt } = require('../utils/tokenCrypto');

class ServiceError extends Error {
  constructor(statusCode, message, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

const PROVIDER = 'google';
const DEFAULT_TIMEZONE = config.UNIVERSITY_TIMEZONE || 'Africa/Cairo';
const CONNECTED = 'CONNECTED';

const PROVIDERS = {
  google: {
    id: 'google',
    label: 'Google Calendar',
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    revokeUrl: 'https://oauth2.googleapis.com/revoke',
    userInfoUrl: 'https://openidconnect.googleapis.com/v1/userinfo',
    eventsUrl: 'https://www.googleapis.com/calendar/v3/calendars',
    scopes: [
      'openid',
      'email',
      'https://www.googleapis.com/auth/calendar.events',
    ],
  },
};

// University teaching week (Friday is never scheduled by the catalogue).
const DAY_UTC_INDEX = {
  Sunday: 0,
  Monday: 1,
  Tuesday: 2,
  Wednesday: 3,
  Thursday: 4,
  Friday: 5,
  Saturday: 6,
};
const DAY_RRULE = {
  Sunday: 'SU',
  Monday: 'MO',
  Tuesday: 'TU',
  Wednesday: 'WE',
  Thursday: 'TH',
  Friday: 'FR',
  Saturday: 'SA',
};
const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;
const PRODUCT_ID = '-//German University in Cairo//University Advising System//EN';

const isOAuthConfigured = () => Boolean(config.GOOGLE_CLIENT_ID && config.GOOGLE_CLIENT_SECRET);

const getRedirectUri = () =>
  config.GOOGLE_REDIRECT_URI ||
  `${(config.CLIENT_URL || 'http://localhost:5173').replace(/\/$/, '')}/student/calendar/callback`;

const getCalendarTimezone = () => DEFAULT_TIMEZONE;

// ---------------------------------------------------------------- HTTP helper

async function httpJson(url, { method = 'GET', headers = {}, body } = {}) {
  if (typeof fetch !== 'function') {
    throw new ServiceError(500, 'This Node.js runtime does not expose fetch; upgrade to Node 18 or newer.');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(url, { method, headers, body, signal: controller.signal });
    const text = await response.text();
    let payload = null;
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = { raw: text };
      }
    }
    return { ok: response.ok, status: response.status, body: payload };
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new ServiceError(504, 'The calendar provider did not respond in time. Please try again.');
    }
    throw new ServiceError(502, `Could not reach the calendar provider: ${err.message}`);
  } finally {
    clearTimeout(timeout);
  }
}

// ------------------------------------------------------------ timezone maths

function assertTimeZone(timeZone) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone }).format(new Date());
  } catch {
    throw new ServiceError(400, `Unknown timezone "${timeZone}".`);
  }
}

function timeZoneOffsetMs(timeZone, date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    timeZoneName: 'longOffset',
  }).formatToParts(date);
  const name = parts.find((part) => part.type === 'timeZoneName')?.value || 'GMT+00:00';
  const match = name.match(/GMT([+-])(\d{2}):?(\d{2})?/);
  if (!match) return 0;
  const sign = match[1] === '-' ? -1 : 1;
  return sign * (Number(match[2]) * 60 + Number(match[3] || 0)) * 60000;
}

// Converts wall-clock time in `timeZone` to the equivalent UTC instant.
function localToUtc(timeZone, year, monthIndex, day, hours, minutes, seconds = 0) {
  const wallClock = Date.UTC(year, monthIndex, day, hours, minutes, seconds);
  const firstGuess = timeZoneOffsetMs(timeZone, new Date(wallClock));
  let utc = wallClock - firstGuess;
  const corrected = timeZoneOffsetMs(timeZone, new Date(utc));
  if (corrected !== firstGuess) utc = wallClock - corrected;
  return new Date(utc);
}

const pad = (value) => String(value).padStart(2, '0');

const formatIcsUtc = (date) =>
  `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T` +
  `${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;

const formatLocalDateTime = (year, monthIndex, day, hours, minutes) =>
  `${year}-${pad(monthIndex + 1)}-${pad(day)}T${pad(hours)}:${pad(minutes)}:00`;

// ------------------------------------------------------------- event mapping

function parseTime(value) {
  const match = TIME_REGEX.exec(String(value || ''));
  if (!match) return null;
  return { hours: Number(match[1]), minutes: Number(match[2]) };
}

const capitalize = (value) => {
  const text = String(value || '');
  return text ? text[0].toUpperCase() + text.slice(1) : text;
};

/**
 * Turns the weekly slots of a processed schedule into neutral recurring-event
 * descriptors. One descriptor = one weekly recurring event covering the whole
 * teaching period (Req. 116).
 */
function buildEventDescriptors(slots, term, timeZone) {
  assertTimeZone(timeZone);

  if (!term || !term.teachingStart || !term.teachingEnd) {
    throw new ServiceError(409, 'The academic term for this schedule has no teaching period configured, so events cannot be created.');
  }

  const teachingStart = new Date(term.teachingStart);
  const teachingEnd = new Date(term.teachingEnd);
  if (Number.isNaN(teachingStart.getTime()) || Number.isNaN(teachingEnd.getTime())) {
    throw new ServiceError(409, 'The academic term for this schedule has invalid teaching dates.');
  }
  if (teachingStart > teachingEnd) {
    throw new ServiceError(409, 'The academic term for this schedule ends before it starts.');
  }

  const startYear = teachingStart.getUTCFullYear();
  const startMonth = teachingStart.getUTCMonth();
  const startDay = teachingStart.getUTCDate();
  const startWeekday = teachingStart.getUTCDay();

  const endYear = teachingEnd.getUTCFullYear();
  const endMonth = teachingEnd.getUTCMonth();
  const endDay = teachingEnd.getUTCDate();
  // Last teaching day, 23:59:59 in the university timezone -> UTC (RRULE UNTIL).
  const untilUtc = formatIcsUtc(localToUtc(timeZone, endYear, endMonth, endDay, 23, 59, 59));

  const seen = new Set();
  const events = [];

  (slots || []).forEach((slot) => {
    const weekday = DAY_UTC_INDEX[slot.day];
    const startTime = parseTime(slot.startTime);
    const endTime = parseTime(slot.endTime);
    if (weekday === undefined || !startTime || !endTime) return;

    const courseCode = String(slot.courseCode || '').trim();
    if (!courseCode) return;

    const key = [courseCode, slot.componentType, slot.groupNumber, slot.day, slot.startTime].join('|');
    if (seen.has(key)) return;
    seen.add(key);

    // First occurrence of this weekday on/after teachingStart.
    const offsetDays = (weekday - startWeekday + 7) % 7;
    const firstDate = new Date(Date.UTC(startYear, startMonth, startDay + offsetDays));
    if (firstDate.getTime() > teachingEnd.getTime()) return;

    const year = firstDate.getUTCFullYear();
    const month = firstDate.getUTCMonth();
    const day = firstDate.getUTCDate();

    const startUtc = localToUtc(timeZone, year, month, day, startTime.hours, startTime.minutes);
    const endUtc = localToUtc(timeZone, year, month, day, endTime.hours, endTime.minutes);

    const courseName = String(slot.courseName || '').trim();
    const typeLabel = slot.componentType ? capitalize(slot.componentType) : '';
    const summary = [
      courseName ? `${courseCode} - ${courseName}` : courseCode,
      typeLabel ? `(${typeLabel})` : '',
    ]
      .filter(Boolean)
      .join(' ');

    const descriptionLines = [
      `Slot: ${capitalize(slot.componentType || 'class')}${slot.groupNumber ? ` (Group ${slot.groupNumber})` : ''}`,
    ];
    if (slot.instructor) descriptionLines.push(`Instructor: ${slot.instructor}`);
    if (term.name) descriptionLines.push(`Term: ${term.name}`);
    descriptionLines.push('Synchronized from the GUC University Advising System.');

    events.push({
      uid: crypto
        .createHash('sha1')
        .update(`${term.name || ''}|${key}|${term.teachingStart}`)
        .digest('hex')
        .slice(0, 24),
      courseCode,
      courseName,
      componentType: slot.componentType,
      groupNumber: slot.groupNumber,
      day: slot.day,
      startTime: slot.startTime,
      endTime: slot.endTime,
      room: slot.room || '',
      instructor: slot.instructor || '',
      summary,
      description: descriptionLines.filter(Boolean).join('\n'),
      location: slot.room || '',
      // Google Calendar body: offset-less wall clock + explicit timezone.
      start: {
        dateTime: formatLocalDateTime(year, month, day, startTime.hours, startTime.minutes),
        timeZone,
      },
      end: {
        dateTime: formatLocalDateTime(year, month, day, endTime.hours, endTime.minutes),
        timeZone,
      },
      // ICS/UTC rendering of the same instants.
      startUtc: formatIcsUtc(startUtc),
      endUtc: formatIcsUtc(endUtc),
      untilUtc,
    });
  });

  return events;
}

const toGoogleEvent = (event) => ({
  summary: event.summary,
  description: event.description,
  location: event.location || undefined,
  start: event.start,
  end: event.end,
  recurrence: [`RRULE:FREQ=WEEKLY;BYDAY=${DAY_RRULE[event.day]};UNTIL=${event.untilUtc}`],
  transparency: 'opaque',
  extendedProperties: {
    private: {
      source: 'guc-advising-system',
      coursecode: event.courseCode,
      componenttype: event.componentType || '',
      day: event.day || '',
      starttime: event.startTime || '',
      endtime: event.endTime || '',
    },
  },
});

// --------------------------------------------------------------- ICS (iCal)

const escapeIcsText = (value) =>
  String(value === undefined || value === null ? '' : value)
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');

// RFC 5545 limits physical lines to 75 octets; continuations start with a space.
function foldIcsLine(line) {
  const limit = 74;
  if (Buffer.byteLength(line, 'utf8') <= limit) return line;

  const chunks = [];
  let current = '';
  let currentBytes = 0;

  for (const char of line) {
    const size = Buffer.byteLength(char, 'utf8');
    if (currentBytes + size > limit) {
      chunks.push(current);
      current = '';
      currentBytes = 0;
    }
    current += char;
    currentBytes += size;
  }
  if (current) chunks.push(current);

  return chunks.join('\r\n ');
}

function buildIcsCalendar(events, { timezone, calendarName, method = 'PUBLISH' }) {
  const stamp = formatIcsUtc(new Date());
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:${PRODUCT_ID}`,
    'CALSCALE:GREGORIAN',
    `METHOD:${method}`,
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
    `X-WR-TIMEZONE:${timezone}`,
    'X-PUBLISHED-TTL:PT12H',
    'REFRESH-INTERVAL;VALUE=DURATION:PT12H',
  ];

  events.forEach((event) => {
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${event.uid}@guc-advising-system`);
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(`DTSTART:${event.startUtc}`);
    lines.push(`DTEND:${event.endUtc}`);
    // Weekly classes repeat; a meeting (Req. 153) is a single event.
    if (event.untilUtc) lines.push(`RRULE:FREQ=WEEKLY;BYDAY=${DAY_RRULE[event.day]};UNTIL=${event.untilUtc}`);
    if (event.sequence !== undefined) lines.push(`SEQUENCE:${event.sequence}`);
    lines.push(`SUMMARY:${escapeIcsText(event.summary)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(event.description)}`);
    if (event.location) lines.push(`LOCATION:${escapeIcsText(event.location)}`);
    if (event.url) lines.push(`URL:${event.url}`);
    lines.push(`STATUS:${event.cancelled ? 'CANCELLED' : 'CONFIRMED'}`);
    lines.push('TRANSP:OPAQUE');
    (event.alarmMinutes || []).forEach((minutes) => {
      lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escapeIcsText(event.summary)}`, `TRIGGER:-PT${minutes}M`, 'END:VALARM');
    });
    lines.push('END:VEVENT');
  });

  lines.push('END:VCALENDAR');

  return lines.map(foldIcsLine).join('\r\n').concat('\r\n');
}

// ---------------------------------------------------------- data resolution

async function resolveTerm(termRef) {
  if (!termRef) return null;

  let term = null;
  if (mongoose.Types.ObjectId.isValid(termRef)) {
    term = await AcademicTerm.findById(termRef);
  }
  if (!term) {
    term = await AcademicTerm.findOne({ name: String(termRef) });
  }
  return term;
}

async function loadStudentSchedule(userId, termId) {
  const student = await Student.findOne({ user: userId });
  if (!student) {
    throw new ServiceError(404, 'Only student accounts can synchronize a schedule.');
  }

  const query = termId ? { student: student._id, term: String(termId) } : await currentScheduleFilter(student._id);

  const schedule = await ProcessedSchedule.findOne(query).sort({ updatedAt: -1 });
  if (!schedule) {
    throw new ServiceError(404, 'No processed schedule was found for this account.');
  }

  if (String(schedule.scheduleStatus || '').toLowerCase() !== 'processed') {
    throw new ServiceError(
      409,
      `Only a processed schedule can be synchronized (current status: ${schedule.scheduleStatus}).`
    );
  }

  return { student, schedule };
}

// ------------------------------------------------------------ OAuth handling

function signState(userId) {
  return jwt.sign(
    {
      sub: String(userId),
      provider: PROVIDER,
      purpose: 'calendar_oauth',
      nonce: crypto.randomBytes(12).toString('hex'),
    },
    config.JWT_SECRET,
    { expiresIn: '10m' }
  );
}

function verifyState(state, userId) {
  let payload;
  try {
    payload = jwt.verify(String(state || ''), config.JWT_SECRET);
  } catch {
    throw new ServiceError(400, 'This calendar connection request is invalid or has expired. Please start again.');
  }

  if (payload.purpose !== 'calendar_oauth' || payload.provider !== PROVIDER) {
    throw new ServiceError(400, 'This calendar connection request is invalid. Please start again.');
  }
  if (String(payload.sub) !== String(userId)) {
    throw new ServiceError(403, 'This calendar connection request belongs to a different account.');
  }

  return payload;
}

async function exchangeCode(code) {
  if (!code) {
    throw new ServiceError(400, 'Google did not return an authorization code.');
  }

  const form = new URLSearchParams({
    code: String(code),
    client_id: config.GOOGLE_CLIENT_ID,
    client_secret: config.GOOGLE_CLIENT_SECRET,
    redirect_uri: getRedirectUri(),
    grant_type: 'authorization_code',
  });

  const { ok, status, body } = await httpJson(PROVIDERS.google.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });

  if (!ok || !body?.access_token) {
    throw new ServiceError(
      400,
      body?.error_description || body?.error || 'Google rejected the authorization code. Please try connecting again.',
      { providerStatus: status }
    );
  }

  return body;
}

async function fetchProviderEmail(accessToken, idToken) {
  const { ok, body } = await httpJson(PROVIDERS.google.userInfoUrl, {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (ok && body?.email) return String(body.email).toLowerCase();

  // Fallback: decode the (already TLS-delivered) ID token payload.
  if (idToken && String(idToken).split('.').length === 3) {
    try {
      const payload = JSON.parse(
        Buffer.from(String(idToken).split('.')[1], 'base64').toString('utf8')
      );
      if (payload.email) return String(payload.email).toLowerCase();
    } catch {
      // ignore - email stays unknown
    }
  }
  return null;
}

async function getValidAccessToken(integration) {
  const now = Date.now();
  const expiresAt = integration.tokenExpiresAt ? new Date(integration.tokenExpiresAt).getTime() : 0;

  if (integration.accessToken && expiresAt - now > 60 * 1000) {
    return decrypt(integration.accessToken);
  }

  if (!integration.refreshToken) {
    integration.status = 'NEEDS_REAUTH';
    await integration.save();
    throw new ServiceError(401, 'The Google Calendar link has expired. Please reconnect your calendar.');
  }

  const form = new URLSearchParams({
    client_id: config.GOOGLE_CLIENT_ID,
    client_secret: config.GOOGLE_CLIENT_SECRET,
    refresh_token: decrypt(integration.refreshToken),
    grant_type: 'refresh_token',
  });

  const { ok, body } = await httpJson(PROVIDERS.google.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });

  if (!ok || !body?.access_token) {
    integration.status = 'NEEDS_REAUTH';
    integration.lastSyncStatus = 'FAILED';
    integration.lastSyncError =
      body?.error_description || body?.error || 'Google refused to refresh the calendar token.';
    await integration.save();
    throw new ServiceError(401, 'The Google Calendar link has expired. Please reconnect your calendar.');
  }

  integration.accessToken = encrypt(body.access_token);
  integration.tokenExpiresAt = new Date(now + Number(body.expires_in || 3600) * 1000);
  if (body.refresh_token) {
    integration.refreshToken = encrypt(body.refresh_token);
  }
  await integration.save();

  return body.access_token;
}

const encodeSegment = (value) => encodeURIComponent(String(value));

async function deleteGoogleEvents(accessToken, calendarId, eventIds) {
  await Promise.all(
    (eventIds || []).map(async (eventId) => {
      try {
        await httpJson(
          `${PROVIDERS.google.eventsUrl}/${encodeSegment(calendarId)}/events/${encodeSegment(eventId)}`,
          {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${accessToken}` },
          }
        );
      } catch {
        // Best effort: a stale event must never block a re-sync.
      }
    })
  );
}

async function revokeProviderToken(integration) {
  try {
    const token = integration.refreshToken
      ? decrypt(integration.refreshToken)
      : integration.accessToken
        ? decrypt(integration.accessToken)
        : null;
    if (!token) return;

    await httpJson(`${PROVIDERS.google.revokeUrl}?token=${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });
  } catch {
    // Revocation is best effort; the local record is removed regardless.
  }
}

// --------------------------------------------------------- single meetings

/** Reqs. 149, 150 — true when this account has a working Google Calendar link on a configured server. */
async function isConnected(userId) {
  if (!isOAuthConfigured()) return false;
  return Boolean(await CalendarIntegration.exists({ user: userId, provider: PROVIDER, status: CONNECTED }));
}

/** An access token and calendar for a connected account, or null when the account is not connected. */
async function openCalendar(userId) {
  if (!isOAuthConfigured()) return null;
  const integration = await CalendarIntegration.findOne({ user: userId, provider: PROVIDER, status: CONNECTED }).select(
    '+accessToken +refreshToken'
  );
  if (!integration) return null;
  return { accessToken: await getValidAccessToken(integration), calendarId: integration.calendarId || 'primary' };
}

/**
 * Reqs. 150, 151 — creates the event, or updates it when `eventId` is given. `sendUpdates=none` keeps Google from
 * mailing invitations (the system sends its own notices); `conferenceDataVersion=1` lets the body ask for a Meet link.
 */
async function saveEvent(calendar, eventId, body) {
  const base = `${PROVIDERS.google.eventsUrl}/${encodeSegment(calendar.calendarId)}/events`;
  const url = `${base}${eventId ? `/${encodeSegment(eventId)}` : ''}?conferenceDataVersion=1&sendUpdates=none`;
  const { ok, status, body: saved } = await httpJson(url, {
    method: eventId ? 'PATCH' : 'POST',
    headers: { Authorization: `Bearer ${calendar.accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  // An event the user deleted by hand is created again.
  if (eventId && (status === 404 || status === 410)) return saveEvent(calendar, null, body);
  if (!ok || !saved?.id) {
    throw new ServiceError(502, `Google Calendar rejected the event: ${saved?.error?.message || `HTTP ${status}`}`);
  }
  return saved;
}

const removeEvent = (calendar, eventId) => deleteGoogleEvents(calendar.accessToken, calendar.calendarId, [eventId]);

// -------------------------------------------------------------- public API

function getProviderInfo() {
  return {
    id: PROVIDERS.google.id,
    label: PROVIDERS.google.label,
    scopes: PROVIDERS.google.scopes,
    configured: isOAuthConfigured(),
    redirectUri: getRedirectUri(),
    timezone: getCalendarTimezone(),
  };
}

async function getStatus(userId) {
  const integration = await CalendarIntegration.findOne({ user: userId, provider: PROVIDER });
  const student = await Student.findOne({ user: userId });

  let schedulePreview = null;
  if (student) {
    const schedule = await ProcessedSchedule.findOne(await currentScheduleFilter(student._id)).sort({ updatedAt: -1 });
    if (schedule) {
      const term = await resolveTerm(schedule.term);
      const processed = String(schedule.scheduleStatus || '').toLowerCase() === 'processed';
      const slots = Array.isArray(schedule.slots) ? schedule.slots.length : 0;

      let reason = null;
      if (!processed) {
        reason = `Only a processed schedule can be synchronized (current status: ${schedule.scheduleStatus}).`;
      } else if (!term) {
        reason = 'The academic term for this schedule could not be found.';
      } else if (!term.teachingStart || !term.teachingEnd) {
        reason = 'The academic term has no teaching period configured.';
      } else if (!slots) {
        reason = 'This schedule has no slots to synchronize yet.';
      }

      schedulePreview = {
        term: schedule.term,
        termName: term?.name || null,
        studyGroup: schedule.studyGroup || null,
        scheduleStatus: schedule.scheduleStatus,
        slotCount: slots,
        teachingStart: term?.teachingStart || null,
        teachingEnd: term?.teachingEnd || null,
        readyToSync: !reason,
        reason,
      };
    }
  }

  return {
    provider: getProviderInfo(),
    connected: Boolean(integration && integration.status === CONNECTED),
    status: integration?.status || 'DISCONNECTED',
    providerAccountEmail: integration?.providerAccountEmail || null,
    calendarId: integration?.calendarId || 'primary',
    timezone: integration?.timezone || getCalendarTimezone(),
    lastSyncedAt: integration?.lastSyncedAt || null,
    lastSyncStatus: integration?.lastSyncStatus || 'NEVER',
    lastSyncError: integration?.lastSyncError || null,
    syncedEventCount: integration?.syncedEvents?.length || 0,
    // Req. 153 - meetings are added without a schedule synchronization, so they are counted apart.
    meetingEventCount: await Meeting.countDocuments({ 'calendarEvents.user': userId }),
    schedulePreview,
  };
}

function getAuthorizationUrl(userId, provider = PROVIDER) {
  if (provider !== PROVIDER) {
    throw new ServiceError(400, `Unsupported calendar provider "${provider}". Supported: ${PROVIDER}.`);
  }
  if (!isOAuthConfigured()) {
    throw new ServiceError(
      503,
      'Google Calendar is not configured on this server. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in the server environment.'
    );
  }

  const params = new URLSearchParams({
    client_id: config.GOOGLE_CLIENT_ID,
    redirect_uri: getRedirectUri(),
    response_type: 'code',
    scope: PROVIDERS.google.scopes.join(' '),
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state: signState(userId),
  });

  return {
    provider: PROVIDERS.google.id,
    providerLabel: PROVIDERS.google.label,
    authorizationUrl: `${PROVIDERS.google.authorizeUrl}?${params.toString()}`,
    redirectUri: getRedirectUri(),
    scopes: PROVIDERS.google.scopes,
  };
}

async function completeConnection({ userId, code, state }) {
  verifyState(state, userId);

  if (!isOAuthConfigured()) {
    throw new ServiceError(503, 'Google Calendar is not configured on this server.');
  }

  const tokens = await exchangeCode(code);
  const email = await fetchProviderEmail(tokens.access_token, tokens.id_token);

  let integration = await CalendarIntegration.findOne({ user: userId, provider: PROVIDER }).select(
    '+accessToken +refreshToken'
  );
  const isNew = !integration;
  if (isNew) {
    integration = new CalendarIntegration({ user: userId, provider: PROVIDER });
  }

  if (!tokens.refresh_token && !integration.refreshToken) {
    throw new ServiceError(
      400,
      'Google did not grant offline access, so the schedule could not be synchronized later. Please remove the app from your Google account and connect again.'
    );
  }

  integration.providerAccountEmail = email || integration.providerAccountEmail;
  integration.accessToken = encrypt(tokens.access_token);
  if (tokens.refresh_token) {
    integration.refreshToken = encrypt(tokens.refresh_token);
  }
  integration.tokenExpiresAt = new Date(Date.now() + Number(tokens.expires_in || 3600) * 1000);
  integration.scopes = String(tokens.scope || PROVIDERS.google.scopes.join(' ')).split(' ');
  integration.status = CONNECTED;
  integration.calendarId = integration.calendarId || 'primary';
  integration.timezone = config.UNIVERSITY_TIMEZONE || integration.timezone || 'Africa/Cairo';
  integration.lastSyncError = null;

  await integration.save();

  return getStatus(userId);
}

async function syncSchedule({ userId, termId, calendarId }) {
  const integration = await CalendarIntegration.findOne({ user: userId, provider: PROVIDER }).select(
    '+accessToken +refreshToken'
  );
  if (!integration || integration.status !== CONNECTED) {
    throw new ServiceError(409, 'Connect a Google Calendar account before synchronizing your schedule.');
  }

  const { schedule } = await loadStudentSchedule(userId, termId);
  const term = await resolveTerm(schedule.term);
  if (!term) {
    throw new ServiceError(
      409,
      `The academic term "${schedule.term}" could not be found, so the teaching period is unknown.`
    );
  }

  const timeZone = integration.timezone || getCalendarTimezone();
  const events = buildEventDescriptors(schedule.slots || [], term, timeZone);
  if (!events.length) {
    throw new ServiceError(409, 'This schedule has no lecture, tutorial or lab slots to synchronize.');
  }

  const targetCalendar = String(calendarId || integration.calendarId || 'primary').trim() || 'primary';
  const accessToken = await getValidAccessToken(integration);

  // Re-sync is delete-then-create: the events we created before are removed so
  // the calendar never accumulates duplicates of the same weekly class.
  if (integration.syncedEvents?.length) {
    await deleteGoogleEvents(
      accessToken,
      integration.calendarId || 'primary',
      integration.syncedEvents.map((event) => event.eventId)
    );
  }

  const created = [];

  try {
    for (const event of events) {
      const { ok, status, body } = await httpJson(
        `${PROVIDERS.google.eventsUrl}/${encodeSegment(targetCalendar)}/events`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(toGoogleEvent(event)),
        }
      );

      if (!ok || !body?.id) {
        throw new ServiceError(
          502,
          `Google Calendar rejected the event for ${event.courseCode}: ${
            body?.error?.message || `HTTP ${status}`
          }`
        );
      }

      created.push({
        eventId: body.id,
        courseCode: event.courseCode,
        componentType: event.componentType,
        day: event.day,
        startTime: event.startTime,
        endTime: event.endTime,
      });
    }
  } catch (err) {
    // Roll back the partial batch so the calendar matches what the DB records.
    await deleteGoogleEvents(
      accessToken,
      targetCalendar,
      created.map((event) => event.eventId)
    );

    integration.lastSyncStatus = 'FAILED';
    integration.lastSyncError = err.message;
    await integration.save();

    throw err instanceof ServiceError
      ? err
      : new ServiceError(502, 'The calendar synchronization failed. Please try again.');
  }

  integration.calendarId = targetCalendar;
  integration.syncedEvents = created;
  integration.lastSyncedAt = new Date();
  integration.lastSyncStatus = 'SUCCESS';
  integration.lastSyncError = null;
  integration.lastSyncEventCount = created.length;
  integration.status = CONNECTED;
  await integration.save();

  return {
    provider: PROVIDERS.google.id,
    providerLabel: PROVIDERS.google.label,
    providerAccountEmail: integration.providerAccountEmail,
    calendarId: targetCalendar,
    timezone: timeZone,
    term: { id: term._id, name: term.name, teachingStart: term.teachingStart, teachingEnd: term.teachingEnd },
    eventCount: created.length,
    syncedAt: integration.lastSyncedAt,
    // Every event was created (a failure rolls the batch back), so the descriptors are the created events,
    // with the course name and room that the stored sync record does not keep.
    events: events.map((event) => ({
      courseCode: event.courseCode,
      courseName: event.courseName,
      componentType: event.componentType,
      day: event.day,
      startTime: event.startTime,
      endTime: event.endTime,
      room: event.room,
    })),
  };
}

async function disconnect(userId) {
  const integration = await CalendarIntegration.findOne({ user: userId, provider: PROVIDER }).select(
    '+accessToken +refreshToken'
  );

  if (!integration) {
    return { disconnected: true, removedEvents: 0 };
  }

  let accessToken = null;
  try {
    accessToken = integration.accessToken ? decrypt(integration.accessToken) : null;
  } catch {
    accessToken = null;
  }

  const synced = integration.syncedEvents ? integration.syncedEvents.length : 0;

  if (accessToken && synced) {
    await deleteGoogleEvents(
      accessToken,
      integration.calendarId || 'primary',
      integration.syncedEvents.map((event) => event.eventId)
    );
  }

  await revokeProviderToken(integration);
  await CalendarIntegration.deleteOne({ _id: integration._id });

  return { disconnected: true, removedEvents: synced };
}

async function buildScheduleExport({ userId, termId }) {
  const { student, schedule } = await loadStudentSchedule(userId, termId);
  const term = await resolveTerm(schedule.term);
  if (!term) {
    throw new ServiceError(
      409,
      `The academic term "${schedule.term}" could not be found, so the teaching period is unknown.`
    );
  }

  const timeZone = getCalendarTimezone();
  const events = buildEventDescriptors(schedule.slots || [], term, timeZone);
  if (!events.length) {
    throw new ServiceError(409, 'This schedule has no lecture, tutorial or lab slots to export.');
  }

  const ics = buildIcsCalendar(events, {
    timezone: timeZone,
    calendarName: `${term.name} schedule - ${student.studentId}`,
  });

  const safeTerm = String(term.name || 'term').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
  const safeStudent = String(student.studentId || 'student').replace(/[^a-z0-9]+/gi, '-').toLowerCase();

  return {
    filename: `schedule-${safeTerm}-${safeStudent}.ics`,
    ics,
    eventCount: events.length,
    timezone: timeZone,
    term: { id: term._id, name: term.name, teachingStart: term.teachingStart, teachingEnd: term.teachingEnd },
  };
}

module.exports = {
  ServiceError,
  isOAuthConfigured,
  getProviderInfo,
  getCalendarTimezone,
  getAuthorizationUrl,
  completeConnection,
  getStatus,
  syncSchedule,
  disconnect,
  buildScheduleExport,
  isConnected,
  openCalendar,
  saveEvent,
  removeEvent,
  buildIcsCalendar,
  localToUtc,
  formatIcsUtc,
  // Exposed for unit-style checks in tests/calendar_test.js
  __internals: { buildEventDescriptors, buildIcsCalendar, localToUtc, formatIcsUtc },
};
