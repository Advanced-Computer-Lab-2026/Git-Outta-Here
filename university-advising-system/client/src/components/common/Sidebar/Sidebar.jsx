import React from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../../hooks/useAuth';
import gucLogo from '../../../assets/images/guc.png'; // Make sure this path resolves correctly! 

const YELLOW = '#FFCB05';
const BORDER = '#D9D9D9';
const CARD_SHADOW = '0px 4px 4px 4px rgba(0, 0, 0, 0.25)';
const FONT = "'Kantumruy Pro', system-ui, sans-serif";

const cardStyle = {
  background: '#FFFFFF',
  border: `1px solid ${BORDER}`,
  boxShadow: CARD_SHADOW,
  borderRadius: 16,
};

function PillButton({ children, onClick, color, width = 'auto' }) {
  return (
    <button
      onClick={onClick}
      style={{
        background: color,
        border: `1px solid ${BORDER}`,
        borderRadius: 50,
        padding: '10px 24px',
        fontFamily: FONT,
        fontWeight: 500,
        fontSize: 16,
        color: '#000000',
        cursor: 'pointer',
        boxShadow: CARD_SHADOW,
        width,
      }}
    >
      {children}
    </button>
  );
}

function NavItem({ to, label }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const active = pathname === to;

  return (
    <button
      onClick={() => navigate(to)}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '12px 16px',
        marginLeft: 16,
        marginRight: 16,
        background: active ? '#f1f5f9' : 'transparent',
        border: 'none',
        borderRadius: 8,
        cursor: 'pointer',
        textAlign: 'left',
        fontFamily: FONT,
        fontWeight: 500,
        fontSize: 12,
        letterSpacing: '0.01em',
        textTransform: 'uppercase',
        color: active ? '#000000' : '#64748b',
        transition: 'background 0.2s',
      }}
    >
      {label}
    </button>
  );
}

export default function Sidebar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const role = user?.role ? user.role.toLowerCase() : 'student';

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const menuConfig = {
    student: [
      { to: '/student/dashboard', label: 'Dashboard' },
      { to: '/student/profile', label: 'My Profile' },
      { to: '/student/notifications', label: 'Notifications' },
      { to: '/student/courses', label: 'Course Catalog' },
      { to: '/student/schedule', label: 'My Schedule' },
      { to: '/student/calendar', label: 'Calendar Sync' },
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
      { to: '/advisor/requests/slot-changes', label: 'Slot Change Requests' },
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
      { to: '/coordinator/pending-work', label: 'Pending Work' },
      { to: '/coordinator/activity', label: 'Activity History' },
      { to: '/coordinator/extra-hours-financials', label: 'Extra Hours Financials' },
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
      { to: '/admin/activity', label: 'Activity History'},
      
    ]
  };

  const links = menuConfig[role] || menuConfig.student;

  return (
    <aside style={{ ...cardStyle, width: 224, minHeight: 630, padding: '24px 0', display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
      <img src={gucLogo} alt="GUC" style={{ width: 94.47, height: 100, alignSelf: 'center', objectFit: 'contain' }} />

      <nav style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 24, flex: 1 }}>
        {links.map(l => (
          <NavItem key={l.to} to={l.to} label={l.label} />
        ))}
      </nav>

      <div style={{ alignSelf: 'center', marginTop: '24px' }}>
        <PillButton color={YELLOW} onClick={handleLogout}>Logout</PillButton>
      </div>
    </aside>
  );
}
