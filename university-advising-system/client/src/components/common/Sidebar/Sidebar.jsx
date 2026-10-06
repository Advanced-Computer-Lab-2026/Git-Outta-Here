import React from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../../hooks/useAuth';

export default function Sidebar() {
  const { user } = useAuth();
  const role = user?.role || 'student';

  const menuConfig = {
    student: [
      { to: '/student/dashboard', label: 'Dashboard' },
      { to: '/student/profile', label: 'My Profile' },
      { to: '/student/notifications', label: 'Notifications' },
      { to: '/student/courses', label: 'Course Catalog' },
      { to: '/student/schedule', label: 'My Schedule' },
      { to: '/student/transcript', label: 'Transcript' },
      { to: '/student/graduation', label: 'Graduation Plan' },
      { to: '/student/requests', label: 'Requests' },
      { to: '/student/wallet', label: 'Wallet & Fees' },
    ],
    advisor: [
      { to: '/advisor/dashboard', label: 'Dashboard' },
      { to: '/advisor/profile', label: 'My Profile' },
      { to: '/advisor/notifications', label: 'Notifications' },
      { to: '/advisor/students', label: 'Advisees' },
      { to: '/advisor/schedule-builder', label: 'Schedule Builder' },
      { to: '/advisor/requests', label: 'Requests Queue' },
      { to: '/advisor/graduation-plans', label: 'Graduation Plans' },
    ],
    coordinator: [
      { to: '/coordinator/dashboard', label: 'Dashboard' },
      { to: '/coordinator/profile', label: 'My Profile' },
      { to: '/coordinator/notifications', label: 'Notifications' },
      { to: '/coordinator/students', label: 'Students' },
      { to: '/coordinator/advisors', label: 'Advisors' },
      { to: '/coordinator/requests', label: 'Escalated Requests' },
      { to: '/coordinator/financials', label: 'Financial Records' },
      { to: '/coordinator/activity', label: 'Activity Logs' },
    ],
    administrator: [
      { to: '/admin/dashboard', label: 'Dashboard' },
      { to: '/admin/profile', label: 'My Profile' },
      { to: '/admin/notifications', label: 'Notifications' },
      { to: '/admin/students', label: 'Students' },
      { to: '/admin/users', label: 'User Directory' },
      { to: '/admin/terms', label: 'Academic Terms' },
      { to: '/admin/courses', label: 'Course Master' },
      { to: '/admin/offerings', label: 'Offerings' },
      { to: '/admin/import', label: 'Import Courses' },
    ]
  };

  const links = menuConfig[role] || menuConfig.student;

  return (
    <aside style={{ width: '240px', background: '#0f172a', color: '#fff', minHeight: '100vh', padding: '1.5rem 1rem' }}>
      <div style={{ textTransform: 'uppercase', fontSize: '0.75rem', letterSpacing: '1px', marginBottom: '1.5rem', color: '#94a3b8' }}>
        {role} Navigation
      </div>
      <nav style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {links.map(l => (
          <NavLink
            key={l.to}
            to={l.to}
            style={({ isActive }) => ({
              padding: '0.6rem 0.8rem',
              borderRadius: '6px',
              color: isActive ? '#fff' : '#cbd5e1',
              background: isActive ? '#1e3a8a' : 'transparent',
              textDecoration: 'none'
            })}
          >
            {l.label}
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}
