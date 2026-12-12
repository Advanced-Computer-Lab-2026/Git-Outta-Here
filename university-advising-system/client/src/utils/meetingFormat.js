// Requirements: 149–155 — how times, modes and statuses of meetings are shown

// Office hours are entered and shown in university time, whatever the viewer's computer is set to.
const TIMEZONE = 'Africa/Cairo';

const format = (value, options) => new Intl.DateTimeFormat('en-US', { timeZone: TIMEZONE, ...options }).format(new Date(value));

export const formatDay = (value) => format(value, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
export const formatTime = (value) => format(value, { hour: 'numeric', minute: '2-digit' });
export const formatRange = (startsAt, endsAt) => `${formatTime(startsAt)} – ${formatTime(endsAt)}`;
export const formatWhen = (startsAt, endsAt) => `${formatDay(startsAt)}, ${formatRange(startsAt, endsAt)}`;

/** { date: 'YYYY-MM-DD', time: 'HH:mm' } in university time, to fill the edit form. */
export function formParts(value) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date(value)).map((part) => [part.type, part.value])
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

/**
 * Column widths of the tables stacked on one page (Upcoming meetings above Open times, an advisor's two follow-up tables),
 * so that their columns line up: date, time, who, mode, location, actions.
 */
export const STACKED_WIDTHS = ['18%', '18%', '22%', '14%', '16%', '12%'];
export const withWidths = (columns, widths) => columns.map((column, index) => ({ ...column, width: widths[index] }));

export const MODE_LABELS = { online: 'Online', in_person: 'In person' };
export const modesText = (modes) => modes.map((mode) => MODE_LABELS[mode]).join(' or ');

export const STATUS_TONES = {
  Scheduled: 'active',
  Attended: 'active',
  'Awaiting record': 'pending',
  'No-show': 'danger',
  Cancelled: 'danger',
};

export const FOLLOW_UP_TONES = {
  Open: 'muted',
  'Under Review': 'pending',
  'Needs Meeting': 'pending',
  Completed: 'active',
  Rejected: 'danger',
};

export const ROLE_LABELS = { ADVISOR: 'Advisor', COORDINATOR: 'Coordinator', STUDENT: 'Student' };

export function reminderLabel(minutes) {
  const unit = (count, name) => `${count} ${name}${count === 1 ? '' : 's'}`;
  if (minutes % 1440 === 0 && minutes > 1440) return unit(minutes / 1440, 'day');
  if (minutes % 60 === 0) return unit(minutes / 60, 'hour');
  return unit(minutes, 'minute');
}

export function saveBlob(response, fallbackName, { keepName = false } = {}) {
  const url = URL.createObjectURL(new Blob([response.data], { type: 'text/calendar;charset=utf-8' }));
  const match = (response.headers?.['content-disposition'] || '').match(/filename="?([^";]+)"?/);
  const anchor = document.createElement('a');
  anchor.href = url;
  // The server's name is used unless the caller keeps its own.
  anchor.download = match && !keepName ? match[1] : fallbackName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
