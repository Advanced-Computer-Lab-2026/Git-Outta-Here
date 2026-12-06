import React, { useMemo } from 'react';
import { DATE_ROLES, SEASON_MONTHS, parseSeasonAndYear } from './termUtils';
import SummerSettingsCard from './SummerSettingsCard';
import { suggestSummerSettings, summerSettingsErrors } from './summerSettings';
import './termForm.css';

const SEASONS = ['Winter', 'Spring', 'Summer'];
const MIN_YEAR = 2020;
const MAX_YEAR = 2040;

const SATURDAY = 6; // first day of the university week
const FRIDAY = 5; // day off
const ADVISING_AFTER_START_DAYS = 28; // suggested advising deadline: 4 weeks after term start
const TEACHING_END_GAP_DAYS = 24; // teaching ends about 3½ weeks before term end
const SWAP_BEFORE_ADVISING_DAYS = 7; // suggested swap deadline: 1 week before advising

// Req. 177 — optional: the dates by which the Coordinator publishes the draft and final version of each exam schedule.
const EXAM_FIELDS = [
  ['examMidtermDraft', 'Draft Version Date'],
  ['examMidtermFinal', 'Final Version Date'],
  ['examFinalsDraft', 'Draft Version Date'],
  ['examFinalsFinal', 'Final Version Date'],
];
const EXAM_NAMES = {
  examMidtermDraft: 'Midterms Draft Version Date',
  examMidtermFinal: 'Midterms Final Version Date',
  examFinalsDraft: 'Finals Draft Version Date',
  examFinalsFinal: 'Finals Final Version Date',
};
const EXAM_ORDER = EXAM_FIELDS.map(([key]) => key);

const FIELD_LABELS = Object.fromEntries(DATE_ROLES.map(({ key, label }) => [key, label]));
const ALL_FIELDS = DATE_ROLES.map(({ key }) => key);

const pad = (n) => String(n).padStart(2, '0');
const isoOf = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const dateOf = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const addDays = (iso, days) => {
  const date = dateOf(iso);
  date.setDate(date.getDate() + days);
  return isoOf(date);
};
const weekday = (iso) => dateOf(iso).getDay();
const stepperDate = (iso) => dateOf(iso).toLocaleDateString(undefined, {
  weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
});
// ISO dates compare correctly as strings; undefined entries are ignored.
const earliest = (...dates) => dates.filter(Boolean).sort()[0];
const notFriday = (iso) => (weekday(iso) === FRIDAY ? addDays(iso, -1) : iso);

function seasonRange(season, year) {
  const { first, count } = SEASON_MONTHS[season] || SEASON_MONTHS.Winter;
  const start = new Date(year, first, 1);
  const end = new Date(year, first + count, 0); // last day of the season's last month
  const months = Array.from({ length: count }, (_, i) => new Date(year, first + i, 1));
  return { start: isoOf(start), end: isoOf(end), months };
}

/**
 * Default dates for a term name such as "Winter 2026":
 * - Term start: first Saturday of the season; teaching starts the same day.
 * - Term end: last day of the season (Thursday if that is a Friday).
 * - Teaching end: about 3½ weeks before term end (never a Friday).
 * - Swap deadline: 3 weeks after term start.
 * - Advising deadline: 4 weeks after term start, after the swap deadline.
 * These spacings are only defaults; editing checks just the rules in fieldErrors().
 */
export function suggestTermDates(termName) {
  const { season, year } = parseSeasonAndYear(termName);
  const range = seasonRange(season, year);
  let termStart = range.start;
  while (weekday(termStart) !== SATURDAY) termStart = addDays(termStart, 1);
  const termEnd = notFriday(range.end);
  const advisingDeadline = addDays(termStart, ADVISING_AFTER_START_DAYS);
  return {
    termStart,
    teachingStart: termStart,
    scheduleSwapDeadline: addDays(advisingDeadline, -SWAP_BEFORE_ADVISING_DAYS),
    advisingDeadline,
    teachingEnd: notFriday(addDays(termEnd, -TEACHING_END_GAP_DAYS)),
    termEnd,
  };
}

