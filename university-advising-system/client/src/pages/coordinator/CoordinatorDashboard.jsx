import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import coordinatorService from '../../services/coordinatorService';

import gucLogo from '../../assets/images/guc.png';
import dashboardIcon from '../../assets/icons/Dashboard.png';
import advisorIcon from '../../assets/icons/Advisor.png';
import studentIcon from '../../assets/icons/Student.png';
import scheduleIcon from '../../assets/icons/Schedule.png';
import profileIcon from '../../assets/icons/Profile.png';
import advisorArrowIcon from '../../assets/icons/Advisor Arrow.png';
import searchIcon from '../../assets/icons/Search.png';
/* ── Design tokens, lifted from the Figma spec ──────────────────────────────
   Kept in one place so a single edit re-themes the page instead of hunting
   hex codes scattered through inline styles.                                    */
const YELLOW = '#FFCB05';
const GREEN = '#4AB732';
const GREY_70 = '#848A95';
const GREY_10 = '#FDFDFD';
const BORDER = '#D9D9D9';
const CARD_SHADOW = '0px 4px 4px 4px rgba(0, 0, 0, 0.25)';

/** Page background. Figma's rotated radial gradient is unsupported, so the same
    look is approximated with two stacked radial gradients (yellow bloom from
    the bottom-left fading to white).                                        */
export const coordinatorPageBackground = {
  background: `
    radial-gradient(120% 90% at 0% 100%, ${YELLOW} 0%, rgba(255,203,5,0) 55%),
    radial-gradient(100% 90% at 0% 100%, rgba(255,255,255,0) 20%, #FFFFFF 100%)
  `,
};

/** The reusable outlined card from the design (Frame 4 / 5 / 6 / 7). */
const cardStyle = {
  background: '#FFFFFF',
  border: `1px solid ${BORDER}`,
  boxShadow: CARD_SHADOW,
  borderRadius: '20px',
};

/** The outlined pill used for every list row. */
const rowStyle = {
  boxSizing: 'border-box',
  width: '100%',
  border: '1px solid #000000',
  borderRadius: '20px',
};

