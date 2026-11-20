import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import adminService from '../../services/adminService';
import { userService } from '../../services/userService';
import { activitylogService } from '../../services/activitylogService';
import { extraHoursService } from '../../services/extraHoursService';
import './adminOverview.css';

// Administrator home, built for a 1366x768 laptop with no scrolling:
//  1. greeting with today's date
//  2. one horizontal strip of the main numbers (each links to its page)
//  3. two columns: recent schedule activity (wide) and this term's deadlines (narrow)
const ROWS = 5;
const DAY = 24 * 60 * 60 * 1000;

const list = (value) => (Array.isArray(value) ? value : Array.isArray(value?.data) ? value.data : undefined);
const num = (n) => (typeof n === 'number' ? n.toLocaleString('en-US') : '—');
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
const initials = (name) =>
  String(name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');

// Simple line icons (24px grid, stroke follows the text colour)
const ICONS = {
  users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  student: 'M22 10 12 5 2 10l10 5 10-5zM6 12v5c3 2 9 2 12 0v-5',
  book: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5v14zM20 17v4H6.5A2.5 2.5 0 0 1 4 18.5',
  layers: 'M12 2 2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5',
  wallet: 'M20 7H5a2 2 0 0 1 0-4h13v4M3 5v14a2 2 0 0 0 2 2h15V7M16 14h.01',
  calendar: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
  swap: 'M17 1l4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 23l-4-4 4-4M21 13v2a4 4 0 0 1-4 4H3',
  flag: 'M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7'
};
function Icon({ name }) {
  return (
    <svg className="ad-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={ICONS[name]} />
    </svg>
  );
}

function Stat({ to, icon, label, value, note, tone }) {
  return (
    <Link to={to} className="ad-stat">
      <span className="ad-stat__icon"><Icon name={icon} /></span>
      <span className="ad-stat__copy">
        <span className="ad-stat__label">{label}</span>
        <span className="ad-stat__value">{value}</span>
        {note && <span className={`ad-stat__note${tone ? ` is-${tone}` : ''}`}>{note}</span>}
      </span>
    </Link>
  );
}

function Deadline({ icon, label, value, state }) {
  return (
    <li className="ad-deadline">
      <span className="ad-stat__icon"><Icon name={icon} /></span>
      <span className="ad-deadline__copy">
        <span className="ad-deadline__label">{label}</span>
        <span className="ad-deadline__date">{shortDate(value)}</span>
      </span>
      {state && <span className={`ad-chip is-${state.tone}`}>{state.text}</span>}
    </li>
  );
}

export default function AdminDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      const results = await Promise.allSettled([
        adminService.getCurrentTerm(),
        userService.getAllUsers(),
        activitylogService.getAll(),
        adminService.getStudents(),
        adminService.getCourses({ includeInactive: true }),
        extraHoursService.getFinancialRecords()
      ]);
      const val = (i) => (results[i].status === 'fulfilled' ? results[i].value : undefined);
      let offerings;
      if (val(0)?._id) {
        try {
          offerings = await adminService.getCourseOfferings(val(0)._id);
        } catch {
          offerings = undefined;
        }
      }
      if (cancelled) return;
      setData({
        term: val(0),
        users: list(val(1)),
        activity: list(val(2)),
        students: list(val(3)),
        courses: list(val(4)),
        finance: list(val(5)),
        offerings,
        failed: results.some((r) => r.status === 'rejected')
      });
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const name = user?.name || user?.fullName || 'Administrator';
  const firstName = name.trim().split(/\s+/)[0];
  const { term, users, activity, students, courses, finance, offerings, failed } = data || {};
  const payments = finance?.filter((r) => ['PAID', 'DEFERRED', 'REFUNDED', 'CANCELLED'].includes(r.settlementStatus));
  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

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
          <p className="ad-head__sub">
            {loading ? 'Loading the latest…' : term ? "Here's what's happening." : 'No academic term is active yet.'}
          </p>
        </div>
        <span className="ad-date">
          <Icon name="calendar" />
          {today}
        </span>
      </header>

      {/* 2. Main numbers in one strip; each opens its page */}
      <nav className="ad-card ad-strip" aria-label="Overview">
        {loading ? (
          [0, 1, 2, 3, 4].map((i) => <span key={i} className="ad-skeleton" />)
        ) : (
          <>
            <Stat to="/admin/students" icon="student" label="Students" value={num(students?.length)} />
            <Stat to="/admin/users" icon="users" label="Users" value={num(users?.length)} />
            <Stat to="/admin/courses" icon="book" label="Course catalog" value={num(courses?.length)} />
            <Stat to="/admin/offerings" icon="layers" label="Offerings" value={num(offerings?.length)} />
            <Stat to="/admin/extra-hours-financials" icon="wallet" label="Extra hours" value={num(payments?.length)} />
          </>
        )}
      </nav>

      {/* 3. Two columns that fill the rest of the screen */}
      <div className="ad-cols">
        <section className="ad-card ad-panel" aria-labelledby="ad-activity">
          <header className="ad-panel__head">
            <div>
              <h2 id="ad-activity" className="ad-panel__title">Recent activity</h2>
              <p className="ad-panel__sub">Schedules processed or reopened by staff</p>
            </div>
            <Link to="/admin/activity" className="ad-btn">View all</Link>
          </header>
          {loading ? (
            <div className="ad-skeletons">{[0, 1, 2].map((i) => <span key={i} className="ad-skeleton" />)}</div>
          ) : !activity ? (
            <p className="ad-empty">Recent activity could not be loaded.</p>
          ) : activity.length === 0 ? (
            <p className="ad-empty">No schedules have been processed or reopened yet.</p>
          ) : (
            <ul className="ad-feed">
              {activity.slice(0, ROWS).map((a) => {
                const student = a.studentId?.user?.fullName || a.studentId?.studentId || 'a student';
                return (
                  <li key={a._id} className="ad-feed__item">
                    <span className="ad-feed__dot" aria-hidden="true" />
                    <span className="ad-feed__text">
                      {a.userId?.fullName || 'Staff'} {a.action === 'REOPENED' ? 'reopened' : 'processed'} <strong>{student}</strong>&apos;s schedule
                    </span>
                    <span className="ad-feed__date">{shortDate(a.actionDate)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="ad-card ad-panel" aria-labelledby="ad-term">
          <header className="ad-panel__head">
            <div>
              <h2 id="ad-term" className="ad-panel__title">{term ? term.name : 'Academic term'}</h2>
              <p className="ad-panel__sub">{term ? 'Deadlines for this term' : 'Nothing scheduled yet'}</p>
            </div>
          </header>
          {loading ? (
            <div className="ad-skeletons">{[0, 1, 2].map((i) => <span key={i} className="ad-skeleton" />)}</div>
          ) : term ? (
            <ul className="ad-deadlines">
              <Deadline icon="clock" label="Advising deadline" value={term.advisingDeadline} state={deadlineState(term.advisingDeadline)} />
              <Deadline icon="swap" label="Schedule-swap deadline" value={term.scheduleSwapDeadline} state={deadlineState(term.scheduleSwapDeadline)} />
              <Deadline icon="flag" label="Term ends" value={term.termEnd} state={deadlineState(term.termEnd)} />
            </ul>
          ) : (
            <p className="ad-empty">Create the academic term to open the advising season.</p>
          )}
          <Link to="/admin/terms" className="ad-btn ad-btn--primary ad-panel__cta">
            {term ? 'Manage terms' : 'Create a term'}
          </Link>
        </section>
      </div>
    </div>
  );
}
