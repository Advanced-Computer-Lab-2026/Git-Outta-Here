import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import '../../../styles/components/dropdown.css';

// Lists longer than this get a search box and the option count, like the course picker of the offering form.
const SEARCH_FROM = 6;

/**
 * The one dropdown of the app (styles: styles/components/dropdown.css). It replaces the browser's own select, whose
 * list is plain white and blue and does not react to typing. A trigger shows the chosen option; the menu holds, for a
 * long list, a search box and the number of options ("12 courses in catalogue (3 matching)"), then the options. Typing
 * on the closed trigger opens the menu and starts the search (or jumps to the option that starts with the letter in a
 * short list). Arrow keys move, Enter chooses, Escape closes.
 *
 *  options       [{ value, label, disabled? }] (a disabled option is shown faded and cannot be chosen)
 *  value         the chosen value ('' when nothing is chosen)
 *  onChange      (value) => void
 *  placeholder   shown when nothing is chosen
 *  searchable    true | false | 'auto' (search box when the list is longer than 6; default)
 *  noun          what the options are, for the count ("courses in catalogue"); default "options"
 *  clearable     adds "Clear selection" while a value is chosen (onChange('') is called)
 *  disabled, id, className, ariaLabel
 */
export default function Dropdown({
  options = [],
  value = '',
  onChange,
  placeholder = 'Select…',
  searchable = 'auto',
  noun = 'options',
  clearable = false,
  disabled = false,
  id,
  className = '',
  ariaLabel,
}) {
  const autoId = useId();
  const listId = `${id || autoId}-list`;
  const rootRef = useRef(null);
  const searchRef = useRef(null);
  const listRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(-1);

  const hasSearch = searchable === true || (searchable === 'auto' && options.length > SEARCH_FROM);
  const chosen = options.find((option) => String(option.value) === String(value));

  const shown = useMemo(() => {
    const term = query.trim().toLowerCase();
    return term ? options.filter((option) => String(option.label).toLowerCase().includes(term)) : options;
  }, [options, query]);

  const close = useCallback(() => {
    setOpen(false);
    setQuery('');
    setActive(-1);
  }, []);

  const choose = (nextValue) => {
    onChange?.(nextValue);
    close();
  };

  const openMenu = (seed = '') => {
    if (disabled) return;
    setOpen(true);
    setQuery(hasSearch ? seed : '');
    const start = options.findIndex((option) => String(option.value) === String(value));
    setActive(start);
  };

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) close();
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open, close]);

  useEffect(() => {
    if (open && hasSearch) searchRef.current?.focus();
  }, [open, hasSearch]);

  // Keep the active option in view.
  useEffect(() => {
    if (!open || active < 0) return;
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  const onKeyDown = (event) => {
    if (disabled) return;
    if (event.key === 'Escape') {
      if (open) {
        event.preventDefault();
        close();
        rootRef.current?.querySelector('.dropdown__trigger')?.focus();
      }
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        openMenu();
        return;
      }
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((index) => Math.min(shown.length - 1, Math.max(0, index + step)));
      return;
    }
    if (event.key === 'Enter' && open && active >= 0 && shown[active] && !shown[active].disabled) {
      event.preventDefault();
      choose(shown[active].value);
      rootRef.current?.querySelector('.dropdown__trigger')?.focus();
    }
  };

  // Typing on the closed trigger: search a long list, or jump to the option that starts with the letter in a short one.
  const onTriggerKeyDown = (event) => {
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && event.key !== ' ') {
      event.preventDefault();
      if (hasSearch) {
        openMenu(event.key);
      } else {
        const letter = event.key.toLowerCase();
        const index = options.findIndex((option) => String(option.label).toLowerCase().startsWith(letter));
        if (!open) openMenu();
        if (index >= 0) setActive(index);
      }
    }
  };

  return (
    <div className={`dropdown${open ? ' is-open' : ''}${className ? ` ${className}` : ''}`} ref={rootRef} onKeyDown={onKeyDown}>
      <button
        type="button"
        id={id}
        className="dropdown__trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (open ? close() : openMenu())}
        onKeyDown={onTriggerKeyDown}
      >
        <span className={`dropdown__value${chosen ? '' : ' is-placeholder'}`}>{chosen ? chosen.label : placeholder}</span>
      </button>

      {open && (
        <div className="dropdown__menu">
          {hasSearch && (
            <>
              <div className="dropdown__search">
                <input
                  ref={searchRef}
                  type="search"
                  aria-label={`Search ${noun}`}
                  placeholder="Search…"
                  value={query}
                  autoComplete="off"
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setActive(0);
                  }}
                />
              </div>
              <div className="dropdown__count">
                {options.length} {noun}{query.trim() ? ` (${shown.length} matching)` : ''}
              </div>
            </>
          )}
          {clearable && chosen && (
            <button type="button" className="dropdown__clear" onClick={() => choose('')}>
              Clear selection
            </button>
          )}
          <div className="dropdown__options" role="listbox" id={listId} ref={listRef}>
            {shown.map((option, index) => (
              <button
                type="button"
                role="option"
                key={option.value}
                data-index={index}
                aria-selected={String(option.value) === String(value)}
                aria-disabled={option.disabled || undefined}
                disabled={option.disabled}
                className={`dropdown__option${String(option.value) === String(value) ? ' is-selected' : ''}${index === active ? ' is-active' : ''}`}
                onMouseEnter={() => setActive(index)}
                onClick={() => choose(option.value)}
              >
                {option.label}
              </button>
            ))}
            {shown.length === 0 && <p className="dropdown__empty">No {noun} match &quot;{query}&quot;.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
