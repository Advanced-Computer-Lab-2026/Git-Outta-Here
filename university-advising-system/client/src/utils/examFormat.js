// Reqs. 156-177 — wording and small helpers shared by the exam schedule pages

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

/** The exams of one course in a list of placements: its main exam and, for finals, the second-chance midterm. */
export function examsOfCourse(type, placements, courseCode) {
  const own = placements.filter((p) => p.courseCode === courseCode);
  const mainKind = type === 'FINAL' ? 'FINAL' : 'MIDTERM';
  return { main: own.find((p) => p.kind === mainKind) || null, makeup: own.find((p) => p.kind === 'MAKEUP') || null };
}

export const byCode = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true });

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
