import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import coordinatorService from '../../services/coordinatorService';
import adminService from '../../services/adminService';
import { graduationService } from '../../services/graduationService';
import { mandatoryCourseService } from '../../services/mandatoryCourseService';
import CoordinatorLayout from '../../components/coordinator/CoordinatorLayout';
import DashboardHero, { GoArrow, recallDashboard, useRememberDashboard } from '../administrator/DashboardHero';
import '../administrator/adminOverview.css';

// Coordinator dashboard (requirement 122):
//  - the workflow statuses per student type with their student counts; a row opens the Students page
//    filtered to that type and status, where each student's status and blocking step are listed
//  - requests awaiting action per request type (a row opens that request page) and the ones waiting longest;
//    the full list grouped by student type, request type and Advisor is on the Pending Work page
// Statuses are system-derived from completed actions; this page only reads them and never edits them.
const DAY = 24 * 60 * 60 * 1000;

// The statuses listed even when empty, in workflow order (req 122: open and completed normal-student swaps, and
// the advising draft, review, change-request, approval, settlement and processing states). Swap Withdrawn and
// Swap Expired are left out: their rows appear only when a student is in them.
const ADVISING_STATUSES = [
  'Not Started', 'Draft', 'Reopened', 'Ready for Student Review', 'Change Request Pending', 'Pending Approval',
  'Awaiting Payment Choice', 'Deferred to Next Installment', 'Ready to Process', 'Processed'
];
const NORMAL_STATUSES = ['Not Assigned', 'Schedule Assigned', 'Swap Request Open', 'Swap Completed'];

const REQUEST_TYPES = {
  slot: { label: 'Slot-change requests', one: 'Slot change', to: '/coordinator/requests/slot-changes' },
  extra: { label: 'Extra-hours requests', one: 'Extra hours', to: '/coordinator/requests/extra-hours' },
  mandatory: { label: 'Mandatory-course removals', one: 'Mandatory removal', to: '/coordinator/requests/mandatory-removal' },
  exit: { label: 'Exit-exam requests', one: 'Exit exam', to: '/coordinator/requests/exit-exams' },
  plan: { label: 'Graduation plans', one: 'Graduation plan', to: '/coordinator/graduation-plans' }
};

const isPending = (r) => ['PENDING', 'OPEN'].includes(String(r?.status || '').toUpperCase()); // same rule as Pending Work
const list = (v) => (Array.isArray(v) ? v : Array.isArray(v?.items) ? v.items : Array.isArray(v?.data) ? v.data : undefined);
const shortDate = (value) => {
  const d = value ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};
const passed = (value) => {
  const d = value ? new Date(value) : null;
  return Boolean(d && !Number.isNaN(d.getTime()) && d.getTime() < Date.now() - DAY / 2);
};
const typeLabel = (t) => (t === 'NORMAL' ? 'Normal students' : 'Advising students');

// One request, whatever endpoint it came from
const toRequest = (type) => (r) => ({
  id: `${type}-${r._id || r.id}`,
  type,
  student: r.student?.user?.fullName || r.studentName || r.student?.fullName || 'Unknown student',
  studentId: r.student?.studentId || r.studentId || '',
  // only advising students have advisors and these request types, so a missing type means advising
  studentType: r.student?.studentType || 'ADVISING',
  advisor: r.advisor?.user?.fullName || r.advisorName || r.advisor?.fullName || 'No advisor',
  // plans send submittedOn, slot changes and mandatory removals submittedAt, the rest createdAt
  date: r.submittedOn || r.submittedAt || r.createdAt
});

