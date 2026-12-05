// Requirements: 129–144 — how Summer pages word dates, money and voting state

export const dateTime = (value) => {
  const d = new Date(value);
  if (!value || Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

export const egp = (value) => `EGP ${Number(value || 0).toLocaleString('en-US')}`;

/** A term document that holds Summer voting and registration settings. */
export const isSummerTerm = (term) => Boolean(term?.termType === 'SUMMER' && term.summer?.votingStart);

export function votingStateOf(term, now = new Date()) {
  if (!isSummerTerm(term)) return null;
  if (now < new Date(term.summer.votingStart)) return 'UPCOMING';
  return now < new Date(term.summer.votingEnd) ? 'OPEN' : 'CLOSED';
}

/** One sentence saying where a Summer term stands, for the staff pages. */
export function summerPhaseText(term, now = new Date()) {
  const state = votingStateOf(term, now);
  if (!state) return '';
  const { summer, name } = term;
  if (state === 'UPCOMING') return `${name} voting opens ${dateTime(summer.votingStart)}. Add its course offerings before then.`;
  if (state === 'OPEN') return `${name} voting is open until ${dateTime(summer.votingEnd)}. The voting list is locked.`;
  if (summer.finalizedAt) return `${name} offerings were finalized ${dateTime(summer.finalizedAt)}.`;
  if (now < new Date(summer.registrationDeadline)) {
    return `${name} voting has ended. Courses with at least ${summer.minVotes} votes can be published; registration closes ${dateTime(summer.registrationDeadline)}.`;
  }
  return `${name} registration closed ${dateTime(summer.registrationDeadline)}. The coordinator finalizes the offerings.`;
}

export const daysAndTimes = (slots = []) => slots
  .map((s) => `${s.type || s.componentType}: ${s.day} ${s.startTime}-${s.endTime}${s.room ? `, ${s.room}` : ''}`);