/** The 100x30 pill button with the offset drop shadow. */
function PillButton({ color, children, ...rest }) {
  return (
    <button
      {...rest}
      style={{
        width: 100,
        height: 30,
        borderRadius: '50px',
        border: 'none',
        cursor: 'pointer',
        background: color,
        color: '#FFFFFF',
        fontFamily: "'Kantumruy Pro', system-ui, sans-serif",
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
  { to: '/coordinator/dashboard', label: 'Dashboard', icon: dashboardIcon },
  { to: '/coordinator/advisors', label: 'Manage Advisors', icon: advisorIcon },
  { to: '/coordinator/students', label: 'Manage Students', icon: studentIcon },
  { to: '/coordinator/schedule-templates', label: 'Manage Schedules', icon: scheduleIcon },
  { to: '/coordinator/profile', label: 'Account Details', icon: profileIcon },
  { to: '/coordinator/schedule-builder', label: 'Schedule Builder', icon: scheduleIcon}
];

export function CoordinatorSidebar() {
  const { logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <aside style={{ ...cardStyle, width: 224, height: 630, padding: '16px 0', display: 'flex', flexDirection: 'column' }}>
      <img src={gucLogo} alt="GUC" style={{ width: 94.47, height: 100, alignSelf: 'center', objectFit: 'contain' }} />

      <nav style={{ display: 'flex', flexDirection: 'column', gap: 15, marginTop: 35, flex: 1 }}>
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
  const active = window.location.pathname === to;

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
        fontFamily: "'Kantumruy Pro', system-ui, sans-serif",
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

/* ── Cycling list: one item visible at a time, arrows wrap around ─────────── */

/**
 * Scrollable list rendering every row (used by the Students card). The rows
 * are generated from the database, so the list grows with the data.
 */
function ScrollList({ items, renderItem, emptyLabel }) {
  if (items.length === 0) {
    return (
      <p style={{ margin: 0, fontFamily: "'Kantumruy Pro', system-ui, sans-serif" }}>
        {emptyLabel}
      </p>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 15, paddingBottom: 8 }}>
      {items.map((item, i) => (
        <div key={item.email ?? i} style={{ ...rowStyle, height: 57, display: 'flex', alignItems: 'center', padding: '0 24px', minWidth: 0 }}>
          {renderItem(item)}
        </div>
      ))}
    </div>
  );
}

/**
 * Single-item carousel used by the Advisors card: one advisor at a time, with
 * the back arrow, the advisor row and the forward arrow all inside the card.
 * Both arrows wrap cyclically through the advisor list.
 */
function AdvisorCarousel({ items, renderItem, emptyLabel }) {
  const [index, setIndex] = useState(0);
  const total = items.length;

  // Guard: if the data reloads shorter (or empties), keep the index in range.
  useEffect(() => {
    setIndex(0);
  }, [items]);

  if (total === 0) {
    return (
      <p style={{ margin: 0, fontFamily: "'Kantumruy Pro', system-ui, sans-serif" }}>
        {emptyLabel}
      </p>
    );
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      <ArrowButton
        icon={advisorArrowIcon}
        label="Previous advisor"
        disabled={total < 2}
        flipped
        onClick={() => setIndex((i) => (i - 1 + total) % total)}
      />

      <div style={{ flex: 1, minWidth: 0, ...rowStyle, height: 57, display: 'flex', alignItems: 'center', padding: '0 24px' }}>
        {renderItem(items[index])}
      </div>

      <ArrowButton
        icon={advisorArrowIcon}
        label="Next advisor"
        disabled={total < 2}
        onClick={() => setIndex((i) => (i + 1) % total)}
      />
    </div>
  );
}

function ArrowButton({ icon, label, onClick, disabled, flipped = false }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      style={{
        width: 34,
        height: 34,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#FFFFFF',
        border: `1px solid ${BORDER}`,
        borderRadius: '50%',
        cursor: disabled ? 'default' : 'pointer',
        opacity: disabled ? 0.4 : 1,
        padding: 5,
      }}
    >
      <img
        src={icon}
        alt={label}
        style={{ width: 24, height: 24, transform: flipped ? 'rotate(180deg)' : 'none' }}
      />
    </button>
  );
}

/** Email on top (400 weight), type/label beneath (200 weight, uppercase). */
function ListRowContent({ email, subtitle }) {
  return (
    <div
      style={{
        fontFamily: "'Kantumruy Pro', system-ui, sans-serif",
        minWidth: 0,
        flex: 1,
      }}
    >
      <div
        title={email || undefined}
        style={{
          fontSize: 12,
          fontWeight: 400,
          letterSpacing: '0.01em',
          textTransform: 'lowercase',
          color: '#000000',
          // Long emails must ellipsis rather than spill past the pill border.
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {email || 'No email available'}
      </div>
      <div style={{ fontSize: 10, fontWeight: 200, letterSpacing: '0.01em', textTransform: 'uppercase', color: '#000000' }}>
        {subtitle}
      </div>
    </div>
  );
}

function AdvisorRowContent({ name, email }) {
  return (
    <div style={{ fontFamily: "'Kantumruy Pro', system-ui, sans-serif", minWidth: 0, flex: 1 }}>
      <div
        title={name || undefined}
        style={{
          fontSize: 12,
          fontWeight: 500,
          textTransform: 'uppercase',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {name || 'Name unavailable'}
      </div>
      <div
        title={email || undefined}
        style={{
          fontSize: 10,
          fontWeight: 300,
          textTransform: 'lowercase',
          color: GREY_70,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {email || 'Email unavailable'}
      </div>
    </div>
  );
}

/* ── Calendar ────────────────────────────────────────────────────────────── */

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Minimal month grid for the design's calendar card. Days render in real
 * calendar order with blanks for leading padding, so the grid is always
 * relative to the current month rather than fixed numbers.
 */
function MiniCalendar() {
  const [offset, setOffset] = useState(0);

  const { label, days } = useMemo(() => {
    const base = new Date();
    const view = new Date(base.getFullYear(), base.getMonth() + offset, 1);
    const month = view.toLocaleString('en-US', { month: 'long' });

    const firstWeekday = view.getDay();
    const totalDays = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();

    const cells = [];
    for (let i = 0; i < firstWeekday; i += 1) cells.push(null);
    for (let d = 1; d <= totalDays; d += 1) cells.push(d);

    return { label: `${month} ${view.getFullYear()}`, days: cells };
  }, [offset]);

  const today = new Date().getDate();
  const isCurrentMonth = offset === 0;

  return (
    <div style={{ width: '100%', height: '100%', minHeight: 0, padding: 12, display: 'flex', flexDirection: 'column', fontFamily: "'SF Pro Display', system-ui, sans-serif" }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
        <button
          aria-label="Previous month"
          onClick={() => setOffset((o) => o - 1)}
          style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 16, color: GREY_70 }}
        >
          &lsaquo;
        </button>
        <span style={{ fontSize: 14, fontWeight: 600, textTransform: 'uppercase', color: '#000000' }}>{label}</span>
        <button
          aria-label="Next month"
          onClick={() => setOffset((o) => o + 1)}
          style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 16, color: GREY_70 }}
        >
          &rsaquo;
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4, marginBottom: 6 }}>
        {WEEKDAY_LABELS.map((day) => (
          <span key={day} style={{ textAlign: 'center', fontSize: 11, fontWeight: 500, color: '#7E818C' }}>
            {day}
          </span>
        ))}
      </div>

      <div style={{ display: 'grid', flex: 1, minHeight: 0, gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gridTemplateRows: 'repeat(6, minmax(0, 1fr))', gap: 4 }}>
        {days.map((day, i) => {
          const isToday = day && isCurrentMonth && day === today;
          return (
            <div
              key={`${day}-${i}`}
              style={{
                width: '100%',
                height: '100%',
                maxHeight: 32,
                justifySelf: 'center',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: '40px',
                fontSize: 14,
                fontWeight: 500,
                // Only the real current day gets the yellow highlight.
                background: isToday ? YELLOW : 'transparent',
                color: day ? (isToday ? GREY_10 : '#000000') : 'transparent',
              }}
            >
              {day ?? ''}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ── Section shells ──────────────────────────────────────────────────────── */

/**
 * The search field. Sits inside the card's horizontal padding rather than
 * carrying its own width:100%, which previously made it overflow the card.
 */
function SearchField({ value, onChange, placeholder = 'Search advisors', ariaLabel = 'Search advisors by name or email' }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        margin: '15px 24px 16px',
        height: 34,
        padding: '0 12px',
        boxSizing: 'border-box',
        width: 'auto',
        border: '1px solid #000000',
        borderRadius: '20px',
        background: '#FFFFFF',
      }}
    >
      <img src={searchIcon} alt="" style={{ width: 16, height: 16, flexShrink: 0 }} />
      {onChange ? (
        <input
          type="search"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          aria-label={ariaLabel}
          style={{ width: '100%', border: 0, outline: 0, fontFamily: "'Kantumruy Pro', system-ui, sans-serif", fontSize: 11, color: GREY_70 }}
        />
      ) : (
        <span style={{ fontFamily: "'Kantumruy Pro', system-ui, sans-serif", fontSize: 11, color: GREY_70 }}>
          Search
        </span>
      )}
    </div>
  );
}

function CardTitle({ children }) {
  return (
    <h2
      style={{
        margin: 0,
        padding: '0 24px',
        fontFamily: "'Kantumruy Pro', system-ui, sans-serif",
        fontSize: 32,
        fontWeight: 500,
        letterSpacing: '0.01em',
        textTransform: 'uppercase',
        color: '#000000',
      }}
    >
      {children}
    </h2>
  );
}

/**
 * A card from the design (Frame 4 / 5 / 6 / 7).
 *
 * The card fills the grid cell so the outer cards and the stacked middle
 * column remain aligned with the sidebar height.
 */
function Card({
  title,
  children,
  footer,
  height = '100%',
  bodyScroll = false,
  showSearch = true,
  centerBody = false,
  searchValue,
  onSearchChange,
  searchPlaceholder,
  searchAriaLabel,
}) {
  return (
    <section
      style={{
        ...cardStyle,
        height,
        boxSizing: 'border-box',
        padding: '16px 0',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      <CardTitle>{title}</CardTitle>
      {showSearch && (
        <SearchField
          value={searchValue}
          onChange={onSearchChange}
          placeholder={searchPlaceholder}
          ariaLabel={searchAriaLabel}
        />
      )}

      {/* minHeight:0 lets the flex child scroll instead of growing the card. */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: bodyScroll ? 'auto' : 'hidden',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: centerBody ? 'center' : 'flex-start',
          alignItems: centerBody ? 'center' : 'stretch',
          gap: 15,
          padding: '0 24px',
        }}
      >
        {children}
      </div>

      {footer && <div style={{ textAlign: 'center', padding: '16px 24px 0' }}>{footer}</div>}
    </section>
  );
}

/* ── Page ────────────────────────────────────────────────────────────────── */

export default function CoordinatorDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [advisors, setAdvisors] = useState([]);
  const [students, setStudents] = useState([]);
  const [advisorSearch, setAdvisorSearch] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Load both lists in parallel. Each settles independently so one failing
  // endpoint degrades that card only, rather than blanking the whole page.
  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setError(null);

      const [advisorResult, studentResult] = await Promise.allSettled([
        coordinatorService.getAdvisors(),
        coordinatorService.getStudents(),
      ]);

      if (cancelled) return;

      const failures = [];
      if (advisorResult.status === 'fulfilled') setAdvisors(advisorResult.value);
      else failures.push('advisors');
      if (studentResult.status === 'fulfilled') setStudents(studentResult.value);
      else failures.push('students');

      if (failures.length) setError(`Could not load ${failures.join(' and ')}.`);
      setLoading(false);
    };

    load();
    return () => { cancelled = true; };
  }, []);

  /** Advisor records nest the user doc under `user`. */
  const advisorRows = useMemo(
    () => advisors
      .filter((advisor) => advisor.status === 'ACTIVE' && advisor.user?.status === 'ACTIVE')
      .map((advisor) => ({ name: advisor.user?.fullName, email: advisor.user?.email })),
    [advisors]
  );
  const matchingAdvisorRows = useMemo(() => {
    const searchTerm = advisorSearch.trim().toLocaleLowerCase();
    if (!searchTerm) return advisorRows;
    return advisorRows.filter((advisor) => (
      advisor.name?.toLocaleLowerCase().startsWith(searchTerm)
      || advisor.email?.toLocaleLowerCase().startsWith(searchTerm)
    ));
  }, [advisorRows, advisorSearch]);

  /** studentType is 'NORMAL' | 'ADVISING'. */
  const studentRows = useMemo(
    () => students.map((s) => ({
      email: s.gucEmail,
      fullName: s.fullName,
      studentId: s.studentId,
      subtitle: s.studentType === 'ADVISING' ? 'Advising Student' : 'Normal Student',
    })),
    [students]
  );
  const matchingStudentRows = useMemo(() => {
    const term = studentSearch.trim().toLocaleLowerCase();
    if (!term) return studentRows;
    return studentRows.filter((student) => (
      student.fullName?.toLocaleLowerCase().startsWith(term)
      || student.email?.toLocaleLowerCase().startsWith(term)
      || student.studentId?.toLocaleLowerCase().startsWith(term)
    ));
  }, [studentRows, studentSearch]);

  const firstName = user?.name?.trim().split(/\s+/)[0] || '';

  return (
    <div style={{ ...coordinatorPageBackground, minHeight: '100vh', padding: 24, display: 'flex', gap: 24, alignItems: 'flex-start' }}>
      <CoordinatorSidebar />

      <main style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <header style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8 }}>
          <h1
            style={{
              margin: 0,
              fontFamily: "'Kantumruy Pro', system-ui, sans-serif",
              fontSize: 48,
              fontWeight: 500,
              lineHeight: 1.1,
              color: '#000000',
            }}
          >
            Welcome{firstName ? `, ${firstName}!` : '!'}
          </h1>

          <PillButton color={GREEN} onClick={() => navigate('/coordinator/students')}>Active</PillButton>
        </header>

        {error && (
          <div role="alert" style={{ padding: 12, borderRadius: 8, background: '#FEF3C7', color: '#92400E' }}>
            {error}
          </div>
        )}

        {loading ? (
          <p style={{ fontFamily: "'Kantumruy Pro', system-ui, sans-serif" }}>Loading...</p>
        ) : (
          // Students and Inbox fill the full card row; Advisors and Calendar
          // split the same height with a 16px gap between them.
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
              gap: 16,
              alignItems: 'stretch',
              height: 520,
            }}
          >
            {/* Column 1 — Students: every student, scrollable */}
            <Card
              title="Students"
              bodyScroll
              searchValue={studentSearch}
              onSearchChange={setStudentSearch}
              searchPlaceholder="Search students"
              searchAriaLabel="Search students by name, email, or ID"
              footer={<PillButton color={YELLOW} onClick={() => navigate('/coordinator/students')}>View All</PillButton>}
            >
              <ScrollList
                items={matchingStudentRows}
                emptyLabel={studentSearch.trim() ? 'No students match this search.' : 'No students found.'}
                renderItem={(row) => <ListRowContent email={row.email} subtitle={row.subtitle} />}
              />
            </Card>

            {/* Column 2 — Advisors carousel above the calendar. */}
            <div style={{ display: 'grid', gridTemplateRows: 'auto minmax(0, 1fr)', gap: 16, minHeight: 0 }}>
              <Card
                title="Advisors"
                height={270}
                searchValue={advisorSearch}
                onSearchChange={setAdvisorSearch}
              >
                <AdvisorCarousel
                  items={matchingAdvisorRows}
                  emptyLabel={advisorSearch.trim() ? 'No advisors match this search.' : 'No advisors found.'}
                  renderItem={(row) => <AdvisorRowContent name={row.name} email={row.email} />}
                />
                <div style={{ textAlign: 'center', marginTop: 8 }}>
                  <PillButton color={YELLOW} onClick={() => navigate('/coordinator/advisors')}>View All</PillButton>
                </div>
              </Card>

              <section style={{ ...cardStyle, boxSizing: 'border-box', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', opacity: 0.9 }}>
                <MiniCalendar />
              </section>
            </div>

            {/* Column 3 — Inbox, same full height as the Students card */}
            <Card title="Inbox" showSearch={false} centerBody>
              <p
                style={{
                  margin: 0,
                  fontFamily: "'Kantumruy Pro', system-ui, sans-serif",
                  fontSize: 14,
                  color: GREY_70,
                  textAlign: 'center',
                }}
              >
                No messages received yet
              </p>
            </Card>
          </div>
        )}
      </main>
    </div>
  );
}