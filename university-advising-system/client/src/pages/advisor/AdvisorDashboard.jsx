import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { advisorService } from '../../services/advisorService';
import adminService from '../../services/adminService';
import { graduationService } from '../../services/graduationService';
import { isReturned } from '../../utils/graduationFormat';
import DashboardHero, { GoArrow, dayLine, Row, useFitRows, recallDashboard, useRememberDashboard } from '../administrator/DashboardHero';
import '../administrator/adminOverview.css';

// Advisor home, same design as the Coordinator dashboard (1366x768, no scrolling):
//  1. welcome band
//  2. left: my students in every advising workflow status (system-derived, read-only)
//  3. right: what needs my action, then the students waiting on me the longest
//  Both cards use a little more spacing (cd2-scroll--airy), which shrinks on short screens.
const DAY = 24 * 60 * 60 * 1000;
const STATUSES = [
  'Not Started', 'Draft', 'Reopened', 'Ready for Student Review', 'Change Request Pending', 'Pending Approval',
  'Awaiting Payment Choice', 'Deferred to Next Installment', 'Ready to Process', 'Processed'
];
// statuses where the next step is the advisor's
const ON_ME = ['Not Started', 'Draft', 'Reopened', 'Change Request Pending', 'Ready to Process'];

const norm = (s) => String(s || '').trim().toLowerCase();
const isPending = (r) => norm(r?.status) === 'pending';
const statusOf = (s) => s.workflowStatus || 'Not Started';
const shortDate = (value) => {
  const d = value ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

// a deadline in a few words for the line under a card title: "passed Nov 19" / "on Nov 30"; only "passed"/"ended" is red
function due(value, pastVerb = 'passed', futureVerb = 'on') {
  const d = value ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) return 'not set';
  if (d.getTime() < Date.now() - DAY / 2) return <><span className="cd2-passed">{pastVerb}</span> {shortDate(value)}</>;
  return `${futureVerb} ${shortDate(value)}`;
}
export default function AdvisorDashboard() {
  const { user } = useAuth();
  const cacheKey = `advisor:${user?._id || user?.id || ''}`;
  const [data, setData] = useState(() => recallDashboard(cacheKey));
  const [loading, setLoading] = useState(() => !recallDashboard(cacheKey));
  useRememberDashboard(cacheKey, data);
  const [attempt, setAttempt] = useState(0);
  const listBox = useRef(null);

  useEffect(() => {
    let cancelled = false;
    if (!recallDashboard(cacheKey) || attempt > 0) setLoading(true);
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

  const { students, term, slotChanges, plans, extraHours, exitExams, failed } = data || {};

  // The exit-exam list is not limited to this advisor, so keep only the requests this advisor made
  const myAdvisorId = String(students?.[0]?.advisor?._id || '');
  const myUserId = String(user?.id || user?._id || '');
  const ownsRequest = (r) => {
    const advisorId = String(r.advisor?._id || r.advisor || '');
    const advisorUserId = String(r.advisor?.user?._id || '');
    return (myAdvisorId && advisorId === myAdvisorId) || (myUserId && advisorUserId === myUserId);
  };

  // every status with how many of my students are in it, busiest first, 0s after
  const rows = useMemo(() => {
    const all = STATUSES.map((status) => ({ status, n: 0 }));
    (students || []).forEach((s) => {
      let row = all.find((r) => r.status === statusOf(s));
      if (!row) all.push((row = { status: statusOf(s), n: 0 }));
      row.n += 1;
    });
    return [...all.filter((r) => r.n), ...all.filter((r) => !r.n)];
  }, [students]);

  const slotPending = slotChanges?.filter(isPending).length;
  const returnedPlans = plans?.items?.filter(isReturned).length;
  const sent = [plans?.counts?.SUBMITTED, extraHours?.filter(isPending).length, exitExams?.filter((r) => isPending(r) && ownsRequest(r)).length];
  const sentTotal = sent.every((x) => typeof x === 'number') ? sent.reduce((a, b) => a + b, 0) : undefined;

  // students whose next step is mine, the ones waiting longest first
  const waiting = useMemo(
    () => (students || [])
      .filter((s) => ON_ME.includes(statusOf(s)))
      .sort((a, b) => new Date(a.statusUpdatedAt || a.updatedAt || 0) - new Date(b.statusUpdatedAt || b.updatedAt || 0)),
    [students]
  );
  const fit = useFitRows(listBox, [loading, data], 6);
  // graduation plans by status (the list call returns a count per status)
  const planCount = (status) => (typeof plans?.counts?.[status] === 'number' ? plans.counts[status] : plans?.counts ? 0 : undefined);
  const skeleton = <div className="ad-skeletons">{[0, 1, 2, 3].map((i) => <span key={i} className="ad-skeleton" />)}</div>;

  return (
    <div className="ad-page cd2-page" aria-busy={loading}>
      {failed && !loading && (
        <div className="ad-error" role="alert">
          <span>Some information could not be loaded.</span>
          <button type="button" className="ad-retry" onClick={() => setAttempt((k) => k + 1)}>
            Try again
          </button>
        </div>
      )}

      <DashboardHero name={user?.name || user?.fullName || 'Advisor'} line={dayLine(term?.name)} loading={loading} />

      <div className="cd2-cols">
        {/* My students in every workflow status */}
        <section className="ad-card cd2-panel" aria-labelledby="av2-status">
          <header className="cd2-panel__head cd2-panel__head--sub">
            <div>
              <h2 id="av2-status" className="cd2-panel__title">My students</h2>
              {/* the deadlines on one quiet line under the title, as on the Coordinator dashboard */}
              {!loading && term && (
                <p className="cd2-panel__sub">
                  Deadlines: advising {due(term.advisingDeadline)}, term {due(term.termEnd, 'ended', 'ends')}
                </p>
              )}
            </div>
          </header>
          {loading ? skeleton : !students ? (
            <p className="ad-empty">Could not load your students.</p>
          ) : (
            <div className="cd2-scroll cd2-scroll--line cd2-scroll--plain cd2-scroll--airy cd2-scroll--oneline">
              <div className="cd2-track">
                <h3 className="cd2-track__title">Advising students ({students.length})</h3>
                <ul className="cd2-zero">
                  {rows.map((r) => <Row key={r.status} to="/advisor/students" label={r.status} count={r.n} />)}
                </ul>
              </div>
              <div className="cd2-track">
                <h3 className="cd2-track__title">Academic standing</h3>
                <ul className="cd2-zero">
                  <Row to="/advisor/students" label="Good standing" count={students.filter((x) => x.academicStanding !== 'PROBATION').length} />
                  <Row to="/advisor/students" label="On probation" count={students.filter((x) => x.academicStanding === 'PROBATION').length} />
                </ul>
              </div>
            </div>
          )}
        </section>

        {/* What needs my action, then the students waiting on me */}
        <section className="ad-card cd2-panel" aria-labelledby="av2-action">
          <header className="cd2-panel__head cd2-panel__head--sub">
            <div>
              <h2 id="av2-action" className="cd2-panel__title">Needs your action</h2>
              {!loading && (
                <p className="cd2-panel__sub">
                  {waiting.length} {waiting.length === 1 ? 'student is' : 'students are'} waiting on you
                </p>
              )}
            </div>
          </header>
          {loading ? skeleton : (
            <div className="cd2-scroll cd2-scroll--line cd2-scroll--plain cd2-scroll--airy" ref={listBox}>
              <h3 className="cd2-track__title">Requests</h3>
              <ul className="cd2-zero">
                <Row to="/advisor/requests/slot-changes" label="Slot changes to decide" count={slotPending} />
                <Row to="/advisor/requests" label="Sent to the Coordinator" count={sentTotal} />
              </ul>
              <div className="cd2-track cd2-track--next">
                <h3 className="cd2-track__title">Graduation plans</h3>
                <ul className="cd2-zero">
                  <Row to="/advisor/graduation-plans" label="Drafts" count={planCount('DRAFT')} />
                  <Row to="/advisor/graduation-plans" label="Submitted" count={planCount('SUBMITTED')} />
                  <Row to="/advisor/graduation-plans" label="Accepted" count={planCount('ACCEPTED')} />
                  <Row to="/advisor/graduation-plans" label="Returned to you" count={returnedPlans} />
                </ul>
              </div>
              {waiting.length > 0 && (
                <div className={`cd2-oldest cd2-oldest-wrap${fit ? '' : ' is-hidden'}`}>
                  <h3 className="cd2-track__title">Waiting on you</h3>
                  <ul className="cd2-reqlist">
                    {/* each row is the link, like the lists on the other dashboards */}
                    {waiting.slice(0, fit).map((s) => (
                      <li key={s._id}>
                        <Link to={`/advisor/students/${s._id}`} className="cd2-req cd2-req--link cd2-req--go">
                          <span className="cd2-req__main">
                            <span className="cd2-req__who">{s.user?.fullName || s.fullName || 'Student'}</span>
                            <span className="cd2-muted">{[statusOf(s), s.studentId, s.blockingStep && s.blockingStep !== 'None' ? s.blockingStep : null].filter(Boolean).join(', ')}</span>
                          </span>
                          <GoArrow />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
