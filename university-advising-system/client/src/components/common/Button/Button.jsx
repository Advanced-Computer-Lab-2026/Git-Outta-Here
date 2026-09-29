import React from 'react';

export default function Button({ children, variant = 'primary', size = 'md', onClick, disabled, type = 'button' }) {
  const styles = {
    primary: { background: '#1d4ed8', color: '#fff', border: 'none' },
    secondary: { background: '#f1f5f9', color: '#0f172a', border: '1px solid #cbd5e1' },
    danger: { background: '#dc2626', color: '#fff', border: 'none' },
    outline: { background: 'transparent', color: '#1d4ed8', border: '1px solid #1d4ed8' }
  };
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      style={{
        padding: size === 'sm' ? '0.35rem 0.75rem' : '0.6rem 1.2rem',
        borderRadius: '6px',
        fontWeight: '500',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.6 : 1,
        ...styles[variant]
      }}
    >
      {children}
    </button>
  );
}
