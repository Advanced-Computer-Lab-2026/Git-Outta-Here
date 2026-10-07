import React from 'react';
import { Link } from 'react-router-dom';

export default function StudentDashboard() {
  return (
    <div className="page-container" style={{ padding: '2rem' }}>
      <h2 style={{ marginBottom: '1rem', color: '#1e3a8a' }}>Student Advising Dashboard</h2>
      <p style={{ color: '#64748b', marginBottom: '2rem' }}>Welcome to your student advising dashboard view.</p>
      
      <div style={{ display: 'flex', gap: '1rem' }}>
        <Link 
          to="/student/preferences" 
          style={{ padding: '0.75rem 1.5rem', background: '#ffcb05', color: '#000', textDecoration: 'none', borderRadius: '4px', fontWeight: 'bold', border: '2px solid #000', boxShadow: '2px 2px 0px #000' }}
        >
          Submit Scheduling Preferences
        </Link>
      </div>
    </div>
  );
}
