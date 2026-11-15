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