export default function CoordinatorDashboard() {
  const { user } = useAuth();
  const cacheKey = `coordinator:${user?._id || user?.id || ''}`;
  const [data, setData] = useState(() => recallDashboard(cacheKey));
  const [loading, setLoading] = useState(() => !recallDashboard(cacheKey));
  useRememberDashboard(cacheKey, data);
  const [attempt, setAttempt] = useState(0);

  // how many "Waiting longest" rows fit in the requests panel without scrolling (follows the screen height)
  const reqBox = useRef(null);
  const [fit, setFit] = useState(3);
  useEffect(() => {
    const box = reqBox.current;
    if (!box || typeof ResizeObserver === 'undefined') return undefined;
    const measure = () => {
      const style = getComputedStyle(box);
      if (style.overflowY === 'visible') {
        setFit(4);
        return;
      }
      const groupsEl = box.querySelector('.cd2-zero--one');
      const free = box.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - (groupsEl?.offsetHeight || 0);
      const head = box.querySelector('.cd2-oldest-wrap .cd2-track__title');
      const room = free - 20 - (head ? head.offsetHeight + 8 : 30);
      const rowH = box.querySelector('.cd2-oldest-wrap .cd2-req')?.offsetHeight || 52;
      setFit(Math.max(0, Math.min(4, Math.floor(room / rowH))));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => ro.disconnect();
  }, [loading, data]);

  useEffect(() => {
    let cancelled = false;
    if (!recallDashboard(cacheKey) || attempt > 0) setLoading(true);
    (async () => {
      const results = await Promise.allSettled([
        coordinatorService.getStudents(),
        adminService.getCurrentTerm(),
        coordinatorService.getSlotChangeRequests(),
        coordinatorService.getExtraHoursRequests(),
        mandatoryCourseService.getMandatoryRemovalRequests({ status: 'PENDING', limit: 100 }),
        coordinatorService.getExitExamRequests(),
        graduationService.getSubmittedPlans({ status: 'SUBMITTED', limit: 100 })
      ]);
      if (cancelled) return;
      const val = (i) => (results[i].status === 'fulfilled' ? results[i].value : undefined);
      const pendingOf = (i, type, filter = true) => (list(val(i)) || []).filter((r) => !filter || isPending(r)).map(toRequest(type));
      setData({
        students: list(val(0)),
        term: val(1),
        requests: [
          ...pendingOf(2, 'slot'),
          ...pendingOf(3, 'extra'),
          ...pendingOf(4, 'mandatory'),
          ...pendingOf(5, 'exit'),
          ...pendingOf(6, 'plan', false) // already filtered to SUBMITTED by the server
        ],
        failedRequests: [2, 3, 4, 5, 6].some((i) => results[i].status === 'rejected'),
        failed: results.some((r) => r.status === 'rejected')
      });
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const firstName = (user?.name || user?.fullName || 'Coordinator').trim().split(/\s+/)[0];
  const { students, term, requests = [], failed, failedRequests } = data || {};

  // Every status per student type with how many students are in it
  const tracks = useMemo(() => {
    const build = (type, order, fallback) => {
      const group = (students || []).filter((s) => s.studentType === type);
      const rows = order.map((status) => ({ status, n: 0 }));
      group.forEach((s) => {
        const status = s.workflowStatus || fallback;
        let row = rows.find((r) => r.status === status);
        if (!row) rows.push((row = { status, n: 0 })); // a status the list does not know still shows
        row.n += 1;
      });
      // statuses with students first, then the empty ones
      return { type, total: group.length, rows: [...rows.filter((r) => r.n), ...rows.filter((r) => !r.n)] };
    };
    return [build('ADVISING', ADVISING_STATUSES, 'Not Started'), build('NORMAL', NORMAL_STATUSES, 'Not Assigned')];
  }, [students]);

  // Requests per type, busiest first; every type shows, even at 0
  const byType = useMemo(() => {
    const rows = Object.entries(REQUEST_TYPES).map(([key, t]) => ({ key, ...t, n: requests.filter((r) => r.type === key).length }));
    return [...rows.filter((r) => r.n).sort((a, b) => b.n - a.n), ...rows.filter((r) => !r.n)];
  }, [requests]);

  const oldest = useMemo(
    () => [...requests].sort((a, b) => new Date(a.date) - new Date(b.date)).slice(0, fit),
    [requests, fit]
  );
  const oldestDate = requests.reduce((min, r) => (r.date && (!min || new Date(r.date) < new Date(min)) ? r.date : min), null);

  // A friendly line under the greeting that changes with the day, so the page feels a little alive
  const summary = (() => {
    const t = term?.name || 'this term';
    if (!loading && requests.length === 0) return `Nothing is waiting on you in ${t}. Enjoy the quiet while it lasts.`;
    const lines = [
      `New week, fresh start. Here's where ${t} stands.`,
      `Let's keep ${t} moving. Here's what's on your desk.`,
      `A good day to clear a few requests. Here's ${t} at a glance.`,
      `Halfway through the week already. Here's where ${t} stands.`,
      `One small push and the week is done. Here's ${t} today.`,
      `Weekend's close. Here's a quick look at ${t}.`,
      `A calm day to catch up. Here's where ${t} stands.`
    ];
    return lines[new Date().getDay()];
  })();

  const skeleton = <div className="ad-skeletons">{[0, 1, 2, 3].map((i) => <span key={i} className="ad-skeleton" />)}</div>;
  // opens the Students page already filtered to one type and status
  const statusLink = (type, status) => `/coordinator/students?studentType=${type}&workflowStatus=${encodeURIComponent(status)}`;

  return (
    <CoordinatorLayout>
      <div className="ad-page cd2-page" aria-busy={loading}>
        {failed && !loading && (
          <div className="ad-error" role="alert">
            <span>Some information could not be loaded.</span>
            <button type="button" className="ad-retry" onClick={() => setAttempt((n) => n + 1)}>
              Try again
            </button>
          </div>
        )}

        {/* Welcome band, shared with the other dashboards */}
        <DashboardHero name={firstName} line={summary} loading={loading} />

        <div className="cd2-cols">
          {/* Every workflow status per student type; a row opens the Students page filtered to it */}
          <section className="ad-card cd2-panel" aria-labelledby="cd2-status">
            <header className="cd2-panel__head cd2-panel__head--sub">
              <div>
                <h2 id="cd2-status" className="cd2-panel__title">Students</h2>
                {/* both deadlines on one quiet line under the title; they decide whether these students can still move */}
                {!loading && term && (
                  <p className="cd2-panel__sub">
                    {/* short wording so it stays on one line: "Deadlines: advising passed Nov 19, swap passed Nov 2" */}
                    Deadlines:{' '}
                    {[
                      { label: 'advising', value: term.advisingDeadline },
                      { label: 'swap', value: term.scheduleSwapDeadline }
                    ].filter((d) => d.value).map((d, i) => (
                      <React.Fragment key={d.label}>
                        {i > 0 && ', '}
                        {d.label} {passed(d.value)
                          ? <><span className="cd2-passed">passed</span> {shortDate(d.value)}</>
                          : <>on {shortDate(d.value)}</>}
                      </React.Fragment>
                    ))}
                  </p>
                )}
              </div>
            </header>
            {loading ? skeleton : !students ? (
              <p className="ad-empty">Could not load the students.</p>
            ) : (
              <div className="cd2-scroll cd2-scroll--line cd2-scroll--status">
                {tracks.map((track) => {
                  return (
                    <div key={track.type} className="cd2-track">
                      <h3 className="cd2-track__title">{typeLabel(track.type)} ({track.total})</h3>
                      <ul className="cd2-zero cd2-zero--roomy">
                        {track.rows.map((r) => (
                          <li key={r.status}>
                            <Link to={statusLink(track.type, r.status)} className={`cd2-status${r.n ? '' : ' is-zero'}`}>
                              <span>{r.status}</span>
                              <span className={`cd2-count${r.n ? '' : ' cd2-count--zero'}`}>{r.n}</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Requests per type (a row opens that request page) and the ones waiting longest */}
          <section className="ad-card cd2-panel" aria-labelledby="cd2-requests">
            <header className="cd2-panel__head cd2-panel__head--sub">
              <div>
                <h2 id="cd2-requests" className="cd2-panel__title">Requests awaiting action</h2>
                {/* one quiet line, matching the status card, so both card dividers line up */}
                {!loading && (
                  <p className="cd2-panel__sub">
                    {requests.length === 0
                      ? '0 requests waiting for your decision'
                      : `${requests.length} waiting for your decision, the oldest since ${shortDate(oldestDate)}`}
                  </p>
                )}
              </div>
            </header>
            {loading ? skeleton : failedRequests && requests.length === 0 ? (
              <p className="ad-empty">Could not load the requests.</p>
            ) : (
              <div className="cd2-scroll cd2-scroll--line" ref={reqBox}>
                <ul className="cd2-zero cd2-zero--one">
                  {byType.map((t) => (
                    <li key={t.key}>
                      <Link to={t.to} className={`cd2-status${t.n ? '' : ' is-zero'}`}>
                        <span>{t.label}</span>
                        <span className={`cd2-count${t.n ? '' : ' cd2-count--zero'}`}>{t.n}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
                {requests.length > 0 && fit > 0 && (
                  <div className="cd2-oldest cd2-oldest-wrap">
                    <h3 className="cd2-track__title">Waiting longest</h3>
                    <ul className="cd2-reqlist">
                      {oldest.map((r) => {
                        const days = Math.max(0, Math.floor((Date.now() - new Date(r.date)) / DAY));
                        return (
                          <li key={r.id}>
                            {/* the whole row opens the request's page; the arrow shows it goes somewhere */}
                            <Link to={REQUEST_TYPES[r.type].to} className="cd2-req cd2-req--link cd2-req--go">
                              <span className="cd2-req__main">
                                <span className="cd2-req__who">{r.student}</span>
                                <span className="cd2-muted">
                                  {[REQUEST_TYPES[r.type].one, r.studentId, `waiting ${days} ${days === 1 ? 'day' : 'days'}`].filter(Boolean).join(' · ')}
                                </span>
                              </span>
                              <GoArrow />
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </CoordinatorLayout>
  );
}
