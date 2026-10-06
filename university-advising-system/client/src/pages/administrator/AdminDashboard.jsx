import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import adminService from '../../services/adminService';

import gucLogo from '../../assets/images/guc.png';
import dashboardIcon from '../../assets/icons/Dashboard.png';
import advisorIcon from '../../assets/icons/Advisor.png';
import studentIcon from '../../assets/icons/Student.png';
import scheduleIcon from '../../assets/icons/Schedule.png';
import profileIcon from '../../assets/icons/Profile.png';

/* ── Design tokens (same as the coordinator dashboard) ───────────────────── */
const YELLOW = '#FFCB05';
const GREY_70 = '#848A95';
const BORDER = '#D9D9D9';
const CARD_SHADOW = '0px 4px 4px 4px rgba(0, 0, 0, 0.25)';
const FONT = "'Kantumruy Pro', system-ui, sans-serif";

const pageBackground = {
  background: `
    radial-gradient(120% 90% at 0% 100%, ${YELLOW} 0%, rgba(255,203,5,0) 55%),
    radial-gradient(100% 90% at 0% 100%, rgba(255,255,255,0) 20%, #FFFFFF 100%)
  `,
};

const cardStyle = {
  background: '#FFFFFF',
  border: `1px solid ${BORDER}`,
  boxShadow: CARD_SHADOW,
  borderRadius: '20px',
};

/** Pill button. Width is adjustable because "View Offerings" needs more room than "Logout". */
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

/* ── Sidebar ─────────────────────────────────────────────────────────────── */

const SIDEBAR_LINKS = [
  { to: '/admin/dashboard', label: 'Dashboard', icon: dashboardIcon },
  { to: '/admin/students', label: 'Students', icon: studentIcon },
  { to: '/admin/academic-terms', label: 'Academic Terms', icon: scheduleIcon },
  { to: '/admin/courses', label: 'Courses', icon: advisorIcon },
  { to: '/admin/offerings', label: 'Course Offerings', icon: scheduleIcon },
  { to: '/admin/user-accounts', label: 'User Accounts', icon: profileIcon },
  { to: '/admin/profile', label: 'Account Details', icon: profileIcon },
];

function Sidebar() {
  const { logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <aside style={{ ...cardStyle, width: 224, height: 630, padding: '16px 0', display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
      <img src={gucLogo} alt="GUC" style={{ width: 94.47, height: 100, alignSelf: 'center', objectFit: 'contain' }} />

      <nav style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 24, flex: 1 }}>
        {SIDEBAR_LINKS.map((link) => (
          <NavItem key={link.to} {...link} />
        ))}
      </nav>

      <div style={{ alignSelf: 'center' }}>
        <PillButton color={YELLOW} onClick={handleLogout}>Logout</PillButton>
      </div>
    </aside>
  );
}

function NavItem({ to, label, icon }) {
  const navigate = useNavigate();
  const { pathname } = useLocation(); // re-renders on route change, unlike window.location
  const active = pathname === to;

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

/* ── Helpers ─────────────────────────────────────────────────────────────── */

const fmt = (n) => (typeof n === 'number' ? n.toLocaleString('en-US') : '—');

/** "2026-09-01" -> "Sep 1". Returns "—" for missing or invalid dates. */
const fmtDate = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', { month: 'short', day: 'numeric' });
};

const countBy = (list, predicate) => list.filter(predicate).length;

/* ── Cards ───────────────────────────────────────────────────────────────── */

/**
 * One summary card: title, big total, breakdown lines and a call-to-action.
 * `lines` is [{ label, value }]; each renders as "<value> <label>".
 */
function StatCard({ title, total, lines, buttonLabel, onClick }) {
  return (
    <section
      style={{
        ...cardStyle,
        boxSizing: 'border-box',
        padding: '20px 16px 16px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
        fontFamily: FONT,
        minWidth: 0,
      }}
    >
      <h2
        style={{
          margin: 0,
          fontSize: 20,
          fontWeight: 500,
          letterSpacing: '0.01em',
          textTransform: 'uppercase',
          color: '#000000',
        }}
      >
        {title}
      </h2>

      <div style={{ fontSize: 48, fontWeight: 500, lineHeight: 1.1, margin: '16px 0 12px', color: '#000000' }}>
        {fmt(total)}
      </div>

      {/* flex:1 pushes the button to the bottom so all three cards line up. */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14, color: '#000000' }}>
        {lines.map((line) => (
          <div key={line.label}>
            <span style={{ fontWeight: 500 }}>{fmt(line.value)}</span>{' '}
            <span style={{ fontWeight: 300 }}>{line.label}</span>
          </div>
        ))}
      </div>

      <div style={{ marginTop: 16 }}>
        <PillButton color={YELLOW} width={150} onClick={onClick}>{buttonLabel}</PillButton>
      </div>
    </section>
  );
}

function TermRow({ label, value }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', gap: 12, fontSize: 14 }}>
      <span style={{ fontWeight: 300, width: 150, textAlign: 'right' }}>{label}:</span>
      <span style={{ fontWeight: 500, width: 150, textAlign: 'left' }}>{value}</span>
    </div>
  );
}

