import React, { useEffect, useRef, useState } from 'react';
import { FilterIcon } from '../Icons/Icons';

// Groups with more options than this get a search box and a "Show all" toggle, instead of a long scroll.
const PREVIEW_COUNT = 6;

function FilterGroup({ group, selected, onToggle, defaultOpen }) {
  const [open, setOpen] = useState(defaultOpen);
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);

  const isLong = group.options.length > PREVIEW_COUNT;
  const trimmedQuery = query.trim().toLowerCase();
  const matches = trimmedQuery
    ? group.options.filter((opt) => opt.label.toLowerCase().includes(trimmedQuery))
    : group.options;
  const visible = isLong && !showAll && !trimmedQuery ? matches.slice(0, PREVIEW_COUNT) : matches;

  return (
    <section className="drawer-group">
      <button
        type="button"
        className="drawer-group__toggle"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="drawer-group__label">{group.label}</span>
        {selected.length > 0 && <span className="drawer-group__count">{selected.length}</span>}
        <span className="drawer-group__state" aria-hidden="true">{open ? '−' : '+'}</span>
      </button>

      {open && (
        <div className="drawer-group__body">
          {isLong && (
            <input
              type="search"
              className="drawer-group__search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={`Search ${group.label.toLowerCase()}`}
              aria-label={`Search ${group.label}`}
            />
          )}

          <div className="drawer-group__options">
            {visible.length === 0 ? (
              <span className="drawer-group__empty">No matches</span>
            ) : (
              visible.map((opt) => {
                const checked = selected.includes(opt.value);
                return (
                  <label key={opt.value} className={`drawer-option${checked ? ' is-selected' : ''}`}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggle(group.key, opt.value)}
                    />
                    <span>{opt.label}</span>
                  </label>
                );
              })
            )}
          </div>

          {isLong && !trimmedQuery && (
            <button type="button" className="drawer-group__more" onClick={() => setShowAll((value) => !value)}>
              {showAll ? 'Show fewer' : `Show all (${group.options.length})`}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/**
 * Button that opens the filter drawer. Shows how many filters are applied.
 */
export function FilterTrigger({ count, onClick }) {
  return (
    <button type="button" className="filter-trigger" onClick={onClick} aria-haspopup="dialog" aria-label="Filters" title="Filters">
      <FilterIcon />
      {count > 0 && <span className="filter-trigger__count">{count}</span>}
    </button>
  );
}

/**
 * Right-side filter panel. Opens over the page, so it takes no space in the table layout.
 * Changes are drafts until "Apply Filters" is pressed. Closing without applying discards them.
 * groups:   [{ key, label, options: [{ label, value }] }]
 * selected: { [groupKey]: [values] } (the draft)
 */
export default function FilterDrawer({
  isOpen,
  onClose,
  groups,
  selected,
  onToggle,
  onApply,
  onClear,
  canApply,
}) {
  const panelRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    panelRef.current?.focus();
    const handleKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const totalSelected = groups.reduce((sum, group) => sum + (selected[group.key] || []).length, 0);

  return (
    <div className="filter-drawer__backdrop" onMouseDown={onClose}>
      <aside
        ref={panelRef}
        className="filter-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Student filters"
        tabIndex={-1}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="filter-drawer__head">
          <div className="filter-drawer__title-row">
            <h3 className="filter-drawer__title">Filters</h3>
            <button type="button" className="filter-drawer__close" onClick={onClose} aria-label="Close filters">
              ×
            </button>
          </div>
          <p className="filter-drawer__summary">
            {totalSelected > 0 ? `${totalSelected} selected` : 'No filters selected'}
          </p>
        </header>

        <div className="filter-drawer__groups">
          {groups.map((group) => {
            const groupSelected = selected[group.key] || [];
            return (
              <FilterGroup
                key={group.key}
                group={group}
                selected={groupSelected}
                onToggle={onToggle}
                defaultOpen={groupSelected.length > 0}
              />
            );
          })}
        </div>

        <footer className="filter-drawer__actions">
          <button type="button" className="filter-drawer__clear" onClick={onClear}>
            Clear all
          </button>
          <button type="button" className="filter-drawer__apply" onClick={onApply} disabled={!canApply}>
            Apply Filters
          </button>
        </footer>
      </aside>
    </div>
  );
}
