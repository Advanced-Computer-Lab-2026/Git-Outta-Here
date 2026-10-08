import React from 'react';

export function ProfileView({ title, fields }) {

  const visibleFields = fields.filter(
    ({ value }) => value !== null && value !== undefined && value !== ''
  );

  return (
    <div style={{ padding: '2rem', maxWidth: '800px' }}>
      <h2 style={{ marginBottom: '1.5rem', color: '#1e3a8a' }}>{title}</h2>
      <dl
        style={{
          display: 'grid',
          gridTemplateColumns: '220px 1fr',
          rowGap: '0.85rem',
          columnGap: '1rem',
          background: '#fff',
          padding: '1.5rem',
          borderRadius: '8px',
          border: '1px solid #e2e8f0',
        }}
      >
        {fields.map(({ label, value }) => (
          <React.Fragment key={label}>
            <dt style={{ color: '#64748b', fontWeight: 600 }}>{label}</dt>
            <dd style={{ margin: 0, color: '#0f172a' }}>
              {value === null || value === undefined || value === '' ? '—' : String(value)}
            </dd>
          </React.Fragment>
        ))}
      </dl>
    </div>
  );
}