import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';

import gucLogo from '../../assets/images/guc.png';
import dashboardIcon from '../../assets/icons/Dashboard.png';
import advisorIcon from '../../assets/icons/Advisor.png';
import studentIcon from '../../assets/icons/Student.png';
import scheduleIcon from '../../assets/icons/Schedule.png';
import profileIcon from '../../assets/icons/Profile.png';

const YELLOW = '#FFCB05';
const BORDER = '#D9D9D9';
const CARD_SHADOW = '0px 4px 4px 4px rgba(0, 0, 0, 0.25)';
const FONT = "'Kantumruy Pro', system-ui, sans-serif";

export const cardStyle = {
  background: '#FFFFFF',
  border: `1px solid ${BORDER}`,
  boxShadow: CARD_SHADOW,
  borderRadius: '20px',
};

export const adminPageBackground = {
  background: `
    radial-gradient(120% 90% at 0% 100%, ${YELLOW} 0%, rgba(255,203,5,0) 55%),
    radial-gradient(100% 90% at 0% 100%, rgba(255,255,255,0) 20%, #FFFFFF 100%)
  `,
};

function PillButton({ color, children, width = 100, ...rest }) {
  return (
    <button
      {...rest}
      style={{
        width,
        height: 30,
        borderRadius: '50px',
        border: 'none',
        cursor: 'pointer',
        background: color,
        color: '#FFFFFF',
        fontFamily: FONT,
        fontWeight: 500,
        fontSize: 16,
        boxShadow: '0px 5px 2px rgba(0, 0, 0, 0.25)',
      }}
    >
      {children}
    </button>
  );
}

const SIDEBAR_LINKS = [
  { to: '/admin/dashboard', label: 'Dashboard', icon: dashboardIcon },
  { to: '/admin/students', label: 'Students', icon: studentIcon },
  { to: '/admin/terms', label: 'Academic Terms', icon: scheduleIcon, matchPrefixes: ['/admin/academic-terms'] },
  { to: '/admin/courses', label: 'Courses', icon: advisorIcon },
  { to: '/admin/offerings', label: 'Course Offerings', icon: scheduleIcon, matchPrefixes: ['/offerings'] },
  { to: '/admin/users', label: 'User Accounts', icon: profileIcon, matchPrefixes: ['/admin/user-accounts'] },
  { to: '/admin/profile', label: 'Account Details', icon: profileIcon },
];

function NavItem({ to, label, icon, matchPrefixes = [] }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const active =
    pathname === to ||
    pathname.startsWith(`${to}/`) ||
    matchPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));

  return (
    <button
      onClick={() => navigate(to)}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '8px',
        marginLeft: 16,
        background: 'transparent',
        border: 'none',
        borderRadius: 8,
        cursor: 'pointer',
        textAlign: 'left',
        fontFamily: FONT,
        fontWeight: 500,
        fontSize: 10,
        letterSpacing: '0.01em',
        textTransform: 'uppercase',
        color: '#000000',
        opacity: active ? 1 : 0.75,
      }}
    >
      <img src={icon} alt="" style={{ width: 24, height: 24 }} />
      {label}
    </button>
  );
}

export default function AdminSidebar() {
  const { logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <aside
      style={{
        ...cardStyle,
        width: 224,
        minHeight: 630,
        padding: '16px 0',
        display: 'flex',
        flexDirection: 'column',
        flexShrink: 0,
      }}
    >
      <img
        src={gucLogo}
        alt="GUC"
        style={{ width: 94.47, height: 100, alignSelf: 'center', objectFit: 'contain' }}
      />

      <nav style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 24, flex: 1 }}>
        {SIDEBAR_LINKS.map((link) => (
          <NavItem key={link.to} {...link} />
        ))}
      </nav>

      <div style={{ alignSelf: 'center' }}>
        <PillButton color={YELLOW} onClick={handleLogout}>
          Logout
        </PillButton>
      </div>
    </aside>
  );
}
