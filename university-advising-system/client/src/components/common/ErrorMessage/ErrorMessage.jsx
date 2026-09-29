import React from 'react';

export default function ErrorMessage({ message }) {
  if (!message) return null;
  return (
    <div style={{ padding: '0.75rem 1rem', background: '#fee2e2', border: '1px solid #fecaca', color: '#b91c1c', borderRadius: '6px', fontSize: '0.9rem', margin: '0.5rem 0' }}>
      <strong>Error:</strong> {message}
    </div>
  );
}
