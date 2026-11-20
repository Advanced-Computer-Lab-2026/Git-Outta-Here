import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import coordinatorService from '../../services/coordinatorService';
import adminService from '../../services/adminService';
import { graduationService } from '../../services/graduationService';
import { mandatoryCourseService } from '../../services/mandatoryCourseService';
import CoordinatorLayout from '../../components/coordinator/CoordinatorLayout';
import '../administrator/adminOverview.css';

// Coordinator home, same design as the Administrator dashboard (1366x768, no scrolling):
//  1. greeting with today's date
//  2. one strip of the main numbers (each links to its page)
//  3. two columns: requests waiting on the coordinator (wide) and this term's deadlines (narrow)
const DAY = 24 * 60 * 60 * 1000;

const num = (n) => (typeof n === 'number' ? n.toLocaleString('en-US') : '—');
const isPending = (r) => String(r?.status || '').toUpperCase() === 'PENDING';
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

// how many of a request type are waiting (`total` from the server when it pages the list)
const waitingOf = (rows, total) => (rows ? { n: typeof total === 'number' ? total : rows.length } : undefined);

// Simple line icons (24px grid, stroke follows the text colour)
const ICONS = {
  // Lucide conventions: one person, a group, a staff ID card, a person crossed out, a clock for pending
  user: 'M17 8a5 5 0 1 1-10 0 5 5 0 0 1 10 0zM20 21a8 8 0 0 0-16 0',
  group: 'M15 8a5 5 0 1 1-10 0 5 5 0 0 1 10 0zM18 21a8 8 0 0 0-16 0M22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3',
  staff: 'M16 2v2M8 2v2M17.915 22a6 6 0 0 0-12 0M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
  userX: 'M2 21a8 8 0 0 1 11.873-7M15 8a5 5 0 1 1-10 0 5 5 0 0 1 10 0zM17 17l5 5M22 17l-5 5',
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

function Deadline({ icon, label, value }) {
  const state = deadlineState(value);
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

export default function CoordinatorDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      const results = await Promise.allSettled([
        coordinatorService.getStudents(),
        coordinatorService.getAdvisors(),
        adminService.getCurrentTerm(),
        graduationService.getSubmittedPlans({ status: 'SUBMITTED', limit: 1 }),
        coordinatorService.getExtraHoursRequests(),
        mandatoryCourseService.getMandatoryRemovalRequests({ status: 'PENDING', limit: 1 }),
        coordinatorService.getExitExamRequests(),
        coordinatorService.getSlotChangeRequests()
      ]);
      if (cancelled) return;
      const val = (i) => (results[i].status === 'fulfilled' ? results[i].value : undefined);
      const arr = (v) => (Array.isArray(v) ? v : undefined);
      const mandatory = val(5);
      const mandatoryRows = Array.isArray(mandatory) ? mandatory : mandatory?.items;
      setData({
        students: arr(val(0)),
        advisors: arr(val(1)),
        term: val(2),
        // each type: how many are waiting, and the newest few to show by name
        pending: {
          slotChanges: waitingOf(arr(val(7))?.filter(isPending)),
          extraHours: waitingOf(arr(val(4))?.filter(isPending)),
          // the server filters by status, so `total` is the full pending count even past the first page
          mandatory: waitingOf(mandatoryRows?.filter(isPending), mandatory?.total),
          plans: waitingOf(val(3)?.items, val(3)?.counts?.SUBMITTED),
          exitExams: waitingOf(arr(val(6))?.filter(isPending))
        },
        failed: results.some((r) => r.status === 'rejected')
      });
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const name = user?.name || user?.fullName || 'Coordinator';
  const firstName = name.trim().split(/\s+/)[0];
  const { students, advisors, term, pending = {}, failed } = data || {};
  const advising = students?.filter((s) => s.studentType === 'ADVISING');
  const normal = students?.filter((s) => s.studentType === 'NORMAL');
  const unassigned = advising?.filter((s) => !s.advisorId || s.advisor === 'Not Assigned').length;
  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

  // each request type as a plain sentence, grouped by what it is about
  const many = (n, one, more) => (n === 1 ? one : more);
  const sections = [
    {
      title: 'Advising schedules',
      rows: [
        {
          key: 'slotChanges',
          to: '/coordinator/requests/slot-changes',
          say: (n) => [`${n} ${many(n, 'student is', 'students are')}`, ' asking to move to a different slot']
        },
        {
          key: 'extraHours',
          to: '/coordinator/requests/extra-hours',
          say: (n) => [`${n} extra-hours ${many(n, 'request', 'requests')}`, ` from advisors ${many(n, 'is', 'are')} waiting for your approval`]
        },
        {
          key: 'mandatory',
          to: '/coordinator/requests/mandatory-removal',
          say: (n) => [`${n} ${many(n, 'advisor wants', 'advisors want')}`, ' to remove a mandatory course from a schedule']
        }
      ]
    },
    {
      title: 'Graduation',
      rows: [
        {
          key: 'plans',
          to: '/coordinator/graduation-plans',
          say: (n) => [`${n} graduation ${many(n, 'plan is', 'plans are')}`, ' waiting for you to accept or reject']
        },
        {
          key: 'exitExams',
          to: '/coordinator/requests/exit-exams',
          say: (n) => [`${n} exit-exam ${many(n, 'request is', 'requests are')}`, ' waiting for your decision']
        }
      ]
    }
  ];
  const queue = sections.flatMap((x) => x.rows);
  const waiting = queue.reduce((sum, q) => sum + (pending[q.key]?.n || 0), 0);

  return (
    <CoordinatorLayout>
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
              <Stat to="/coordinator/students" icon="user" label="Advising students" value={num(advising?.length)} />
              <Stat to="/coordinator/students" icon="group" label="Normal students" value={num(normal?.length)} />
              <Stat to="/coordinator/advisors" icon="staff" label="Advisors" value={num(advisors?.length)} />
              <Stat to="/coordinator/students" icon="userX" label="No advisor" value={num(unassigned)} />
              <Stat to="/coordinator/pending-work" icon="clock" label="Waiting on you" value={num(waiting)} />
            </>
          )}
        </nav>

        {/* 3. Two columns that fill the rest of the screen */}
        <div className="ad-cols">
          <section className="ad-card ad-panel" aria-labelledby="co-queue">
            <header className="ad-panel__head">
              <div>
                <h2 id="co-queue" className="ad-panel__title">Needs your decision</h2>
                <p className="ad-panel__sub">Requests from advisors and students</p>
              </div>
              <Link to="/coordinator/pending-work" className="ad-btn">All pending work</Link>
            </header>
            {loading ? (
              <div className="ad-skeletons">{[0, 1, 2].map((i) => <span key={i} className="ad-skeleton" />)}</div>
            ) : (
              <div className="ad-groups">
                {sections.map((sec) => (
                  <section key={sec.title} className="ad-group">
                    <h3 className="ad-group__title">{sec.title}</h3>
                    <ul className="ad-group__list">
                      {sec.rows.map((q) => {
                        const n = pending[q.key]?.n;
                        const [lead, rest] = q.say(n || 0);
                        return (
                          <li key={q.key}>
                            <Link to={q.to} className={`ad-queue__row${n ? ' has-work' : ''}`}>
                              <span className="ad-queue__label">
                                {typeof n !== 'number' ? 'Could not load these requests' : (
                                  <>
                                    {lead && <strong>{lead}</strong>}
                                    {rest}
                                  </>
                                )}
                              </span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </section>

          <section className="ad-card ad-panel" aria-labelledby="co-term">
            <header className="ad-panel__head">
              <div>
                <h2 id="co-term" className="ad-panel__title">{term ? term.name : 'Academic term'}</h2>
                <p className="ad-panel__sub">{term ? 'Deadlines for this term' : 'Nothing scheduled yet'}</p>
              </div>
            </header>
            {loading ? (
              <div className="ad-skeletons">{[0, 1, 2].map((i) => <span key={i} className="ad-skeleton" />)}</div>
            ) : term ? (
              <ul className="ad-deadlines">
                <Deadline icon="clock" label="Advising deadline" value={term.advisingDeadline} />
                <Deadline icon="swap" label="Schedule-swap deadline" value={term.scheduleSwapDeadline} />
                <Deadline icon="flag" label="Term ends" value={term.termEnd} />
              </ul>
            ) : (
              <p className="ad-empty">The Administrator creates the academic term.</p>
            )}
            <Link to="/coordinator/schedule-templates" className="ad-btn ad-btn--primary ad-panel__cta">
              Schedule templates
            </Link>
          </section>
        </div>
      </div>
    </CoordinatorLayout>
  );
}
