import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import adminService from '../../services/adminService';
import { extraHoursService } from '../../services/extraHoursService';
import { graduationService } from '../../services/graduationService';
import { scheduleService } from '../../services/scheduleService';
import '../administrator/adminOverview.css';

// Advising student home, same design as the Administrator and Coordinator dashboards (1366x768, no scrolling):
//  1. greeting with today's date
//  2. one strip of the main facts (each links to its page)
//  3. two columns: where my schedule, payments and graduation stand (wide) and my deadlines and advisor (narrow)
const DAY = 24 * 60 * 60 * 1000;

const norm = (s) => String(s || '').trim().toLowerCase();
const many = (n, one, more) => (n === 1 ? one : more);
const unwrap = (res) => res?.data?.data ?? res?.data ?? res;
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

// What the schedule status means for the student, as one sentence (system-derived, read-only)
function scheduleSentence(status) {
  switch (norm(status)) {
    case 'draft':
      return 'Your advisor is preparing your schedule';
    case 'reopened':
      return 'Your advisor reopened your schedule to revise it';
    case 'ready for student review':
      return 'Your schedule is ready for you to review';
    case 'change request pending':
      return 'Your slot-change request is being reviewed';
    case 'pending approval':
      return 'Your schedule is waiting for the Coordinator to approve a change';
    case 'awaiting payment choice':
      return 'Your extra hours were approved, choose to pay now or defer';
    case 'deferred to next installment':
    case 'ready to process':
      return 'Your schedule is settled and about to be finalized';
    case 'processed':
      return 'Your schedule is final, you can view and download it';
    default:
      return 'Your advisor has not started your schedule yet';
  }
}

