import React from 'react';

export default function Filter({ options = [], selected, onChange, label = 'Filter', className = '' }) {
  return (
    <div className={className} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
      {label && <span style={{ fontSize: '0.85rem', color: '#64748b' }}>{label}:</span>}
      <select
        value={selected}
        onChange={(e) => onChange(e.target.value)}
        style={{ padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#fff' }}
      >
        {options.map(opt => (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        ))}
      </select>
    </div>
  );
}