// Rules checked while editing (each message names the date it is about).
function fieldErrors(form) {
  const errors = {};
  const { termStart, termEnd, teachingStart, teachingEnd, advisingDeadline, scheduleSwapDeadline } = form;
  if (teachingStart && termStart && teachingStart < termStart) {
    errors.teachingStart = 'Teaching Start must be on or after Term Start.';
  }
  if (teachingEnd && teachingStart && teachingEnd <= teachingStart) {
    errors.teachingEnd = 'Teaching End must be after Teaching Start.';
  } else if (teachingEnd && termEnd && teachingEnd > termEnd) {
    errors.teachingEnd = 'Teaching End must be on or before Term End.';
  }
  if (termEnd && termStart && termEnd <= termStart) {
    errors.termEnd = 'Term End must be after Term Start.';
  }
  if (advisingDeadline && termStart && advisingDeadline <= termStart) {
    errors.advisingDeadline = 'Advising Deadline must be after Term Start.';
  }
  if (scheduleSwapDeadline && termStart && scheduleSwapDeadline <= termStart) {
    errors.scheduleSwapDeadline = 'Swap Deadline must be after Term Start.';
  }
  // Req. 177 — each exam date, when set, falls inside the term and on or after the one before it.
  let previous = null;
  EXAM_ORDER.forEach((key) => {
    const value = form[key];
    if (!value) return;
    if ((termStart && value < termStart) || (termEnd && value > termEnd)) {
      errors[key] = `${EXAM_NAMES[key]} must fall inside the term.`;
    } else if (previous && value < form[previous]) {
      errors[key] = `${EXAM_NAMES[key]} must be on or after the ${EXAM_NAMES[previous]}.`;
    }
    previous = key;
  });
  return errors;
}

// How far each date can be stepped so the rules above keep holding.
function stepBounds(form) {
  const { termStart, termEnd, teachingStart, teachingEnd, advisingDeadline: advising, scheduleSwapDeadline: swap } = form;
  const dayBefore = (iso) => iso && addDays(iso, -1);
  const dayAfter = (iso) => iso && addDays(iso, 1);
  return {
    // A later term start pushes teaching start along, so teaching start is not a limit here.
    termStart: { max: earliest(dayBefore(teachingEnd), dayBefore(termEnd), dayBefore(advising), dayBefore(swap)) },
    teachingStart: { min: termStart, max: dayBefore(teachingEnd) },
    teachingEnd: { min: dayAfter(teachingStart), max: termEnd },
    termEnd: { min: teachingEnd || dayAfter(termStart) },
    scheduleSwapDeadline: { min: dayAfter(termStart) },
    advisingDeadline: { min: dayAfter(termStart) },
  };
}

function DateStepper({ id, label, value, min: rawMin, max: rawMax, fallback, invalid, describedBy, onChange, onClear }) {
  // Friday is the day off, so a limit that falls on a Friday moves to the nearest working day inside it.
  const min = rawMin && weekday(rawMin) === FRIDAY ? addDays(rawMin, 1) : rawMin;
  const max = rawMax && weekday(rawMax) === FRIDAY ? addDays(rawMax, -1) : rawMax;
  const canDecrease = !value || !min || value > min;
  const canIncrease = !value || !max || value < max;

  const step = (days) => {
    if (!value) {
      onChange(fallback);
      return;
    }
    let next = addDays(value, days);
    // Friday is the day off, so a step passes over it.
    if (weekday(next) === FRIDAY) next = addDays(next, days < 0 ? -1 : 1);
    if (days < 0 && min && next < min) next = min;
    if (days > 0 && max && next > max) next = max;
    if (next !== value) onChange(next);
  };

  const handleKeyDown = (event) => {
    const moves = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 7, PageDown: -7 };
    const days = moves[event.key];
    if (!days) return;
    event.preventDefault();
    if ((days > 0 && canIncrease) || (days < 0 && canDecrease)) step(days);
  };

  return (
    <div className="term-form__field">
      <span className="term-form__label term-form__label--row" id={`${id}-label`}>
        {label}
        {onClear && value && <button type="button" className="term-form__clear" onClick={onClear}>Clear</button>}
      </span>
      <div className={`term-form__stepper${invalid ? ' is-invalid' : ''}`}>
        <button
          type="button"
          className="term-form__step-btn"
          onClick={(e) => step(e.shiftKey ? -7 : -1)}
          disabled={!canDecrease}
          aria-label={`${label}: one day earlier`}
          title="One day earlier (Shift: one week)"
          tabIndex={-1}
        >
          −
        </button>
        <span
          className="term-form__step-value"
          role="spinbutton"
          tabIndex={0}
          aria-labelledby={`${id}-label`}
          aria-valuetext={value ? stepperDate(value) : 'Not set'}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          onKeyDown={handleKeyDown}
        >
          {value ? stepperDate(value) : 'Not set'}
        </span>
        <button
          type="button"
          className="term-form__step-btn"
          onClick={(e) => step(e.shiftKey ? 7 : 1)}
          disabled={!canIncrease}
          aria-label={`${label}: one day later`}
          title="One day later (Shift: one week)"
          tabIndex={-1}
        >
          +
        </button>
      </div>
    </div>
  );
}

