import React from 'react';

export function ProfileView({ title, fields, className = '' }) {

  const visibleFields = fields.filter(
    ({ value }) => value !== null && value !== undefined && value !== ''
  );

  return (
    <div className={`profile-view ${className}`.trim()} style={{ padding: '2rem', maxWidth: '800px' }}>
      <h2 className="profile-view__title" style={{ marginBottom: '1.5rem', color: '#1e3a8a' }}>{title}</h2>
      <dl
        className="profile-view__fields"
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
            <dt className="profile-view__label" style={{ color: '#64748b', fontWeight: 600 }}>{label}</dt>
            <dd className="profile-view__value" style={{ margin: 0, color: '#0f172a' }}>
              {value === null || value === undefined || value === '' ? '—' : String(value)}
            </dd>
          </React.Fragment>
        ))}
      </dl>
    </div>
  );
}