import React from 'react';
import { useAuth } from '../../hooks/useAuth';
import AdvisingStudentDashboard from './AdvisingStudentDashboard';

export default function StudentDashboard() {
  const { user } = useAuth();

  if (user?.studentType?.toUpperCase() === 'ADVISING') {
    return <AdvisingStudentDashboard />;
  }

  return (
    <div className="page-container" style={{ padding: '2rem' }}>
      <h2 style={{ marginBottom: '1rem', color: '#1e3a8a' }}>Student Dashboard</h2>
      <p style={{ color: '#64748b', marginBottom: '2rem' }}>Welcome to your student dashboard.</p>
    </div>
  );
}
