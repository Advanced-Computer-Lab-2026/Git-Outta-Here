import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import '../../../styles/components/date-picker.css';
import '../../../styles/components/time-picker.css';

const POPUP_WIDTH = 232;
const pad = (n) => String(n).padStart(2, '0');
const range = (length, from = 0) => Array.from({ length }, (_, i) => from + i);

const COLUMNS = [
  { key: 'hour', label: 'Hour', values: [12, ...range(11, 1)], text: pad },
  { key: 'minute', label: 'Minute', values: range(60), text: pad },
  { key: 'period', label: 'AM or PM', values: ['AM', 'PM'], text: (value) => value },
];

/** 'HH:mm' (24 hours) to the three columns, or null when empty. */
function partsOf(value) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value || ''));
  if (!match) return null;
  const hours = Number(match[1]);
  return { hour: hours % 12 || 12, minute: Number(match[2]), period: hours < 12 ? 'AM' : 'PM' };
}

const valueOf = ({ hour, minute, period }) => `${pad((hour % 12) + (period === 'PM' ? 12 : 0))}:${pad(minute)}`;
const display = ({ hour, minute, period }) => `${hour}:${pad(minute)} ${period}`;
// What the columns start from when one of them is chosen in an empty field.
const START = { hour: 9, minute: 0, period: 'AM' };

/**
 * The time picker of the app (styles: styles/components/time-picker.css on top of the date picker's). It replaces the
 * browser's time input, whose list is drawn by the browser and cannot follow the colour scheme. The trigger shows the
 * time ("2:30 PM"); the popup has an hour, a minute and an AM / PM column, the chosen values olive. A choice applies at
 * once. Up / Down change the value of a column, Left / Right move between columns, Enter or Escape close.
 *
 *  value     'HH:mm' (24 hours) or ''
 *  onChange  (value) => void   ('' when cleared)
 *  clearable  shows Clear in the popup (default true)
 *  placeholder, disabled, id, ariaLabel
 */
export default function TimePicker({ value = '', onChange, clearable = true, placeholder = 'Select time', disabled = false, id, ariaLabel }) {
  const autoId = useId();
  const popupId = `${id || autoId}-time`;
  const rootRef = useRef(null);
  const popupRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  const parts = partsOf(value);

  const close = useCallback(() => setOpen(false), []);
  const finish = () => {
    close();
    rootRef.current?.querySelector('.date-picker__trigger')?.focus();
  };

  const openList = () => {
    if (disabled) return;
    const box = rootRef.current?.getBoundingClientRect();
    setAlignRight(Boolean(box && box.left + POPUP_WIDTH > window.innerWidth - 8));
    setOpen(true);
  };

  const choose = (key, next) => onChange?.(valueOf({ ...(parts || START), [key]: next }));

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) close();
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open, close]);

  // On opening, each column shows its chosen value in the middle and the hour column takes the focus. Only the columns
  // scroll, never the page or dialog around them.
  useEffect(() => {
    if (!open) return;
    popupRef.current?.querySelectorAll('.time-picker__column').forEach((column) => {
      const current = column.querySelector('[tabindex="0"]');
      if (current) column.scrollTop = current.offsetTop - (column.clientHeight - current.offsetHeight) / 2;
    });
    popupRef.current?.querySelector('[tabindex="0"]')?.focus({ preventScroll: true });
  }, [open]);

  const onKeyDown = (event) => {
    if (!open) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      finish();
      return;
    }
    const column = event.target.closest?.('.time-picker__column');
    if (!column) return;
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    const side = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (step) {
      event.preventDefault();
      const options = [...column.children];
      const next = options[(options.indexOf(event.target) + step + options.length) % options.length];
      next.focus();
      next.click();
    } else if (side) {
      event.preventDefault();
      const columns = [...popupRef.current.querySelectorAll('.time-picker__column')];
      columns[columns.indexOf(column) + side]?.querySelector('[tabindex="0"]')?.focus();
    }
  };

  return (
    <div className={`date-picker time-picker${open ? ' is-open' : ''}`} ref={rootRef} onKeyDown={onKeyDown}>
      <button
        type="button"
        id={id}
        className="date-picker__trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? popupId : undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (open ? close() : openList())}
      >
        <span className={`date-picker__value${parts ? '' : ' is-placeholder'}`}>{parts ? display(parts) : placeholder}</span>
        <svg className="date-picker__icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      </button>

      {open && (
        <div className={`date-picker__popup time-picker__popup${alignRight ? ' is-right' : ''}`} id={popupId} role="dialog" aria-label="Choose a time" ref={popupRef}>
          <div className="time-picker__columns">
            {COLUMNS.map(({ key, label, values, text }) => (
              <div key={key} className="time-picker__column" role="listbox" aria-label={label}>
                {values.map((item, index) => {
                  const selected = parts?.[key] === item;
                  const tabbable = parts ? selected : (START[key] === item || (index === 0 && !values.includes(START[key])));
                  return (
                    <button
                      type="button"
                      key={item}
                      role="option"
                      aria-selected={selected}
                      tabIndex={tabbable ? 0 : -1}
                      className={`time-picker__option${selected ? ' is-selected' : ''}`}
                      onClick={() => choose(key, item)}
                    >
                      {text(item)}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          <div className="date-picker__foot">
            {clearable && <button type="button" className="date-picker__link" disabled={!parts} onClick={() => { onChange?.(''); finish(); }}>Clear</button>}
            <button type="button" className="date-picker__link time-picker__done" onClick={finish}>Done</button>
          </div>
        </div>
      )}
    </div>
  );
}