export default function TermForm({
  termData = {},
  mode = 'create', // 'create' | 'edit'
  existingTerms = [],
  currentTermId = null,
  onChangeField,
  onSave,
  onCancel,
  saving = false,
  formError = '',
}) {
  const form = termData;
  const { season, year } = parseSeasonAndYear(form.name);
  const name = `${season} ${year}`;
  const isSummer = season === 'Summer';
  const suggested = useMemo(() => suggestTermDates(name), [name]);
  const bounds = stepBounds(form);

  // Names of the other terms, so the year buttons can skip seasons that already exist.
  const takenNames = useMemo(() => new Set(existingTerms
    .filter((t) => String(t._id) !== String(currentTermId) && typeof t.name === 'string')
    .map((t) => t.name.trim().toLowerCase())), [existingTerms, currentTermId]);
  const isTaken = (s, y) => takenNames.has(`${s} ${y}`.toLowerCase());
  const isDuplicate = isTaken(season, year);

  // Nearest year (from `from`, moving by `dir`) whose season has no term yet.
  const freeYear = (s, from, dir) => {
    for (let y = from; y >= MIN_YEAR && y <= MAX_YEAR; y += dir) {
      if (!isTaken(s, y)) return y;
    }
    return null;
  };
  const prevYear = freeYear(season, year - 1, -1);
  const nextYear = freeYear(season, year + 1, 1);

  const errors = fieldErrors(form);
  const summerErrors = isSummer ? summerSettingsErrors(form) : [];
  const hasErrors = Object.keys(errors).length > 0 || summerErrors.length > 0;
  const summerFinalized = Boolean(form.summerFinalizedAt);
  // Shown between the year and Suggest Dates, in the order the dates appear on the page.
  const messages = [
    isDuplicate && `${name} already exists. Choose another season or year.`,
    ...['termStart', 'termEnd', 'teachingStart', 'teachingEnd', 'scheduleSwapDeadline', 'advisingDeadline', ...EXAM_ORDER]
      .map((key) => errors[key]),
    formError,
  ].filter(Boolean);
  const allSet = ALL_FIELDS.every((key) => form[key]);
  const canSave = !saving && !isDuplicate && allSet && !hasErrors;

  const applyDates = (dates) => Object.entries(dates).forEach(([key, value]) => onChangeField(key, value));

  // A new season or year moves every date into that season.
  const setName = (nextSeason, nextYear) => {
    const nextName = `${nextSeason} ${nextYear}`;
    onChangeField('name', nextName);
    const dates = suggestTermDates(nextName);
    applyDates(dates);
    if (nextSeason === 'Summer') onChangeField('summer', suggestSummerSettings(dates.termStart));
  };


  const setDate = (key, value) => {
    onChangeField(key, value);
    // Teaching can't start before the term, so a later term start pushes it along.
    if (key === 'termStart' && form.teachingStart && form.teachingStart < value) {
      onChangeField('teachingStart', value);
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (canSave) onSave(event);
  };

  // Picking a season keeps the year if that term is free; otherwise it jumps to the first free year.
  const chooseSeason = (s) => {
    if (!isTaken(s, year)) {
      setName(s, year);
      return;
    }
    const thisYear = new Date().getFullYear();
    setName(s, freeYear(s, Math.max(thisYear, MIN_YEAR), 1) ?? freeYear(s, year, -1) ?? year);
  };

  // Req. 177 — an exam date is optional: stepping from "Not set" starts from a usual date, and Clear unsets it.
  const examFallback = (key) => {
    const teachingEnd = form.teachingEnd || suggested.teachingEnd;
    const start = form.termStart || suggested.termStart;
    return ({
      examMidtermDraft: addDays(start, 35),
      examMidtermFinal: addDays(start, 49),
      examFinalsDraft: notFriday(addDays(teachingEnd, -14)),
      examFinalsFinal: notFriday(addDays(teachingEnd, -7)),
    })[key];
  };
  const examStepper = ([key, label]) => {
    const index = EXAM_ORDER.indexOf(key);
    const before = EXAM_ORDER.slice(0, index).reverse().map((k) => form[k]).find(Boolean);
    const after = EXAM_ORDER.slice(index + 1).map((k) => form[k]).find(Boolean);
    return (
      <div key={key} className="term-form__cell">
        <DateStepper
          id={`term-${key}`}
          label={label}
          value={form[key] || ''}
          min={before || form.termStart}
          max={after || form.termEnd}
          fallback={examFallback(key)}
          invalid={Boolean(errors[key])}
          describedBy={errors[key] ? 'term-form-errors' : undefined}
          onChange={(value) => onChangeField(key, value)}
          onClear={() => onChangeField(key, '')}
        />
      </div>
    );
  };

  const stepper = (key) => (
    <div key={key} className="term-form__cell">
      <DateStepper
        id={`term-${key}`}
        label={FIELD_LABELS[key]}
        value={form[key] || ''}
        min={bounds[key].min}
        max={bounds[key].max}
        fallback={suggested[key]}
        invalid={Boolean(errors[key])}
        describedBy={errors[key] ? 'term-form-errors' : undefined}
        onChange={(value) => setDate(key, value)}
      />
    </div>
  );

  return (
    <form className="term-form" onSubmit={handleSubmit} noValidate>
      <div className="term-form__card">
        <section className="term-form__term-row" aria-label="Academic term">
          <div className="term-form__field">
            <span className="term-form__label" id="term-form-season">Season</span>
            <div className="term-form__segmented" role="radiogroup" aria-labelledby="term-form-season">
              {SEASONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={season === s}
                  className={`term-form__segment${season === s ? ' is-selected' : ''}`}
                  onClick={() => chooseSeason(s)}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
          <div className="term-form__field term-form__field--year">
            <span className="term-form__label" id="term-form-year">Year</span>
            <div className="term-form__stepper">
              <button
                type="button"
                className="term-form__step-btn"
                onClick={() => setName(season, prevYear)}
                disabled={prevYear === null}
                aria-label={prevYear ? `Previous year without a ${season} term: ${prevYear}` : 'No earlier year available'}
                title={prevYear ? `${season} ${prevYear}` : `No earlier year without a ${season} term`}
              >
                −
              </button>
              <span className="term-form__step-value" aria-labelledby="term-form-year" aria-live="polite">{year}</span>
              <button
                type="button"
                className="term-form__step-btn"
                onClick={() => setName(season, nextYear)}
                disabled={nextYear === null}
                aria-label={nextYear ? `Next year without a ${season} term: ${nextYear}` : 'No later year available'}
                title={nextYear ? `${season} ${nextYear}` : `No later year without a ${season} term`}
              >
                +
              </button>
            </div>
          </div>
          <div id="term-form-errors" className="term-form__summary" role="alert">
            {messages.length > 0 && (
              <ul className="term-form__errors">
                {messages.map((message) => <li key={message}>{message}</li>)}
              </ul>
            )}
          </div>
          <button
            type="button"
            className="icon-btn term-form__suggest"
            onClick={() => {
              applyDates(suggested);
              if (isSummer && !summerFinalized) {
                onChangeField('summer', { ...suggestSummerSettings(suggested.termStart), minVotes: form.summer?.minVotes || '10', seatHoldMinutes: form.summer?.seatHoldMinutes || '15' });
              }
            }}
            title={`Suggest dates: fill all dates with the usual ${season} schedule`}
            aria-label={`Suggest dates: fill all dates with the usual ${season} schedule`}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 18h6" />
              <path d="M10 21.5h4" />
              <path d="M12 2.5a6.5 6.5 0 0 0-3.8 11.8c.5.4.8 1 .8 1.7v.5h6v-.5c0-.7.3-1.3.8-1.7A6.5 6.5 0 0 0 12 2.5z" />
            </svg>
          </button>
        </section>

        <section className="term-form__groups" aria-label="Term dates">
          {[
            ['Term', ['termStart', 'termEnd']],
            ['Teaching', ['teachingStart', 'teachingEnd']],
            ['Deadlines', ['scheduleSwapDeadline', 'advisingDeadline']],
          ].map(([title, keys]) => (
            <div key={title} className="term-form__group">
              <h4 className="term-form__group-title">{title}</h4>
              {keys.map(stepper)}
            </div>
          ))}
        </section>

        <section className="term-form__groups term-form__groups--exams" aria-label="Exam schedule dates">
          <div className="term-form__group">
            <h4 className="term-form__group-title">Midterms Schedule</h4>
            {EXAM_FIELDS.slice(0, 2).map(examStepper)}
          </div>
          <div className="term-form__group">
            <h4 className="term-form__group-title">Finals Schedule</h4>
            {EXAM_FIELDS.slice(2).map(examStepper)}
          </div>
          <p className="term-form__hint term-form__hint--exams">
            Optional. The Coordinator publishes the draft and the final version of each exam schedule by these dates; without a date there is no deadline.
          </p>
        </section>

        <p className="term-form__hint">
          Press Shift to move all dates by a day, or hold Shift to move them by a week.
        </p>
      </div>

      {isSummer && (
        <SummerSettingsCard
          form={form}
          onChangeField={onChangeField}
          disabled={saving || summerFinalized}
          // An empty limit is only asked for, not reported as an error, until something is typed.
          errors={summerErrors.filter((message) => form.maxSummerCreditHours !== '' || !message.startsWith('Maximum'))}
        />
      )}

      <div className="term-form__footer">
        <div className="term-form__actions">
          <button type="button" className="btn btn--secondary admin-terms__secondary" onClick={onCancel} disabled={saving}>
            Cancel
          </button>
          <button type="submit" className="btn term-form__submit" disabled={!canSave}>
            {saving ? 'Saving…' : mode === 'create' ? 'Create' : 'Save Changes'}
          </button>
        </div>
      </div>
    </form>
  );
}
