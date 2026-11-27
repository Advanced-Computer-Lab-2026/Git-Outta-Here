// Shared wording and formatting for the graduation-plan screens (Req. 110 / 111 / 112).

// Status is shown as plain text. Only a plan that is waiting for a decision is coloured, because that is the one
// that needs someone to act.
export const STATUS_META = {
  SUBMITTED: { label: 'Submitted', tone: 'waiting' },
  ACCEPTED: { label: 'Accepted', tone: 'accepted' },
  REJECTED: { label: 'Rejected', tone: 'rejected' },
  DRAFT: { label: 'Draft', tone: 'draft' }
};

export const statusLabel = (status) => STATUS_META[status]?.label || status || 'Unknown';

export const pluralize = (count, singular, plural = `${singular}s`) => `${count} ${count === 1 ? singular : plural}`;

export function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// "3 terms · 24 credits" and "Winter 2026, Spring 2027, Summer 2027"
export function planSummary(plan) {
  const terms = plan?.plannedTerms || [];
  return {
    headline: `${pluralize(terms.length, 'term')} · ${pluralize(plan?.totalRemainingCredits ?? 0, 'credit')}`,
    termNames: terms.map((t) => t.termName).filter(Boolean).join(', ')
  };
}

export const studentName = (plan) => plan?.student?.user?.fullName || 'Unknown student';
export const advisorName = (plan) => plan?.advisor?.user?.fullName || 'Former advisor';

// A plan the Coordinator rejected comes back to its Advisor as a private draft that carries the Coordinator's note.
export const isReturned = (plan) => plan?.status === 'DRAFT' && Boolean(plan?.coordinatorResponse);

// Label and tone to show for a plan; a returned draft reads "Returned" rather than "Draft"
export const displayStatus = (plan) =>
  isReturned(plan)
    ? { label: 'Returned', tone: 'rejected' }
    : STATUS_META[plan?.status] || { label: plan?.status || 'Unknown', tone: 'draft' };

export const EXIT_EXAM_META = {
  PENDING: { label: 'Pending', tone: 'waiting' },
  APPROVED: { label: 'Approved', tone: 'accepted' },
  REJECTED: { label: 'Rejected', tone: 'rejected' }
};

// ---- Terms of a graduation plan (Req. 103, 107) ----
// The academic calendar runs Winter -> Spring -> Summer. Winter starts an academic year; Spring and Summer belong to the
// year that began the winter before. This is the same ordering as the server (graduationController.termOrder).
const SEASONS = ['Winter', 'Spring', 'Summer'];

// Position of a term such as "Winter 2026" in the calendar, or null when the name is not a term.
export const termOrder = (name) => {
  const match = String(name || '').trim().match(/^(Winter|Spring|Summer)\s+(\d{4})$/i);
  if (!match) return null;
  const season = SEASONS.findIndex((s) => s.toLowerCase() === match[1].toLowerCase());
  const year = Number(match[2]);
  return (season === 0 ? year : year - 1) * 3 + season;
};

export const termSeasonOf = (name) => String(name || '').trim().split(/\s+/)[0].toUpperCase();

// The term at a calendar position, e.g. the one after "Winter 2026" is "Spring 2027".
export const termAtOrder = (order) => {
  const base = Math.floor(order / 3);
  const season = order - base * 3;
  return `${SEASONS[season]} ${season === 0 ? base : base + 1}`;
};

// The `count` terms starting at a term, the term itself first: from Winter 2026 come Winter 2026, Spring 2027 and
// Summer 2027.
export const termsFrom = (name, count = 3) => {
  const order = termOrder(name);
  if (order === null) return [];
  return Array.from({ length: count }, (_, i) => termAtOrder(order + i));
};

// "Winter 2026" is in academic year 2026-2027; "Spring 2027" is in the same year.
export const academicYearOf = (name) => {
  const order = termOrder(name);
  if (order === null) return '';
  const start = Math.floor(order / 3);
  return `${start}-${start + 1}`;
};

// Terms sorted by calendar position; a name that is not a term goes last.
export const sortTerms = (terms) =>
  [...terms].sort((a, b) => (termOrder(a.termName) ?? Infinity) - (termOrder(b.termName) ?? Infinity));
