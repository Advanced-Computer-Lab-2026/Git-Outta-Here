// Requirements: 129 — the Summer settings of the term form: defaults, validation and conversion

const pad = (n) => String(n).padStart(2, '0');

/** 'YYYY-MM-DDTHH:mm' in the browser's time zone, or '' when there is no valid date. */
export function toLocalDateTime(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const shifted = (isoDate, days, time) => {
  if (!isoDate) return '';
  const d = new Date(`${isoDate}T${time}`);
  d.setDate(d.getDate() + days);
  return toLocalDateTime(d);
};

export const emptySummerSettings = {
  votingStart: '',
  votingEnd: '',
  minVotes: '10',
  registrationDeadline: '',
  seatHoldMinutes: '15',
};

/** Usual dates before the term starts: voting six to four weeks ahead, registration until one week ahead. */
export function suggestSummerSettings(termStart) {
  return {
    ...emptySummerSettings,
    votingStart: shifted(termStart, -42, '09:00'),
    votingEnd: shifted(termStart, -28, '23:59'),
    registrationDeadline: shifted(termStart, -7, '23:59'),
  };
}

export function summerSettingsFromTerm(term) {
  const s = term?.summer;
  if (!s) return { ...emptySummerSettings };
  return {
    votingStart: toLocalDateTime(s.votingStart),
    votingEnd: toLocalDateTime(s.votingEnd),
    minVotes: String(s.minVotes ?? 10),
    registrationDeadline: toLocalDateTime(s.registrationDeadline),
    seatHoldMinutes: String(s.seatHoldMinutes ?? 15),
  };
}

const isPositiveWhole = (value) => value !== '' && Number.isInteger(Number(value)) && Number(value) > 0;
const isComplete = (value) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value || '');

/** Messages for the Summer card, in the order of its fields. */
export function summerSettingsErrors(form) {
  const s = form.summer || emptySummerSettings;
  const errors = [];
  if (!isPositiveWhole(form.maxSummerCreditHours ?? '')) errors.push('Maximum Summer credit hours must be a positive whole number.');
  if (!isPositiveWhole(s.minVotes)) errors.push('Minimum votes must be a positive whole number.');
  if (!isPositiveWhole(s.seatHoldMinutes)) errors.push('Seat hold time must be a positive whole number of minutes.');
  if (![s.votingStart, s.votingEnd, s.registrationDeadline].every(isComplete)) {
    errors.push('Choose a date and time for voting start, voting deadline and registration deadline.');
    return errors;
  }
  if (s.votingEnd <= s.votingStart) errors.push('The voting deadline must be after voting starts.');
  if (s.registrationDeadline <= s.votingEnd) errors.push('The registration deadline must be after the voting deadline.');
  if (form.termEnd && s.registrationDeadline.slice(0, 10) > form.termEnd) {
    errors.push('The registration deadline cannot be after the term ends.');
  }
  return errors;
}

export const summerSettingsPayload = (s) => ({
  votingStart: new Date(s.votingStart).toISOString(),
  votingEnd: new Date(s.votingEnd).toISOString(),
  minVotes: Number(s.minVotes),
  registrationDeadline: new Date(s.registrationDeadline).toISOString(),
  seatHoldMinutes: Number(s.seatHoldMinutes),
});
