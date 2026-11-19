import React from 'react';

export default function ErrorMessage({ message, style, className = '' }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className={`admin-alert-error ${className}`.trim()}
      style={{
        padding: '14px 18px',
        background: '#fff8f8',
        border: '1px solid #f1caca',
        color: '#a12c2c',
        borderRadius: '12px',
        fontSize: '14px',
        lineHeight: '1.5',
        margin: '12px 0',
        whiteSpace: 'pre-line',
        ...style,
      }}
    >
      {message}
    </div>
  );
}
