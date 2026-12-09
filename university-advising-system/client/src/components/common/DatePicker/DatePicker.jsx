import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import '../../../styles/components/date-picker.css';

// The week of the university runs Saturday to Thursday, so the calendar starts on Saturday (Friday is the last column).
const WEEK_START = 6;
const WEEKDAYS = ['Sa', 'Su', 'Mo', 'Tu', 'We', 'Th', 'Fr'];
const POPUP_WIDTH = 288;

const pad = (n) => String(n).padStart(2, '0');
const isoOf = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const dateOf = (iso) => {
  const [y, m, d] = String(iso).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};
const isIso = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
const addDays = (date, days) => {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
};
const addMonths = (date, months) => {
  const next = new Date(date.getFullYear(), date.getMonth() + months, 1);
  const last = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
  next.setDate(Math.min(date.getDate(), last));
  return next;
};
const display = (iso) => dateOf(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

/**
 * The one date picker of the app (styles: styles/components/date-picker.css). It replaces the browser's date input,
 * whose calendar is drawn by the browser and cannot follow the colour scheme. A trigger with the same look as the other
 * controls shows the chosen date ("Nov 24, 2026"); the calendar opens under it: month and year with arrows, the days
 * (selected day olive, today ringed, days outside min / max faded), Today and Clear. Arrow keys move by a day or a week,
 * Page Up / Page Down by a month, Enter chooses, Escape closes.
 *
 *  value      'YYYY-MM-DD' or ''
 *  onChange   (iso) => void   ('' when cleared)
 *  min, max   'YYYY-MM-DD' limits (optional)
 *  clearable  shows Clear while a date is chosen (default true)
 *  closeOnClick  close on an outside click once it is complete, not on mouse down: for a calendar that takes up room,
 *                where closing early would move what is being clicked (default false)
 *  placeholder, disabled, id, className, ariaLabel
 */
export default function DatePicker({
  value = '',
  onChange,
  min,
  max,
  clearable = true,
  placeholder = 'Select date',
  disabled = false,
  id,
  className = '',
  ariaLabel,
  closeOnClick = false,
}) {
  const autoId = useId();
  const popupId = `${id || autoId}-calendar`;
  const rootRef = useRef(null);
  const popupRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  // The day that has the keyboard focus; its month is the month on show.
  const [focusDate, setFocusDate] = useState(() => (isIso(value) ? dateOf(value) : new Date()));

  const today = useMemo(() => isoOf(new Date()), []);
  const disabledDay = useCallback((iso) => Boolean((min && iso < min) || (max && iso > max)), [min, max]);

  const close = useCallback(() => setOpen(false), []);

  const openCalendar = () => {
    if (disabled) return;
    setFocusDate(isIso(value) ? dateOf(value) : new Date());
    const box = rootRef.current?.getBoundingClientRect();
    setAlignRight(Boolean(box && box.left + POPUP_WIDTH > window.innerWidth - 8));
    setOpen(true);
  };

  const choose = (iso) => {
    if (disabledDay(iso)) return;
    onChange?.(iso);
    close();
    rootRef.current?.querySelector('.date-picker__trigger')?.focus();
  };

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) close();
    };
    const event = closeOnClick ? 'click' : 'mousedown';
    document.addEventListener(event, onDown);
    return () => document.removeEventListener(event, onDown);
  }, [open, close, closeOnClick]);

  // Move the focus to the focused day whenever it changes (and when the calendar opens).
  const focusIso = isoOf(focusDate);
  useEffect(() => {
    if (open) popupRef.current?.querySelector(`[data-date="${focusIso}"]`)?.focus();
  }, [open, focusIso]);

  const days = useMemo(() => {
    const first = new Date(focusDate.getFullYear(), focusDate.getMonth(), 1);
    const lead = (first.getDay() - WEEK_START + 7) % 7;
    const start = addDays(first, -lead);
    return Array.from({ length: 42 }, (_, i) => addDays(start, i));
  }, [focusDate]);

  const onKeyDown = (event) => {
    if (!open) return;
    const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      rootRef.current?.querySelector('.date-picker__trigger')?.focus();
    } else if (moves[event.key] !== undefined) {
      event.preventDefault();
      setFocusDate((current) => addDays(current, moves[event.key]));
    } else if (event.key === 'PageUp' || event.key === 'PageDown') {
      event.preventDefault();
      setFocusDate((current) => addMonths(current, event.key === 'PageUp' ? -1 : 1));
    }
  };

  const hasValue = isIso(value);

  return (
    <div className={`date-picker${open ? ' is-open' : ''}${className ? ` ${className}` : ''}`} ref={rootRef} onKeyDown={onKeyDown}>
      <button
        type="button"
        id={id}
        className="date-picker__trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? popupId : undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (open ? close() : openCalendar())}
      >
        <span className={`date-picker__value${hasValue ? '' : ' is-placeholder'}`}>{hasValue ? display(value) : placeholder}</span>
        <svg className="date-picker__icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <path d="M16 2v4M8 2v4M3 10h18" />
        </svg>
      </button>

      {open && (
        <div
          className={`date-picker__popup${alignRight ? ' is-right' : ''}`}
          id={popupId}
          role="dialog"
          aria-label="Choose a date"
          ref={popupRef}
        >
          <div className="date-picker__head">
            <button type="button" className="date-picker__nav" aria-label="Previous month" onClick={() => setFocusDate((d) => addMonths(d, -1))}>
              ‹
            </button>
            <span className="date-picker__month" aria-live="polite">
              {focusDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
            </span>
            <button type="button" className="date-picker__nav" aria-label="Next month" onClick={() => setFocusDate((d) => addMonths(d, 1))}>
              ›
            </button>
          </div>

          <div className="date-picker__grid" role="grid">
            {WEEKDAYS.map((day) => (
              <span key={day} className="date-picker__weekday" role="columnheader">{day}</span>
            ))}
            {days.map((date) => {
              const iso = isoOf(date);
              const outside = date.getMonth() !== focusDate.getMonth();
              const isSelected = hasValue && iso === value;
              const isFocus = iso === focusIso;
              return (
                <button
                  type="button"
                  key={iso}
                  data-date={iso}
                  tabIndex={isFocus ? 0 : -1}
                  disabled={disabledDay(iso)}
                  aria-label={date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
                  aria-pressed={isSelected}
                  className={`date-picker__day${outside ? ' is-outside' : ''}${isSelected ? ' is-selected' : ''}${iso === today ? ' is-today' : ''}`}
                  onClick={() => choose(iso)}
                >
                  {date.getDate()}
                </button>
              );
            })}
          </div>

          <div className="date-picker__foot">
            <button type="button" className="date-picker__link" disabled={disabledDay(today)} onClick={() => choose(today)}>
              Today
            </button>
            {clearable && hasValue && (
              <button type="button" className="date-picker__link" onClick={() => { onChange?.(''); close(); rootRef.current?.querySelector('.date-picker__trigger')?.focus(); }}>
                Clear
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
