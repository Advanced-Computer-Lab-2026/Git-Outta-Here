import React, { useState, useMemo, useEffect } from 'react';
import './termCalendar.css';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const DAYS_OF_WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const DATE_ROLES = [
  { key: 'termStart', label: 'Term Start', badgeLabel: 'Term Start', roleClass: 'role--term' },
  { key: 'teachingStart', label: 'Teaching Start', badgeLabel: 'Classes Start', roleClass: 'role--classes' },
  { key: 'advisingDeadline', label: 'Advising Deadline', badgeLabel: 'Advising Lock', roleClass: 'role--advising' },
  { key: 'scheduleSwapDeadline', label: 'Schedule Swap Deadline', badgeLabel: 'Swap Lock', roleClass: 'role--swap' },
  { key: 'teachingEnd', label: 'Teaching End', badgeLabel: 'Classes End', roleClass: 'role--classes' },
  { key: 'termEnd', label: 'Term End', badgeLabel: 'Term End', roleClass: 'role--term' },
];

export function toIsoDate(val) {
  if (!val) return '';
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatPrettyDate(isoStr) {
  if (!isoStr) return 'Not set';
  const parts = isoStr.split('-').map(Number);
  if (parts.length !== 3) return 'Not set';
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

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

/**
 * Smart Term Activity: Calculates whether a term is actively running today
 * based on whether the current date falls between termStart and termEnd.
 */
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

export default function TermCalendar({
  termData = {},
  mode = 'view', // 'view' | 'edit' | 'create'
  step: externalStep,
  setStep: externalSetStep,
  existingTerms = [],
  currentTermId = null,
  onChangeField,
  onSave,
  onCancel,
  saving = false,
  formError = '',
}) {
  const form = useMemo(() => ({
    name: termData.name || '',
    status: termData.status || 'ACTIVE',
    termStart: toIsoDate(termData.termStart),
    termEnd: toIsoDate(termData.termEnd),
    teachingStart: toIsoDate(termData.teachingStart),
    teachingEnd: toIsoDate(termData.teachingEnd),
    advisingDeadline: toIsoDate(termData.advisingDeadline),
    scheduleSwapDeadline: toIsoDate(termData.scheduleSwapDeadline),
  }), [termData]);

  // Smart active status calculated directly from the dates
  const isSmartActive = useMemo(() => isTermActive(form), [form]);

  // Synchronize status with smart activity in edit/create mode
  useEffect(() => {
    if (mode !== 'view' && onChangeField) {
      const computedStatus = isSmartActive ? 'ACTIVE' : 'INACTIVE';
      if (form.status !== computedStatus) {
        onChangeField('status', computedStatus);
      }
    }
  }, [isSmartActive, mode, form.status, onChangeField]);

  // Parse season and year strictly from term name
  const { season: currentSeason, year: currentYear } = useMemo(
    () => parseSeasonAndYear(form.name),
    [form.name]
  );

  const proposedName = `${currentSeason} ${currentYear}`;
  const isDuplicate = useMemo(() => {
    if (!Array.isArray(existingTerms) || existingTerms.length === 0) return false;
    const normProposed = proposedName.trim().toLowerCase();
    return existingTerms.some((t) => {
      if (currentTermId && String(t._id) === String(currentTermId)) return false;
      const tName = typeof t.name === 'string' ? t.name.trim().toLowerCase() : '';
      return tName === normProposed;
    });
  }, [existingTerms, currentTermId, proposedName]);

  // 2-Step wizard for edit / create: 1 = Term (season & year), 2 = Events & Calendar
  const [internalStep, setInternalStep] = useState(1);
  const step = externalStep !== undefined ? externalStep : internalStep;
  const setStep = externalSetStep || setInternalStep;

  useEffect(() => {
    if (externalStep === undefined) {
      setInternalStep(1);
    }
  }, [mode, termData?.name, externalStep]);

  const goToEvents = () => {
    if (isDuplicate) return;
    setStep(2);
  };

  const [activeTargetField, setActiveTargetField] = useState('termStart');
  const [draggedRoleKey, setDraggedRoleKey] = useState(null);
  const [dragOverDay, setDragOverDay] = useState(null);

  // Compute the months strictly included in the term:
  // - Summer: July and August of that year
  // - Spring: Feb, Mar, Apr, May, June of that year
  // - Winter: Sept, Oct, Nov, Dec of that year, Jan of following year
  const seasonSchedule = useMemo(() => {
    if (currentSeason === 'Summer') {
      return {
        defaultStart: { year: currentYear, month: 6 }, // July
        months: [
          { year: currentYear, month: 6, label: `Jul ${currentYear}` },
          { year: currentYear, month: 7, label: `Aug ${currentYear}` },
        ],
      };
    }
    if (currentSeason === 'Spring') {
      return {
        defaultStart: { year: currentYear, month: 1 }, // February
        months: [
          { year: currentYear, month: 1, label: `Feb ${currentYear}` },
          { year: currentYear, month: 2, label: `Mar ${currentYear}` },
          { year: currentYear, month: 3, label: `Apr ${currentYear}` },
          { year: currentYear, month: 4, label: `May ${currentYear}` },
          { year: currentYear, month: 5, label: `Jun ${currentYear}` },
        ],
      };
    }
    // Default to Winter (starts in September of that year)
    return {
      defaultStart: { year: currentYear, month: 8 }, // September of currentYear (e.g. 2026)
      months: [
        { year: currentYear, month: 8, label: `Sep ${currentYear}` },
        { year: currentYear, month: 9, label: `Oct ${currentYear}` },
        { year: currentYear, month: 10, label: `Nov ${currentYear}` },
        { year: currentYear, month: 11, label: `Dec ${currentYear}` },
        { year: currentYear + 1, month: 0, label: `Jan ${currentYear + 1}` },
      ],
    };
  }, [currentSeason, currentYear]);

  // Display ONE single month at a time
  const [viewYearMonth, setViewYearMonth] = useState(seasonSchedule.defaultStart);

  // When season or year changes, reset calendar to that season's first month
  useEffect(() => {
    setViewYearMonth(seasonSchedule.defaultStart);
  }, [seasonSchedule]);

  const handleSeasonChange = (newSeason) => {
    if (!onChangeField) return;
    onChangeField('name', `${newSeason} ${currentYear}`);
  };

  const handleYearChange = (delta) => {
    if (!onChangeField) return;
    const newYear = Math.max(2020, Math.min(2040, currentYear + delta));
    onChangeField('name', `${currentSeason} ${newYear}`);
  };

  // Only allow viewing months that belong to the term
  const jumpToMonth = (targetYear, targetMonth) => {
    const inTerm = seasonSchedule.months.some((m) => m.year === targetYear && m.month === targetMonth);
    if (inTerm) setViewYearMonth({ year: targetYear, month: targetMonth });
  };

  const currentMonthIndex = seasonSchedule.months.findIndex(
    (m) => m.year === viewYearMonth.year && m.month === viewYearMonth.month
  );
  const canGoPrev = currentMonthIndex > 0;
  const canGoNext = currentMonthIndex !== -1 && currentMonthIndex < seasonSchedule.months.length - 1;

  const stepMonth = (delta) => {
    const target = seasonSchedule.months[currentMonthIndex + delta];
    if (target) setViewYearMonth({ year: target.year, month: target.month });
  };

  // Click-to-select: clicking a day sets the active target field
  const handleDayClick = (isoString) => {
    if (mode === 'view' || !onChangeField) return;

    onChangeField(activeTargetField, isoString);

    // Auto-advance to next unset field in logical sequence
    const sequence = ['termStart', 'teachingStart', 'advisingDeadline', 'scheduleSwapDeadline', 'teachingEnd', 'termEnd'];
    const currentIndex = sequence.indexOf(activeTargetField);
    if (currentIndex !== -1 && currentIndex < sequence.length - 1) {
      const nextField = sequence[currentIndex + 1];
      if (!form[nextField]) {
        setActiveTargetField(nextField);
      }
    }
  };

  // Drag-and-drop: dragging an event chip onto a day
  const handleDragStart = (e, roleKey) => {
    setDraggedRoleKey(roleKey);
    e.dataTransfer.setData('text/plain', roleKey);
    e.dataTransfer.effectAllowed = 'copyMove';
  };

  const handleDragOver = (e, iso) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (dragOverDay !== iso) {
      setDragOverDay(iso);
    }
  };

  const handleDragLeave = () => {
    setDragOverDay(null);
  };

  const handleDrop = (e, iso) => {
    e.preventDefault();
    setDragOverDay(null);
    const roleKey = e.dataTransfer.getData('text/plain') || draggedRoleKey;
    if (roleKey && onChangeField) {
      onChangeField(roleKey, iso);
      setActiveTargetField(roleKey);
    }
    setDraggedRoleKey(null);
  };

  const handleClearField = (e, key) => {
    e.stopPropagation();
    if (onChangeField) {
      onChangeField(key, '');
    }
  };

  // Build single month grid matrix
  const buildMonthGrid = (year, month) => {
    const firstDayIndex = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const prevMonthDays = new Date(year, month, 0).getDate();

    const cells = [];

    // Prev month padding
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      const d = prevMonthDays - i;
      const prevM = month === 0 ? 11 : month - 1;
      const prevY = month === 0 ? year - 1 : year;
      const iso = `${prevY}-${String(prevM + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ dayNumber: d, iso, isCurrentMonth: false });
    }

    // Current month days
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ dayNumber: d, iso, isCurrentMonth: true });
    }

    // Next month padding to fill rows of 7
    const remaining = 7 - (cells.length % 7);
    if (remaining < 7) {
      for (let d = 1; d <= remaining; d++) {
        const nextM = month === 11 ? 0 : month + 1;
        const nextY = month === 11 ? year + 1 : year;
        const iso = `${nextY}-${String(nextM + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        cells.push({ dayNumber: d, iso, isCurrentMonth: false });
      }
    }

    return cells;
  };

  const singleMonthCells = useMemo(
    () => buildMonthGrid(viewYearMonth.year, viewYearMonth.month),
    [viewYearMonth]
  );

  const getDayDetails = (iso) => {
    const isTermStart = form.termStart === iso;
    const isTermEnd = form.termEnd === iso;
    const isTeachingStart = form.teachingStart === iso;
    const isTeachingEnd = form.teachingEnd === iso;
    const isAdvisingDeadline = form.advisingDeadline === iso;
    const isSwapDeadline = form.scheduleSwapDeadline === iso;

    const inTermRange = form.termStart && form.termEnd && iso >= form.termStart && iso <= form.termEnd;
    const inTeachingRange = form.teachingStart && form.teachingEnd && iso >= form.teachingStart && iso <= form.teachingEnd;

    const roles = [];
    if (isTermStart) roles.push('Term Start');
    if (isTermEnd) roles.push('Term End');
    if (isTeachingStart) roles.push('Teaching Start');
    if (isTeachingEnd) roles.push('Teaching End');
    if (isAdvisingDeadline) roles.push('Advising Deadline');
    if (isSwapDeadline) roles.push('Schedule Swap Deadline');

    return {
      isTermStart,
      isTermEnd,
      isTeachingStart,
      isTeachingEnd,
      isAdvisingDeadline,
      isSwapDeadline,
      inTermRange,
      inTeachingRange,
      roles,
    };
  };

  const renderDayCell = (cell) => {
    const { dayNumber, iso, isCurrentMonth } = cell;
    const details = getDayDetails(iso);
    const isTargetValue = mode !== 'view' && form[activeTargetField] === iso;
    const isDragTarget = dragOverDay === iso;

    let cellClasses = ['term-cal__cell'];
    if (!isCurrentMonth) cellClasses.push('is-other-month');
    if (details.inTermRange) cellClasses.push('is-in-term');
    if (details.inTeachingRange) cellClasses.push('is-in-teaching');
    if (details.isTeachingStart || details.isTeachingEnd) cellClasses.push('is-teaching-boundary');
    if (details.isAdvisingDeadline) cellClasses.push('is-advising');
    if (details.isSwapDeadline) cellClasses.push('is-swap');
    if (isTargetValue) cellClasses.push('is-active-target-selected');
    if (isDragTarget) cellClasses.push('is-drag-over');
    if (mode !== 'view') cellClasses.push('is-interactive');

    return (
      <button
        key={iso}
        type="button"
        className={cellClasses.join(' ')}
        onClick={() => handleDayClick(iso)}
        onDragOver={(e) => handleDragOver(e, iso)}
        onDragLeave={handleDragLeave}
        onDrop={(e) => handleDrop(e, iso)}
        title={details.roles.length > 0 ? `${formatPrettyDate(iso)}: ${details.roles.join(', ')}` : formatPrettyDate(iso)}
        aria-label={`${formatPrettyDate(iso)}${details.roles.length > 0 ? ` (${details.roles.join(', ')})` : ''}`}
      >
        <span className="term-cal__day-num">{dayNumber}</span>

        <div className="term-cal__badges-stack">
          {details.isTeachingStart && (
            <span
              className="term-cal__badge badge--classes"
              draggable={mode !== 'view'}
              onDragStart={(e) => handleDragStart(e, 'teachingStart')}
            >
              Classes Start
            </span>
          )}
          {details.isTeachingEnd && (
            <span
              className="term-cal__badge badge--classes"
              draggable={mode !== 'view'}
              onDragStart={(e) => handleDragStart(e, 'teachingEnd')}
            >
              Classes End
            </span>
          )}
          {details.isAdvisingDeadline && (
            <span
              className="term-cal__badge badge--advising"
              draggable={mode !== 'view'}
              onDragStart={(e) => handleDragStart(e, 'advisingDeadline')}
            >
              Advising Lock
            </span>
          )}
          {details.isSwapDeadline && (
            <span
              className="term-cal__badge badge--swap"
              draggable={mode !== 'view'}
              onDragStart={(e) => handleDragStart(e, 'scheduleSwapDeadline')}
            >
              Swap Lock
            </span>
          )}
          {details.isTermStart && !details.isTeachingStart && (
            <span
              className="term-cal__badge badge--term"
              draggable={mode !== 'view'}
              onDragStart={(e) => handleDragStart(e, 'termStart')}
            >
              Term Start
            </span>
          )}
          {details.isTermEnd && !details.isTeachingEnd && (
            <span
              className="term-cal__badge badge--term"
              draggable={mode !== 'view'}
              onDragStart={(e) => handleDragStart(e, 'termEnd')}
            >
              Term End
            </span>
          )}
        </div>

        {details.inTermRange && (
          <div className="term-cal__range-bar" />
        )}
      </button>
    );
  };

  return (
    <div className={`term-cal ${mode === 'view' ? 'term-cal--view' : 'term-cal--edit'}`}>
      {/* Step indicator (fallback only if not rendered in modal header) */}
      {mode !== 'view' && externalStep === undefined && (
        <div className="term-cal__steps-container">
          <ol className="term-cal__steps" aria-label="Edit steps">
            <li
              className={`term-cal__step ${step === 1 ? 'is-current' : 'is-done'}`}
              onClick={() => setStep(1)}
              role="button"
              tabIndex={0}
            >
              <span className="term-cal__step-num">1</span>
              <span>Term Attributes</span>
            </li>
            <li className="term-cal__step-divider" aria-hidden="true" />
            <li
              className={`term-cal__step ${step === 2 ? 'is-current' : ''}`}
              onClick={() => setStep(2)}
              role="button"
              tabIndex={0}
            >
              <span className="term-cal__step-num">2</span>
              <span>Dates &amp; Events</span>
            </li>
          </ol>
        </div>
      )}

      {/* Step 1: Season and Year (clean layout, no nested cards) */}
      {mode !== 'view' && step === 1 && (
        <div className="term-cal__step1-body">
          <div className="term-cal__step1-controls">
            {/* Season Selector */}
            <div className="term-cal__control-block">
              <span className="term-cal__block-label">Term Season</span>
              <div className="term-cal__season-buttons" role="group" aria-label="Term Season">
                {['Winter', 'Spring', 'Summer'].map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={`term-cal__season-btn ${currentSeason === s ? 'is-active' : ''}`}
                    onClick={() => handleSeasonChange(s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {/* Year Stepper */}
            <div className="term-cal__control-block">
              <span className="term-cal__block-label">Academic Year</span>
              <div className="term-cal__year-stepper">
                <button
                  type="button"
                  className="term-cal__stepper-btn"
                  onClick={() => handleYearChange(-1)}
                  disabled={currentYear <= 2020}
                  aria-label="Decrease year"
                >
                  &minus;
                </button>
                <span className="term-cal__stepper-value">{currentYear}</span>
                <button
                  type="button"
                  className="term-cal__stepper-btn"
                  onClick={() => handleYearChange(1)}
                  disabled={currentYear >= 2040}
                  aria-label="Increase year"
                >
                  &#43;
                </button>
              </div>
            </div>
          </div>

          {isDuplicate ? (
            <p className="term-cal__step1-duplicate-warning">
              A term named <strong>{proposedName}</strong> already exists. Please choose a different season or year.
            </p>
          ) : (
            <p className="term-cal__step1-hint">
              <strong>{currentSeason} {currentYear}</strong> &bull; Covers {seasonSchedule.months.length} months ({seasonSchedule.months[0].label} &ndash; {seasonSchedule.months[seasonSchedule.months.length - 1].label})
            </p>
          )}

          {formError && (
            <div className="admin-terms__form-error" role="alert" style={{ marginTop: '8px' }}>
              {formError}
            </div>
          )}

          <div className="term-cal__bottom-actions" style={{ justifyContent: 'flex-end', gap: '12px' }}>
            <button type="button" className="admin-terms__secondary" onClick={onCancel} disabled={saving}>
              Cancel
            </button>
            <button
              type="button"
              className="admin-terms__submit"
              onClick={goToEvents}
              disabled={saving || isDuplicate}
              title={isDuplicate ? `A term named ${proposedName} already exists` : ''}
            >
              Next: Configure Events &rarr;
            </button>
          </div>
        </div>
      )}

      {/* Step 2: Events and Instructions */}
      {mode !== 'view' && step === 2 && (
        <div className="term-cal__events-bar">
          <div className="term-cal__events-instruction">
            <span>Click an event chip to target it, then click a date on the calendar &mdash; or drag and drop an event directly onto a day.</span>
          </div>

          <div className="term-cal__events-grid">
            {DATE_ROLES.map(({ key, label, roleClass }) => {
              const isTarget = activeTargetField === key;
              const val = form[key];
              return (
                <div
                  key={key}
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, key)}
                  className={`term-cal__event-chip ${isTarget ? 'is-active-target' : ''} ${val ? 'has-date' : ''}`}
                  onClick={() => {
                    setActiveTargetField(key);
                    if (val) {
                      const [y, m] = val.split('-').map(Number);
                      jumpToMonth(y, m - 1);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  title="Click to target or drag onto calendar day"
                >
                  <div className="term-cal__event-chip-header">
                    <span className={`term-cal__role-dot ${roleClass}`} />
                    <span className="term-cal__chip-label">{label}</span>
                    {val && (
                      <button
                        type="button"
                        className="term-cal__chip-clear"
                        onClick={(e) => handleClearField(e, key)}
                        title={`Clear ${label}`}
                      >
                        &times;
                      </button>
                    )}
                  </div>
                  <span className="term-cal__chip-date">{formatPrettyDate(val)}</span>
                </div>
              );
            })}
          </div>

          {formError && (
            <div className="admin-terms__form-error" role="alert" style={{ marginTop: '6px' }}>
              {formError}
            </div>
          )}
        </div>
      )}

      {/* Single Month Calendar Surface (view mode, or step 2 of edit) */}
      {(mode === 'view' || step === 2) && (
        <div className="term-cal__calendar-surface">
          {/* Single Month Grid flanked by arrows that step only through the term's months */}
          <div className="term-cal__month-nav">
            <button
              type="button"
              className="term-cal__nav-arrow"
              onClick={() => stepMonth(-1)}
              disabled={!canGoPrev}
              aria-label="Previous month in term"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>

            <div className="term-cal__single-month">
              <div className="term-cal__month-title">
                {MONTH_NAMES[viewYearMonth.month]} {viewYearMonth.year}
              </div>
              <div className="term-cal__weekdays-row">
                {DAYS_OF_WEEK.map((day) => (
                  <span key={day} className="term-cal__weekday">{day}</span>
                ))}
              </div>
              <div className="term-cal__days-grid">
                {singleMonthCells.map(renderDayCell)}
              </div>
            </div>

            <button
              type="button"
              className="term-cal__nav-arrow"
              onClick={() => stepMonth(1)}
              disabled={!canGoNext}
              aria-label="Next month in term"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        </div>
      )}

      {/* Buttons at the bottom for Step 2 */}
      {mode !== 'view' && step === 2 && (
        <div className="term-cal__bottom-actions">
          <button
            type="button"
            className="admin-terms__secondary"
            onClick={() => setStep(1)}
            disabled={saving}
          >
            &larr; Back
          </button>
          <div style={{ display: 'flex', gap: '12px' }}>
            <button
              type="button"
              className="admin-terms__secondary"
              onClick={onCancel}
              disabled={saving}
            >
              Cancel
            </button>
            <button
              type="button"
              className="admin-terms__submit"
              onClick={onSave}
              disabled={saving}
            >
              {saving ? 'Saving…' : mode === 'create' ? 'Create Term' : 'Save Changes'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
