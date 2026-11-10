import React from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../../hooks/useAuth';
import gucLogo from '../../../assets/images/guc.png';

const ADMIN_YELLOW = '#f4e7a1';
const BORDER = '#e8e6e0';
const CARD_SHADOW = '0 8px 28px rgba(24, 24, 24, 0.045)';
const FONT = 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

const cardStyle = {
  background: '#FFFFFF',
  border: `1px solid ${BORDER}`,
  boxShadow: CARD_SHADOW,
  borderRadius: 20,
};

function PillButton({ children, onClick, color = ADMIN_YELLOW, width = 'auto' }) {
  return (
    <button
      onClick={onClick}
      style={{
        background: color,
        border: `1px solid ${BORDER}`,
        borderRadius: 12,
        padding: '9px 24px',
        fontFamily: FONT,
        fontWeight: 600,
        fontSize: 13,
        color: '#171717',
        cursor: 'pointer',
        boxShadow: '0 3px 8px rgba(24, 24, 24, 0.06)',
        width,
        transition: 'background 0.15s ease, transform 0.15s ease',
      }}
    >
      {children}
    </button>
  );
}

function NavItem({ item }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { pathname } = location;

  const to = item.to;
  const label = item.label;
  const match = item.match || [to];

  const active = match.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  return (
    <button
      onClick={() => navigate(to)}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '10px 14px',
        marginLeft: 10,
        marginRight: 10,
        background: active ? ADMIN_YELLOW : 'transparent',
        border: 'none',
        borderRadius: 12,
        cursor: 'pointer',
        textAlign: 'left',
        fontFamily: FONT,
        fontWeight: active ? 650 : 500,
        fontSize: 13,
        letterSpacing: '-0.01em',
        color: active ? '#171717' : '#4d4d4d',
        transition: 'background 0.15s ease, color 0.15s ease',
      }}
      onMouseEnter={(e) => {
        if (!active) {
          e.currentTarget.style.background = '#f7f6f1';
          e.currentTarget.style.color = '#171717';
        }
      }}
      onMouseLeave={(e) => {
        if (!active) {
          e.currentTarget.style.background = 'transparent';
          e.currentTarget.style.color = '#4d4d4d';
        }
      }}
    >
      <span
        style={{
          width: 7,
          height: 7,
          borderRadius: '50%',
          border: '1px solid currentColor',
          background: active ? '#171717' : 'transparent',
          flexShrink: 0,
        }}
      />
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
      {
        to: '/student/finances',
        label: 'Financials',
        match: ['/student/finances', '/student/requests', '/student/wallet'],
      },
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
    <aside style={{ ...cardStyle, width: 236, minHeight: 630, padding: '24px 0 20px', display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
      <img src={gucLogo} alt="GUC" style={{ width: 80, height: 70, alignSelf: 'center', objectFit: 'contain' }} />

      <nav style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 24, flex: 1 }}>
        {links.map((item) => (
          <NavItem key={item.to} item={item} />
        ))}
      </nav>

      <div style={{ alignSelf: 'center', marginTop: 'auto', paddingTop: '20px' }}>
        <PillButton color={ADMIN_YELLOW} onClick={handleLogout}>Logout</PillButton>
      </div>
    </aside>
  );
}
