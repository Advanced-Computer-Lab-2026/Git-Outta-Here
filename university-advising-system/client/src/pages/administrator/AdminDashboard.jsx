import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import adminService from '../../services/adminService';
import './adminDashboard.css';

const YELLOW = '#F4E7A1';
const GREY_70 = '#737373';
const FONT = 'Inter, system-ui, sans-serif';
const cardStyle = {
  background: '#fff',
  border: '1px solid #e8e6e0',
  borderRadius: 16,
  boxShadow: '0 8px 28px rgba(24, 24, 24, 0.045)',
};

/** Compact call-to-action used on dashboard summary cards. */
function PillButton({ color, children, width = 100, ...rest }) {
  return (
    <button
      {...rest}
      style={{
        width,
        minHeight: 40,
        borderRadius: 12,
        border: '1px solid #e8e6e0',
        cursor: 'pointer',
        background: color,
        color: '#171717',
        fontFamily: FONT,
        fontWeight: 600,
        fontSize: 13,
        boxShadow: '0 3px 8px rgba(24, 24, 24, 0.06)',
      }}
    >
      {children}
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
      className="admin-dashboard-card"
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
          fontSize: 15,
          fontWeight: 600,
          color: '#000000',
        }}
      >
        {title}
      </h2>

      <div style={{ fontSize: 40, fontWeight: 650, lineHeight: 1.1, margin: '16px 0 12px', color: '#171717' }}>
        {fmt(total)}
      </div>

      {/* flex:1 pushes the button to the bottom so all three cards line up. */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 8, fontSize: 14, color: '#555' }}>
        {lines.map((line) => (
          <div key={line.label}>
            <span style={{ fontWeight: 500 }}>{fmt(line.value)}</span>{' '}
            <span style={{ fontWeight: 300 }}>{line.label}</span>
          </div>
        ))}
      </div>

      <div style={{ marginTop: 20 }}>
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
      className="admin-dashboard-card admin-dashboard-current-term"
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
          fontSize: 15,
          fontWeight: 600,
          color: '#000000',
        }}
      >
        Current Academic Term
      </h2>

      {term ? (
        <>
          <div style={{ fontSize: 32, fontWeight: 600, margin: '16px 0', color: '#171717' }}>
            {term.name}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 8, flex: 1 }}>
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

      <div style={{ marginTop: 20 }}>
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
      { label: 'Normal', value: countBy(students, (s) => s.studentType?.toUpperCase() === 'NORMAL') },
      { label: 'Advising', value: countBy(students, (s) => s.studentType?.toUpperCase() === 'ADVISING') },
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
    <div className="admin-dashboard">
        <header className="admin-dashboard__welcome">
          <p>Administrator overview</p>
          <h2>Welcome back, {firstName}</h2>
          <span>Here’s what’s happening across your scheduling system.</span>
        </header>

        {error && (
          <div role="alert" style={{ padding: 12, borderRadius: 8, background: '#FEF3C7', color: '#92400E' }}>
            {error}
          </div>
        )}

        {loading ? (
          <p style={{ fontFamily: FONT }}>Loading...</p>
        ) : (
          // Summary cards share a row, with current term details below.
          <div className="admin-dashboard__content">
            <div className="admin-dashboard__stats">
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

            <CurrentTermCard term={term} onManage={() => navigate('/admin/academic-terms')} />
          </div>
        )}
    </div>
  );
}