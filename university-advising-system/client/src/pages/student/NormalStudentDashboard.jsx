import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import adminService from '../../services/adminService';
import { scheduleService } from '../../services/scheduleService';
import { calendarService } from '../../services/calendarService';
import '../administrator/adminOverview.css';

// Normal student home, same design as the other dashboards (1366x768, no scrolling):
//  1. greeting with today's date
//  2. one strip of the main facts (each links to its page)
//  3. two columns: my schedule and swaps as sentences (wide) and my deadlines (narrow)
const DAY = 24 * 60 * 60 * 1000;
const WEEK = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

const norm = (s) => String(s || '').trim().toLowerCase();
const many = (n, one, more) => (n === 1 ? one : more);
const num = (n) => (typeof n === 'number' ? n.toLocaleString('en-US') : '—');
const unwrap = (res) => res?.data ?? res;
const dayIndex = (day) => WEEK.findIndex((d) => d.startsWith(norm(day).slice(0, 3)));
const minutes = (time) => {
  const [h, m] = String(time || '').split(':').map(Number);
  return Number.isFinite(h) ? h * 60 + (m || 0) : 0;
};
const dayName = (index) => WEEK[index][0].toUpperCase() + WEEK[index].slice(1);
const shortDate = (value) => {
  const d = value ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};
const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};
const deadlineState = (value) => {
  const d = value ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) return null;
  const days = Math.ceil((d.getTime() - Date.now()) / DAY);
  if (days < 0) return { text: 'Passed', tone: 'past' };
  if (days === 0) return { text: 'Today', tone: 'warn' };
  return { text: `${days} ${days === 1 ? 'day' : 'days'} left`, tone: days <= 7 ? 'warn' : 'ok' };
};

const COMPONENT = { lecture: 'Lecture', tutorial: 'Tutorial', lab: 'Lab', 'bachelor project': 'Bachelor project' };

// The next few classes in time order, starting with any still to come today
function nextClasses(slots, howMany) {
  if (!slots?.length) return [];
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const out = [];
  for (let offset = 0; offset < 8 && out.length < howMany; offset++) {
    const index = (now.getDay() + offset) % 7;
    const when = offset === 0 ? 'Today' : offset === 1 ? 'Tomorrow' : dayName(index);
    slots
      .filter((s) => dayIndex(s.day) === index && (offset !== 0 || minutes(s.endTime || s.startTime) >= nowMinutes))
      .sort((a, b) => minutes(a.startTime) - minutes(b.startTime))
      .forEach((slot) => out.push({ when, slot }));
  }
  return out.slice(0, howMany);
}

// Simple line icons (Lucide, 24px grid, stroke follows the text colour)
const ICONS = {
  group: 'M15 8a5 5 0 1 1-10 0 5 5 0 0 1 10 0zM18 21a8 8 0 0 0-16 0M22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3',
  book: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5v14zM20 17v4H6.5A2.5 2.5 0 0 1 4 18.5',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
  award: 'M18 8a6 6 0 1 1-12 0 6 6 0 0 1 12 0zM15.477 12.89 17 22l-5-3-5 3 1.523-9.11',
  calendar: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
  swap: 'M17 1l4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 23l-4-4 4-4M21 13v2a4 4 0 0 1-4 4H3',
  flag: 'M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7',
  sync: 'M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8M3 3v5h5M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16M16 16h5v5'
};
function Icon({ name }) {
  return (
    <svg className="ad-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={ICONS[name]} />
    </svg>
  );
}

function Stat({ to, icon, label, value }) {
  return (
    <Link to={to} className="ad-stat">
      <span className="ad-stat__icon"><Icon name={icon} /></span>
      <span className="ad-stat__copy">
        <span className="ad-stat__label">{label}</span>
        <span className="ad-stat__value">{value}</span>
      </span>
    </Link>
  );
}

function Fact({ icon, label, value, state }) {
  return (
    <li className="ad-deadline">
      <span className="ad-stat__icon"><Icon name={icon} /></span>
      <span className="ad-deadline__copy">
        <span className="ad-deadline__label">{label}</span>
        <span className="ad-deadline__date">{value}</span>
      </span>
      {state && <span className={`ad-chip is-${state.tone}`}>{state.text}</span>}
    </li>
  );
}

