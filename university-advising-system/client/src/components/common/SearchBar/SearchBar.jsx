import React from 'react';

export default function SearchBar({ value, onChange, placeholder = 'Search...', id }) {
  return (
    <div style={{ position: 'relative', width: '100%', maxWidth: '360px' }}>
      <input
        id={id}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        style={{
          width: '100%',
          padding: '0.55rem 1rem',
          borderRadius: '6px',
          border: '1px solid #cbd5e1',
          outline: 'none',
          fontSize: '0.9rem'
        }}
      />
    </div>
  );
}
