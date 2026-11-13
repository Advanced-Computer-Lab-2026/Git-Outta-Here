import React from 'react';
import { Link } from 'react-router-dom';

export default function AdvisingStudentDashboard() {
  return (
    <div className="page-container" style={{ padding: '2rem', fontFamily: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' }}>
      <h2 style={{ marginBottom: '0.5rem', color: '#171717', fontSize: 'var(--page-title-size, clamp(24px, 2.5vw, 30px))', fontWeight: 650, letterSpacing: '-0.04em', lineHeight: 1.15 }}>
        Student Advising Dashboard
      </h2>
      <p style={{ color: '#737373', fontSize: '15px', marginBottom: '2rem' }}>
        Welcome to your student advising dashboard view.
      </p>

      <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
        <Link
          to="/student/preferences"
          style={{
            padding: '10px 22px',
            background: '#f4e7a1',
            color: '#171717',
            textDecoration: 'none',
            borderRadius: '12px',
            fontWeight: 600,
            fontSize: 13,
            border: '1px solid #e8e6e0',
            boxShadow: '0 3px 8px rgba(24, 24, 24, 0.06)',
            display: 'inline-flex',
            alignItems: 'center',
          }}
        >
          Submit Scheduling Preferences
        </Link>
      </div>
    </div>
  );
}