function CurrentTermCard({ term, onManage }) {
  const registration = term
    ? `${fmtDate(term.termStart)} – ${fmtDate(term.termEnd)}`
    : '—';

  return (
    <section
      style={{
        ...cardStyle,
        boxSizing: 'border-box',
        padding: '20px 24px 16px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        fontFamily: FONT,
        flex: 1,
        minHeight: 0,
      }}
    >
      <h2
        style={{
          margin: 0,
          fontSize: 20,
          fontWeight: 500,
          letterSpacing: '0.01em',
          textTransform: 'uppercase',
          color: '#000000',
        }}
      >
        Current Academic Term
      </h2>

      {term ? (
        <>
          <div style={{ fontSize: 32, fontWeight: 500, margin: '12px 0 16px', color: '#000000' }}>
            {term.name}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
            <TermRow label="Registration" value={registration} />
            <TermRow label="Advising Deadline" value={fmtDate(term.advisingDeadline)} />
            <TermRow label="Swap Deadline" value={fmtDate(term.scheduleSwapDeadline)} />
          </div>
        </>
      ) : (
        <p style={{ flex: 1, display: 'flex', alignItems: 'center', margin: 0, fontSize: 14, color: GREY_70 }}>
          No active academic term.
        </p>
      )}

      <div style={{ marginTop: 12 }}>
        <PillButton color={YELLOW} width={150} onClick={onManage}>Manage Term</PillButton>
      </div>
    </section>
  );
}

/* ── Page ────────────────────────────────────────────────────────────────── */

export default function AdminDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [students, setStudents] = useState([]);
  const [courses, setCourses] = useState([]);
  const [offerings, setOfferings] = useState([]);
  const [term, setTerm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Each request settles independently so one failing endpoint only blanks its own card.
  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setError(null);

      const results = await Promise.allSettled([
        adminService.getStudents(),
        adminService.getCourses({ includeInactive: true }),
        adminService.getCurrentTerm(),
      ]);

      if (cancelled) return;

      const [studentRes, courseRes, termRes] = results;
      const failures = [];

      if (studentRes.status === 'fulfilled') setStudents(studentRes.value);
      else failures.push('students');
      if (courseRes.status === 'fulfilled') setCourses(courseRes.value);
      else failures.push('courses');
      if (termRes.status === 'fulfilled') setTerm(termRes.value);
      else failures.push('current term');

      // Fetch offerings using the termId if we successfully got the current term
      if (termRes.status === 'fulfilled' && termRes.value?._id) {
        try {
          const offerings = await adminService.getCourseOfferings(termRes.value._id);
          setOfferings(offerings);
        } catch (e) {
          failures.push('course offerings');
        }
      } else if (termRes.status === 'rejected' || !termRes.value) {
        failures.push('course offerings');
      }

      if (failures.length) setError(`Could not load ${failures.join(', ')}.`);
      setLoading(false);
    };

    load();
    return () => { cancelled = true; };
  }, []);

  /** studentType is 'NORMAL' | 'ADVISING'. */
  const studentStats = useMemo(() => ({
    total: students.length,
    lines: [
      { label: 'Normal', value: countBy(students, (s) => s.studentType === 'NORMAL') },
      { label: 'Advising', value: countBy(students, (s) => s.studentType === 'ADVISING') },
    ],
  }), [students]);

  /** course.courseType is 'core' | 'elective' | 'huma'. */
  const courseStats = useMemo(() => ({
    total: courses.length,
    lines: [
      { label: 'Core', value: countBy(courses, (c) => c.courseType === 'core') },
      { label: 'Elective', value: countBy(courses, (c) => c.courseType === 'elective') },
      { label: 'Humanities', value: countBy(courses, (c) => c.courseType === 'huma') },
    ],
  }), [courses]);

  /** offering.publicationStatus is 'published' | 'draft'. */
  const offeringStats = useMemo(() => ({
    total: offerings.length,
    lines: [
      { label: 'Published', value: countBy(offerings, (o) => o.publicationStatus === 'published') },
      { label: 'Draft', value: countBy(offerings, (o) => o.publicationStatus === 'draft') },
    ],
  }), [offerings]);

  const firstName = user?.name?.trim().split(/\s+/)[0] || 'Admin';

  return (
    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <header>
          <h1
            style={{
              margin: 0,
              fontFamily: FONT,
              fontSize: 48,
              fontWeight: 500,
              lineHeight: 1.1,
              color: '#000000',
            }}
          >
            Welcome, {firstName}!
          </h1>
        </header>

        {error && (
          <div role="alert" style={{ padding: 12, borderRadius: 8, background: '#FEF3C7', color: '#92400E' }}>
            {error}
          </div>
        )}

        {loading ? (
          <p style={{ fontFamily: FONT }}>Loading...</p>
        ) : (
          // Row 1: three summary cards. Row 2: current term, filling the remaining height.
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, height: 540 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 16 }}>
              <StatCard
                title="Students"
                total={studentStats.total}
                lines={studentStats.lines}
                buttonLabel="View Students"
                onClick={() => navigate('/admin/students')}
              />
              <StatCard
                title="Courses"
                total={courseStats.total}
                lines={courseStats.lines}
                buttonLabel="View Courses"
                onClick={() => navigate('/admin/courses')}
              />
              <StatCard
                title="Course Offerings"
                total={offeringStats.total}
                lines={offeringStats.lines}
                buttonLabel="View Offerings"
                onClick={() => navigate('/admin/offerings')}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <button
                onClick={() => navigate('/admin/import')}
                style={{
                  padding: '12px 24px',
                  background: YELLOW,
                  color: '#000',
                  border: `1px solid ${BORDER}`,
                  borderRadius: 50,
                  fontFamily: FONT,
                  fontSize: 16,
                  fontWeight: 500,
                  cursor: 'pointer',
                  boxShadow: CARD_SHADOW
                }}
              >
                Import Courses (CSV)
              </button>
            </div>

            <CurrentTermCard term={term} onManage={() => navigate('/admin/academic-terms')} />
          </div>
        )}
    </div>
  );
}