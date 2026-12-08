// Reqs. 166-183 — wording and small helpers shared by the exam schedule pages

export const TYPE_LABELS = { MIDTERM: 'Midterms', FINAL: 'Finals' };
export const KIND_LABELS = { MIDTERM: 'Midterm', FINAL: 'Final', MAKEUP: 'Second-chance midterm' };

export const MIDTERM_SLOTS = [
  { key: 'M1', start: '08:30', end: '10:30', kind: 'MIDTERM' },
  { key: 'M2', start: '11:00', end: '13:00', kind: 'MIDTERM' },
  { key: 'M3', start: '13:30', end: '15:30', kind: 'MIDTERM' },
  { key: 'M4', start: '16:00', end: '18:00', kind: 'MIDTERM' },
];
export const FINAL_SLOTS = [
  { key: 'F1', start: '08:30', end: '10:30', kind: 'MAKEUP', pairedWith: 'F2' },
  { key: 'F2', start: '11:00', end: '14:00', kind: 'FINAL' },
  { key: 'F3', start: '14:30', end: '17:30', kind: 'FINAL' },
  { key: 'F4', start: '18:00', end: '20:00', kind: 'MAKEUP', pairedWith: 'F3' },
];

export const slotsOf = (type) => (type === 'FINAL' ? FINAL_SLOTS : MIDTERM_SLOTS);
export const slotOf = (type, key) => slotsOf(type).find((slot) => slot.key === key) || null;
export const slotTime = (type, key) => {
  const slot = slotOf(type, key);
  return slot ? `${slot.start} – ${slot.end}` : '—';
};

/** "Sat, Dec 19, 2026" from a YYYY-MM-DD text, without any time zone shift. */
export function formatExamDate(value) {
  if (!value) return '—';
  const [y, m, d] = String(value).split('-').map(Number);
  if (!y) return '—';
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

export const formatExamDay = (value) => {
  if (!value) return '—';
  const [y, m, d] = String(value).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' });
};

export const formatPeriod = (schedule) => `${formatExamDate(schedule.startDate)} – ${formatExamDate(schedule.endDate)}`;

export function formatDateTime(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

// A schedule moves from a working copy to a published draft version and then a published final version.
export const STATE_LABELS = { WORKING: 'Not published', DRAFT_PUBLISHED: 'Draft version', FINAL_PUBLISHED: 'Final version' };
export const STATE_TONES = { WORKING: 'muted', DRAFT_PUBLISHED: 'pending', FINAL_PUBLISHED: 'active' };
export const VOTING_LABELS = { NOT_STARTED: 'Voting not started', OPEN: 'Voting on', CLOSED: 'Voting closed' };
// In a column already headed "Voting".
export const VOTING_SHORT_LABELS = { NOT_STARTED: 'Not started', OPEN: 'On', CLOSED: 'Closed' };
export const VOTING_TONES = { NOT_STARTED: 'muted', OPEN: 'pending', CLOSED: 'muted' };

/** "Wed 9 Dec, 2:30 PM": when voting closes, on the reader's clock. */
export function formatVotingClose(value) {
  const date = new Date(value);
  const day = date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
  const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return `${day}, ${time}`;
}

/** "23 h 12 min left", and with seconds in the last ten minutes. */
export function formatTimeLeft(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  if (seconds >= 3600) return `${Math.floor(seconds / 3600)} h ${Math.floor((seconds % 3600) / 60)} min left`;
  if (seconds >= 600) return `${Math.floor(seconds / 60)} min left`;
  return `${Math.floor(seconds / 60)} min ${seconds % 60} s left`;
}

/**
 * The voting time typed as hours and minutes: { minutes } when it can be used, { error } when it cannot, and neither
 * while both fields are empty. The server checks the same limits.
 */
export function readVotingDuration(hours, minutes, finalDeadline) {
  if (hours === '' && minutes === '') return {};
  if (!/^\d*$/.test(hours) || !/^\d*$/.test(minutes)) return { error: 'Enter whole numbers.' };
  if (Number(minutes) > 59) return { error: 'Minutes go from 0 to 59.' };
  const total = Number(hours) * 60 + Number(minutes);
  if (total < 2 || total > 48 * 60) return { error: 'Enter between 2 minutes and 48 hours.' };
  if (finalDeadline && Date.now() + total * 60 * 1000 >= new Date(finalDeadline).getTime()) {
    return { error: `Voting must close before the final submission date, ${formatVotingClose(finalDeadline)}.` };
  }
  return { minutes: total };
}

/** The exams of one course in a list of placements: its main exam and, for finals, the second-chance midterm. */
export function examsOfCourse(type, placements, courseCode) {
  const own = placements.filter((p) => p.courseCode === courseCode);
  const mainKind = type === 'FINAL' ? 'FINAL' : 'MIDTERM';
  return { main: own.find((p) => p.kind === mainKind) || null, makeup: own.find((p) => p.kind === 'MAKEUP') || null };
}

export const byCode = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true });

/** The warning for a period with fewer days than `minimum` ({ days, group }), or ''. It does not block saving. */
export function shortPeriodWarning(dayCount, minimum) {
  if (!minimum || !dayCount || dayCount >= minimum.days) return '';
  return `${minimum.group} has ${minimum.days} core courses, so you need at least ${minimum.days} exam days.`;
}

/** Every day of an exam period on which there can be an exam: from the first date to the last, never a Friday. */
export function examDays(startDate, endDate) {
  const days = [];
  const day = new Date(`${startDate}T00:00:00Z`);
  const last = new Date(`${endDate}T00:00:00Z`);
  while (day <= last) {
    if (day.getUTCDay() !== 5) days.push(day.toISOString().slice(0, 10));
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return days;
}
