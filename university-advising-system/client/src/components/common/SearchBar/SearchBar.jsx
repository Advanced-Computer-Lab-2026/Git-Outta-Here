import React from 'react';
import '../../../styles/components/search-field.css';

export default function SearchBar({ value, onChange, placeholder = 'Search...', id }) {
  return (
    <div className="search-field">
      <input
        id={id}
        type="text"
        className="search-field__input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
    </div>
  );
}
