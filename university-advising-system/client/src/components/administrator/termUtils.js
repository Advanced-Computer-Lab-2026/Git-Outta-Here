// Shared helpers for academic terms (Terms page and the create / edit term form).

// One name per date, in the order the dates appear on the term form.
export const DATE_ROLES = [
  { key: 'termStart', label: 'Term Start' },
  { key: 'teachingStart', label: 'Teaching Start' },
  { key: 'scheduleSwapDeadline', label: 'Swap Deadline' },
  { key: 'advisingDeadline', label: 'Advising Deadline' },
  { key: 'teachingEnd', label: 'Teaching End' },
  { key: 'termEnd', label: 'Term End' },
];

// Months each season spans (0-based first month, count). Winter runs into January of the next year.
// Only used to suggest dates.
export const SEASON_MONTHS = {
  Winter: { first: 8, count: 5 },
  Spring: { first: 1, count: 5 },
  Summer: { first: 6, count: 2 },
};

export function parseSeasonAndYear(nameStr) {
  const currentYear = new Date().getFullYear();
  if (!nameStr || typeof nameStr !== 'string') {
    return { season: 'Winter', year: currentYear };
  }
  const match = nameStr.trim().match(/^(Winter|Spring|Summer)\s+(\d{4})$/i);
  if (match) {
    const s = match[1].charAt(0).toUpperCase() + match[1].slice(1).toLowerCase();
    return { season: s, year: Number(match[2]) };
  }
  return { season: 'Winter', year: currentYear };
}

/** A term is active when today falls between its start and end dates. */
export function isTermActive(term) {
  if (!term) return false;
  const startVal = term.termStart;
  const endVal = term.termEnd;
  if (!startVal || !endVal) {
    return term.status === 'ACTIVE';
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const start = new Date(startVal);
  start.setHours(0, 0, 0, 0);

  const end = new Date(endVal);
  end.setHours(23, 59, 59, 999);

  return today >= start && today <= end;
}