export default function NormalStudentDashboard({ profile }) {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const studentId = user?.studentId;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const needsId = (run) => (studentId ? run() : Promise.resolve(null));
    (async () => {
      const results = await Promise.allSettled([
        adminService.getCurrentTerm(),
        needsId(() => scheduleService.getWeeklySchedule(studentId)),
        needsId(() => scheduleService.getRegisteredCourses(studentId)),
        scheduleService.getMySwapRequests(),
        calendarService.getStatus()
      ]);
      if (cancelled) return;
      const ok = (i) => results[i].status === 'fulfilled';
      const val = (i) => (ok(i) ? unwrap(results[i].value) : undefined);
      const list = (i) => (ok(i) ? (Array.isArray(val(i)) ? val(i) : []) : undefined);
      // "no schedule yet" comes back as a 404, which is a normal state and not a failure
      const missingSchedule = !ok(1) && results[1].reason?.response?.status === 404;
      setData({
        term: val(0),
        schedule: ok(1) ? val(1) : missingSchedule ? null : undefined,
        registered: val(2),
        mySwaps: list(3),
        calendar: val(4),
        failed: results.some((r, i) => r.status === 'rejected' && !(i === 1 && missingSchedule))
      });
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [studentId, attempt]);

  const firstName = profile.name?.trim().split(/\s+/)[0] || 'there';
  const { term, schedule, registered, mySwaps, calendar, failed } = data || {};
  const slots = schedule?.slots;
  const group = schedule?.studyGroup ?? profile.studyGroup;
  const hasGroup = group != null && group !== '';
  const upcoming = useMemo(() => nextClasses(slots, 4), [slots]);
  const openMine = mySwaps?.find((r) => r.status === 'Open');
  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const missing = 'Could not load this';

  // where everything stands, as plain sentences grouped by topic
  const classRows = upcoming.length
    ? upcoming.map(({ when, slot }, i) => ({
        key: `c${i}`,
        to: '/student/schedule',
        text: `${when} at ${slot.startTime}: ${slot.courseCode} ${COMPONENT[norm(slot.componentType)] || slot.componentType || ''}${slot.room ? `, room ${slot.room}` : ''}`
      }))
    : [{
        key: 'none',
        to: '/student/schedule',
        text: schedule === undefined ? missing : hasGroup ? 'You have no classes coming up' : 'Your classes appear here once the Coordinator assigns your group'
      }];
  const sections = [
    { title: 'Next classes', rows: classRows },
    {
      title: 'Schedule swaps',
      rows: [
        // only when the student has a request open; the deadline card already says when swaps close
        openMine && {
          key: 'mine',
          to: '/student/swaps',
          text: `Your request to move to group ${(openMine.desiredGroups || []).join(' or ')} is open`
        },
      ].filter(Boolean)
    }
  ].filter((sec) => sec.rows.length);
  const rowsTemplate = sections.map((sec) => `auto repeat(${sec.rows.length}, 1fr)`).join(' ');

  return (
    <div className="ad-page" aria-busy={loading}>
      {failed && !loading && (
        <div className="ad-error" role="alert">
          <span>Some information could not be loaded.</span>
          <button type="button" className="ad-retry" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
        </div>
      )}

      {/* 1. Greeting and date */}
      <header className="ad-head">
        <div>
          <h2 className="ad-head__title">{greeting()}, {firstName}</h2>
          <p className="ad-head__sub">{loading ? 'Loading the latest…' : "Here's what's happening."}</p>
        </div>
        <span className="ad-date">
          <Icon name="calendar" />
          {today}
        </span>
      </header>

      {/* 2. Main facts in one strip; each opens its page */}
      <nav className="ad-card ad-strip" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }} aria-label="Overview">
        {loading ? (
          [0, 1, 2, 3].map((i) => <span key={i} className="ad-skeleton" />)
        ) : (
          <>
            <Stat to="/student/schedule" icon="group" label="Group" value={hasGroup ? group : '—'} />
            <Stat to="/student/registered-courses" icon="book" label="Courses" value={num(registered?.courses?.length)} />
            <Stat to="/student/registered-courses" icon="clock" label="Credit hours" value={num(registered?.totalCreditHours)} />
            <Stat to="/student/academic-records" icon="award" label="Standing" value={profile.academicStanding === 'PROBATION' ? 'Probation' : 'Good'} />
          </>
        )}
      </nav>

      {/* 3. Two columns that fill the rest of the screen */}
      <div className="ad-cols">
        <section className="ad-card ad-panel" aria-labelledby="ns-status">
          <header className="ad-panel__head">
            <div>
              <h2 id="ns-status" className="ad-panel__title">Where things stand</h2>
              <p className="ad-panel__sub">Your upcoming classes</p>
            </div>
            <Link to="/student/swaps" className="ad-btn">My swaps</Link>
          </header>
          {loading ? (
            <div className="ad-skeletons">{[0, 1, 2].map((i) => <span key={i} className="ad-skeleton" />)}</div>
          ) : (
            <div className="ad-groups" style={{ gridTemplateRows: rowsTemplate }}>
              {sections.map((sec) => (
                <section key={sec.title} className="ad-group">
                  <h3 className="ad-group__title">{sec.title}</h3>
                  <ul className="ad-group__list">
                    {sec.rows.map((r) => (
                      <li key={r.key}>
                        <Link to={r.to} className="ad-queue__row">
                          <span className="ad-queue__label">{r.text}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </section>

        <section className="ad-card ad-panel" aria-labelledby="ns-term">
          <header className="ad-panel__head">
            <div>
              <h2 id="ns-term" className="ad-panel__title">{term ? term.name : 'Academic term'}</h2>
              <p className="ad-panel__sub">Deadlines for this term</p>
            </div>
          </header>
          {loading ? (
            <div className="ad-skeletons">{[0, 1, 2].map((i) => <span key={i} className="ad-skeleton" />)}</div>
          ) : (
            <ul className="ad-deadlines">
              <Fact icon="swap" label="Schedule-swap deadline" value={shortDate(term?.scheduleSwapDeadline)} state={deadlineState(term?.scheduleSwapDeadline)} />
              <Fact icon="flag" label="Term ends" value={shortDate(term?.termEnd)} state={deadlineState(term?.termEnd)} />
              <Fact icon="sync" label="Calendar sync" value={calendar === undefined ? '—' : calendar?.connected ? 'Connected' : 'Not connected'} />
            </ul>
          )}
          <Link to="/student/schedule" className="ad-btn ad-btn--primary ad-panel__cta">
            My schedule
          </Link>
        </section>
      </div>
    </div>
  );
}
