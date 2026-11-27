import React from 'react';
import Dropdown from '../Dropdown/Dropdown';
import '../../../styles/components/select-filter.css';

// A labelled dropdown for a filter bar. Same props as before (options, selected, onChange(value), label, className);
// the list is the shared Dropdown, so it looks the same as every other dropdown of the app.
export default function Filter({ options = [], selected, onChange, label = 'Filter', className = '', noun = 'options' }) {
  return (
    <div className={`select-filter ${className}`.trim()}>
      {label && <span className="select-filter__label">{label}:</span>}
      <Dropdown options={options} value={selected} onChange={onChange} ariaLabel={label || undefined} noun={noun} />
    </div>
  );
}
