import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { advisorService } from '../../services/advisorService';
import adminService from '../../services/adminService';
import { graduationService } from '../../services/graduationService';
import { isReturned } from '../../utils/graduationFormat';
import '../administrator/adminOverview.css';

// Advisor home, same design as the other dashboards (1366x768, no scrolling):
//  1. greeting with today's date
//  2. one strip of the main numbers (each links to its page)
//  3. two columns: what needs the advisor's action, as sentences (wide) and this term's deadlines (narrow)
const DAY = 24 * 60 * 60 * 1000;

const norm = (s) => String(s || '').trim().toLowerCase();
const isPending = (r) => norm(r?.status) === 'pending';
const many = (n, one, more) => (n === 1 ? one : more);
const num = (n) => (typeof n === 'number' ? n.toLocaleString('en-US') : '—');
const statusIs = (student, ...labels) => labels.some((l) => norm(student.workflowStatus || 'Not Started') === norm(l));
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

// Simple line icons (Lucide, 24px grid, stroke follows the text colour)
const ICONS = {
  group: 'M15 8a5 5 0 1 1-10 0 5 5 0 0 1 10 0zM18 21a8 8 0 0 0-16 0M22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3',
  check: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9 12l2 2 4-4',
  pen: 'M12 20h9M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
  calendar: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
  inbox: 'M22 12h-6l-2 3h-4l-2-3H2M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z',
  flag: 'M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7'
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

// one line in the term card: an icon, a label, a value and an optional soft status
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

export default function AdvisorDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      const results = await Promise.allSettled([
        advisorService.getAdvisorStudents(),
        adminService.getCurrentTerm(),
        advisorService.getSlotChangeRequests(),
        graduationService.getSubmittedPlans({ includeDrafts: true, limit: 100 }),
        advisorService.getExtraHoursRequests(),
        advisorService.getExitExamRequests()
      ]);
      if (cancelled) return;
      const val = (i) => (results[i].status === 'fulfilled' ? results[i].value : undefined);
      const arr = (v) => (Array.isArray(v) ? v : undefined);
      setData({
        students: arr(val(0)),
        term: val(1),
        slotChanges: arr(val(2)),
        plans: val(3),
        extraHours: arr(val(4)),
        exitExams: arr(val(5)),
        failed: results.some((r) => r.status === 'rejected')
      });
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const firstName = (user?.name || user?.fullName || '').trim().split(/\s+/)[0] || 'Advisor';
  const { students, term, slotChanges, plans, extraHours, exitExams, failed } = data || {};
  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

  // The exit-exam list is not limited to this advisor, so keep only the requests this advisor made
  const myAdvisorId = String(students?.[0]?.advisor?._id || '');
  const myUserId = String(user?.id || user?._id || '');
  const ownsRequest = (r) => {
    const advisorId = String(r.advisor?._id || r.advisor || '');
    const advisorUserId = String(r.advisor?.user?._id || '');
    return (myAdvisorId && advisorId === myAdvisorId) || (myUserId && advisorUserId === myUserId);
  };

  const by = (...labels) => students?.filter((s) => statusIs(s, ...labels)).length;
  const notStarted = by('Not Started');
  const drafting = by('Draft', 'Reopened');
  const readyToProcess = by('Ready to Process');
  const processed = by('Processed');
  const slotPending = slotChanges?.filter(isPending).length;
  const returnedPlans = plans?.items?.filter(isReturned).length;
  const [plansSent, extraSent, exitSent] = [plans?.counts?.SUBMITTED, extraHours?.filter(isPending).length, exitExams?.filter((r) => isPending(r) && ownsRequest(r)).length];
  const sentTotal = [plansSent, extraSent, exitSent].every((n) => typeof n === 'number') ? plansSent + extraSent + exitSent : undefined;

  const toDo = [notStarted, drafting, readyToProcess, slotPending, returnedPlans].reduce((a, n) => a + (n || 0), 0);
  const missing = 'Could not load this';
  const say = (n, text) => (typeof n === 'number' ? text(n) : missing);

  // what needs the advisor, as plain sentences grouped by topic
  const sections = [
    {
      title: 'Schedules',
      rows: [
        { key: 'start', to: '/advisor/students', text: say(notStarted, (n) => `${n} ${many(n, 'student has', 'students have')} no draft schedule yet`) },
        { key: 'draft', to: '/advisor/students', text: say(drafting, (n) => `${n} ${many(n, 'draft is', 'drafts are')} not yet shared with the student`) },
        { key: 'process', to: '/advisor/students', text: say(readyToProcess, (n) => `${n} ${many(n, 'schedule is', 'schedules are')} ready for you to process`) }
      ]
    },
    {
      title: 'Requests and plans',
      rows: [
        { key: 'slots', to: '/advisor/requests/slot-changes', text: say(slotPending, (n) => `${n} slot-change ${many(n, 'request needs', 'requests need')} your decision`) },
        { key: 'returned', to: '/advisor/graduation-plans', text: say(returnedPlans, (n) => `${n} graduation ${many(n, 'plan was', 'plans were')} returned by the Coordinator`) }
      ]
    }
  ];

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

      {/* 2. Main numbers in one strip; each opens its page */}
      <nav className="ad-card ad-strip" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }} aria-label="Overview">
        {loading ? (
          [0, 1, 2, 3].map((i) => <span key={i} className="ad-skeleton" />)
        ) : (
          <>
            <Stat to="/advisor/students" icon="group" label="My students" value={num(students?.length)} />
            <Stat to="/advisor/students" icon="pen" label="Still open" value={num(students ? students.length - processed : undefined)} />
            <Stat to="/advisor/students" icon="check" label="Processed" value={num(processed)} />
            <Stat to="/advisor/requests" icon="inbox" label="Needs your action" value={num(toDo)} />
          </>
        )}
      </nav>

      {/* 3. Two columns that fill the rest of the screen */}
      <div className="ad-cols">
        <section className="ad-card ad-panel" aria-labelledby="av-action">
          <header className="ad-panel__head">
            <div>
              <h2 id="av-action" className="ad-panel__title">Needs your action</h2>
              <p className="ad-panel__sub">Your students' schedules and requests</p>
            </div>
            <Link to="/advisor/students" className="ad-btn">My students</Link>
          </header>
          {loading ? (
            <div className="ad-skeletons">{[0, 1, 2].map((i) => <span key={i} className="ad-skeleton" />)}</div>
          ) : (
            <div className="ad-groups">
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

        <section className="ad-card ad-panel" aria-labelledby="av-term">
          <header className="ad-panel__head">
            <div>
              <h2 id="av-term" className="ad-panel__title">{term ? term.name : 'Academic term'}</h2>
              <p className="ad-panel__sub">Deadlines for this term</p>
            </div>
          </header>
          {loading ? (
            <div className="ad-skeletons">{[0, 1, 2].map((i) => <span key={i} className="ad-skeleton" />)}</div>
          ) : (
            <ul className="ad-deadlines">
              <Fact icon="clock" label="Advising deadline" value={shortDate(term?.advisingDeadline)} state={deadlineState(term?.advisingDeadline)} />
              <Fact icon="flag" label="Term ends" value={shortDate(term?.termEnd)} state={deadlineState(term?.termEnd)} />
              <Fact icon="inbox" label="Awaiting Coordinator decision" value={typeof sentTotal === 'number' ? `${sentTotal} ${many(sentTotal, 'request', 'requests')}` : '—'} />
            </ul>
          )}
          <Link to="/advisor/schedule-builder" className="ad-btn ad-btn--primary ad-panel__cta">
            Schedule builder
          </Link>
        </section>
      </div>
    </div>
  );
}
