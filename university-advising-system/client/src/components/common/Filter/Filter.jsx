import React from 'react';
import '../../../styles/components/select-filter.css';

export default function Filter({ options = [], selected, onChange, label = 'Filter', className = '' }) {
  return (
    <div className={`select-filter ${className}`.trim()}>
      {label && <span className="select-filter__label">{label}:</span>}
      <select
        className="select-filter__control"
        value={selected}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        ))}
      </select>
    </div>
  );
}