// Simple line icons (Lucide, 24px grid, stroke follows the text colour)
const ICONS = {
  book: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5v14zM20 17v4H6.5A2.5 2.5 0 0 1 4 18.5',
  award: 'M18 8a6 6 0 1 1-12 0 6 6 0 0 1 12 0zM15.477 12.89 17 22l-5-3-5 3 1.523-9.11',
  wallet: 'M20 7H5a2 2 0 0 1 0-4h13v4M3 5v14a2 2 0 0 0 2 2h15V7M16 14h.01',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
  calendar: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
  flag: 'M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7',
  user: 'M17 8a5 5 0 1 1-10 0 5 5 0 0 1 10 0zM20 21a8 8 0 0 0-16 0'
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

export default function AdvisingStudentDashboard({ profile }) {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const walletId = user?.studentId;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      const results = await Promise.allSettled([
        adminService.getCurrentTerm(),
        extraHoursService.getMyRequests(),
        scheduleService.getMySlotRequests(),
        graduationService.getMyPlan(),
        graduationService.getMyExitExamRequests(),
        walletId ? api.get(`/wallet/history/${walletId}`) : Promise.resolve(null)
      ]);
      if (cancelled) return;
      const ok = (i) => results[i].status === 'fulfilled';
      const val = (i) => (ok(i) ? results[i].value : undefined);
      const requests = ok(1) ? val(1)?.data?.requests || val(1)?.requests || [] : undefined;
      const slotRows = ok(2) ? unwrap(val(2)) : undefined;
      const exitRows = val(4);
      setData({
        term: val(0),
        extraPending: requests?.filter((r) => r.status === 'PENDING').length,
        toPay: requests?.filter((r) => r.status === 'APPROVED' && r.settlementStatus !== 'PAID' && r.settlementStatus !== 'DEFERRED').length,
        slotPending: Array.isArray(slotRows) ? slotRows.filter((r) => norm(r.status) === 'pending').length : undefined,
        plan: ok(3) ? val(3) || null : undefined,
        exitPending: Array.isArray(exitRows) ? exitRows.filter((r) => r.status === 'PENDING').length : undefined,
        wallet: ok(5) && walletId ? unwrap(val(5)) : undefined,
        failed: results.some((r) => r.status === 'rejected')
      });
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [walletId, attempt]);

  const firstName = profile.name?.trim().split(/\s+/)[0] || 'there';
  const { term, extraPending, toPay, slotPending, plan, exitPending, wallet, failed } = data || {};
  const balance = wallet?.balance;
  const onProbation = profile.academicStanding === 'PROBATION';
  const waiting = [slotPending, extraPending, exitPending].reduce((sum, n) => sum + (n || 0), 0);
  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const missing = 'Could not load this';
  const count = (n, text) => (typeof n === 'number' ? text(n) : missing);

  // where everything stands, as plain sentences grouped by topic
  const sections = [
    {
      title: 'My schedule',
      rows: [
        { key: 'status', to: '/student/schedule', text: scheduleSentence(profile.scheduleStatus) },
        { key: 'slots', to: '/student/schedule', text: count(slotPending, (n) => `${n} slot-change ${many(n, 'request is', 'requests are')} waiting for a decision`) }
      ]
    },
    {
      title: 'Extra hours',
      rows: [
        { key: 'extra', to: '/student/extra-hours', text: count(extraPending, (n) => `${n} extra-hours ${many(n, 'request is', 'requests are')} waiting for the Coordinator`) },
        { key: 'pay', to: '/student/extra-hours', text: count(toPay, (n) => `${n} approved ${many(n, 'charge needs', 'charges need')} you to pay now or defer`) }
      ]
    },
    {
      title: 'Graduation',
      rows: [
        {
          key: 'plan',
          to: '/student/graduation',
          text: plan === undefined ? missing : plan ? 'Your graduation plan was accepted' : 'Your graduation plan is not available yet'
        },
        { key: 'exit', to: '/student/graduation', text: count(exitPending, (n) => `${n} exit-exam ${many(n, 'request is', 'requests are')} waiting for a decision`) }
      ]
    }
  ];
  const rowsTemplate = sections.map((s) => `auto repeat(${s.rows.length}, 1fr)`).join(' ');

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
            <Stat to="/student/profile" icon="book" label="Semester" value={profile.currentSemester ?? '—'} />
            <Stat to="/student/academic-records" icon="award" label="Standing" value={onProbation ? 'Probation' : 'Good'} />
            <Stat to="/student/wallet" icon="wallet" label="Wallet (EGP)" value={typeof balance === 'number' ? balance.toLocaleString('en-US') : '—'} />
            <Stat to="/student/requests" icon="clock" label="Requests waiting" value={waiting} />
          </>
        )}
      </nav>

      {/* 3. Two columns that fill the rest of the screen */}
      <div className="ad-cols">
        <section className="ad-card ad-panel" aria-labelledby="sd-status">
          <header className="ad-panel__head">
            <div>
              <h2 id="sd-status" className="ad-panel__title">Where things stand</h2>
              <p className="ad-panel__sub">Your schedule, payments and graduation</p>
            </div>
            <Link to="/student/requests" className="ad-btn">My requests</Link>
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

        <section className="ad-card ad-panel" aria-labelledby="sd-term">
          <header className="ad-panel__head">
            <div>
              <h2 id="sd-term" className="ad-panel__title">{term ? term.name : 'Academic term'}</h2>
              <p className="ad-panel__sub">Your deadlines and advisor</p>
            </div>
          </header>
          {loading ? (
            <div className="ad-skeletons">{[0, 1, 2].map((i) => <span key={i} className="ad-skeleton" />)}</div>
          ) : (
            <ul className="ad-deadlines">
              <Fact icon="clock" label="Advising deadline" value={shortDate(term?.advisingDeadline)} state={deadlineState(term?.advisingDeadline)} />
              <Fact icon="flag" label="Term ends" value={shortDate(term?.termEnd)} state={deadlineState(term?.termEnd)} />
              <Fact icon="user" label="Your advisor" value={profile.advisor?.name || 'Not assigned yet'} />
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
