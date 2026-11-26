import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import api from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import adminService from '../../services/adminService';
import { extraHoursService } from '../../services/extraHoursService';
import { graduationService } from '../../services/graduationService';
import { scheduleService } from '../../services/scheduleService';
import { NotificationContext } from '../../context/NotificationContext';
import DashboardHero, { NextClass, Row, componentName, upcomingClasses, useFitRows, useNow } from '../administrator/DashboardHero';
import '../administrator/adminOverview.css';

// Advising student home, same design as the Coordinator dashboard (1366x768, no scrolling):
//  1. welcome band with one sentence on where my schedule stands
//  2. left: my classes — the one happening now or next, then what comes after
//     (only once the schedule is Ready for Student Review or later; a draft is never shown, req 31)
//  3. right: deadlines on one line under the title, then my term, my latest update and my requests waiting
// Details the Profile page already shows (advisor, semester, standing, status) are left out.
const DAY = 24 * 60 * 60 * 1000;

const norm = (s) => String(s || '').trim().toLowerCase();
const unwrap = (res) => res?.data?.data ?? res?.data ?? res;
const shortDate = (value) => {
  const d = value ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};
// a deadline in a few words for the line under a card title: "passed Nov 19" / "ends Jan 12"; only "passed"/"ended" is red
function due(value, pastVerb = 'passed', futureVerb = 'on') {
  const d = value ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) return 'not set';
  if (d.getTime() < Date.now() - DAY / 2) return <><span className="cd2-passed">{pastVerb}</span> {shortDate(value)}</>;
  return `${futureVerb} ${shortDate(value)}`;
}

// What the schedule status means for the student, as one sentence (system-derived, read-only)
function scheduleSentence(status) {
  switch (norm(status)) {
    case 'draft':
      return 'Your advisor is preparing your schedule.';
    case 'reopened':
      return 'Your advisor reopened your schedule to revise it.';
    case 'ready for student review':
      return 'Your schedule is ready for you to review.';
    case 'change request pending':
      return 'Your slot-change request is being reviewed.';
    case 'pending approval':
      return 'Your schedule is waiting for the Coordinator to approve a change.';
    case 'awaiting payment choice':
      return 'Your extra hours were approved. Choose to pay now or defer.';
    case 'deferred to next installment':
    case 'ready to process':
      return 'Your schedule is settled and about to be finalized.';
    case 'processed':
      return 'Your schedule is final. You can view and download it.';
    default:
      return 'Your advisor has not started your schedule yet.';
  }
}

export default function AdvisingStudentDashboard({ profile }) {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const studentId = user?.studentId;
  const listBox = useRef(null);
  const now = useNow();

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const needsId = (run) => (studentId ? run() : Promise.resolve(null));
    (async () => {
      const results = await Promise.allSettled([
        adminService.getCurrentTerm(),
        extraHoursService.getMyRequests(),
        scheduleService.getMySlotRequests(),
        graduationService.getMyPlan(),
        graduationService.getMyExitExamRequests(),
        needsId(() => api.get(`/wallet/history/${studentId}`)),
        needsId(() => scheduleService.getWeeklySchedule(studentId)),
        needsId(() => scheduleService.getRegisteredCourses(studentId)),
        api.get('/preferences/my')
      ]);
      if (cancelled) return;
      const ok = (i) => results[i].status === 'fulfilled';
      const val = (i) => (ok(i) ? results[i].value : undefined);
      const requests = ok(1) ? val(1)?.data?.requests || val(1)?.requests || [] : undefined;
      const slotRows = ok(2) ? unwrap(val(2)) : undefined;
      const exitRows = val(4);
      // a schedule the student may not see yet comes back as 403 or 404: that is a normal state, not a failure
      const hidden = !ok(6) && [403, 404].includes(results[6].reason?.response?.status);
      setData({
        term: val(0),
        extraPending: requests?.filter((r) => r.status === 'PENDING').length,
        toPay: requests?.filter((r) => r.status === 'APPROVED' && r.settlementStatus !== 'PAID' && r.settlementStatus !== 'DEFERRED').length,
        slotPending: Array.isArray(slotRows) ? slotRows.filter((r) => norm(r.status) === 'pending').length : undefined,
        plan: ok(3) ? val(3) || null : undefined,
        exitPending: Array.isArray(exitRows) ? exitRows.filter((r) => r.status === 'PENDING').length : undefined,
        wallet: ok(5) && studentId ? unwrap(val(5)) : undefined,
        schedule: ok(6) ? unwrap(val(6)) : hidden ? null : undefined,
        registered: ok(7) ? unwrap(val(7)) : undefined,
        preferences: ok(8) ? unwrap(val(8)) || null : undefined,
        failed: results.some((r, i) => r.status === 'rejected' && !(i === 6 && hidden) && i !== 8)
      });
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [studentId, attempt]);

  const { term, extraPending, toPay, slotPending, plan, exitPending, wallet, schedule, registered, preferences, failed } = data || {};
  const balance = wallet?.balance;
  const status = profile.scheduleStatus || 'Not Started';
  const classes = useMemo(() => upcomingClasses(schedule?.slots, 8, now), [schedule, now]);
  const fit = useFitRows(listBox, [loading, data]);
  const prefDate = preferences?.updatedAt || preferences?.submittedAt || preferences?.createdAt;
  // the newest notification, from the app's notification list (bell in the top bar)
  const notes = useContext(NotificationContext)?.notifications || [];
  const latest = [...notes].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))[0];
  // classes per week and how many different courses they belong to
  const weekly = schedule?.slots?.length
    ? { classes: schedule.slots.length, courses: new Set(schedule.slots.map((x) => x.courseCode)).size }
    : null;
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

      <DashboardHero name={profile.name} line={`${scheduleSentence(status)} Here's where ${term?.name || 'this term'} stands.`} loading={loading} />

      <div className="cd2-cols">
        {/* My classes: now or next, then what comes after */}
        <section className="ad-card cd2-panel" aria-labelledby="sd2-classes">
          <header className="cd2-panel__head cd2-panel__head--sub">
            <div>
              <h2 id="sd2-classes" className="cd2-panel__title">My classes</h2>
              {/* one quiet line under the title, as on the Coordinator dashboard */}
              {!loading && (
                <p className="cd2-panel__sub">
                  {weekly ? `${weekly.classes} classes a week across ${weekly.courses} ${weekly.courses === 1 ? 'course' : 'courses'}` : 'Your weekly classes'}
                </p>
              )}
            </div>
          </header>
          {loading ? skeleton : (
            <div className="cd2-scroll cd2-scroll--line" ref={listBox}>
              {classes.length > 0 ? (
                <>
                  <NextClass item={classes[0]} now={now} />
                  {classes.length > 1 && (
                    <div className={`cd2-oldest cd2-oldest-wrap${fit ? '' : ' is-hidden'}`}>
                      <h3 className="cd2-track__title">Coming up</h3>
                      <ul className="cd2-reqlist">
                        {classes.slice(1, 1 + fit).map(({ label, slot }, i) => (
                          <li key={i} className="cd2-req">
                            <div className="cd2-req__main">
                              <span className="cd2-req__who">{slot.courseName || slot.courseCode}</span>
                              <span className="cd2-muted">
                                {[slot.courseName ? slot.courseCode : null, componentName(slot.componentType), `${label} at ${slot.startTime}`, slot.room ? `Room ${slot.room}` : null].filter(Boolean).join(' · ')}
                              </span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              ) : (
                <p className="cd2-muted cd2-allclear">
                  {schedule === undefined
                    ? 'Could not load your classes.'
                    : schedule === null
                      ? 'Your classes appear here once your advisor shares your schedule for review.'
                      : 'You have no classes coming up.'}
                </p>
              )}
            </div>
          )}
        </section>

        {/* This term: deadlines, my requests and my term at a glance */}
        <section className="ad-card cd2-panel" aria-labelledby="sd2-term">
          <header className="cd2-panel__head cd2-panel__head--sub">
            <div>
              <h2 id="sd2-term" className="cd2-panel__title">{term ? term.name : 'Academic term'}</h2>
              {/* the deadlines on one quiet line under the title */}
              {!loading && term && (
                <p className="cd2-panel__sub">
                  Deadlines: advising {due(term.advisingDeadline)}, term {due(term.termEnd, 'ended', 'ends')}
                </p>
              )}
            </div>
          </header>
          {loading ? skeleton : (
            <div className="cd2-scroll cd2-scroll--line cd2-scroll--plain">
              <div className="cd2-track">
                <h3 className="cd2-track__title">My term</h3>
                <ul className="cd2-zero cd2-zero--one">
                  <Row to="/student/registered-courses" label="Registered courses" value={registered ? `${registered.courses?.length || 0} courses, ${registered.totalCreditHours || 0} credit hours` : '—'} />
                  <Row to="/student/preferences" label="Scheduling preferences" value={preferences === undefined ? '—' : preferences ? (prefDate ? `Sent on ${shortDate(prefDate)}` : 'Sent') : 'Not sent yet'} />
                  <Row to="/student/graduation" label="Graduation plan" value={plan === undefined ? '—' : plan ? 'Accepted' : 'Not available yet'} />
                  <Row to="/student/wallet" label="Wallet balance" value={typeof balance === 'number' ? `${balance.toLocaleString('en-US')} EGP` : '—'} />
                  {/* a schedule can be downloaded only once it is Processed (visibility rule) */}
                  <Row to="/student/schedule" label="Schedule file" value={norm(status) === 'processed' ? 'Ready to download' : 'After processing'} />
                </ul>
              </div>
              <div className="cd2-track">
                <h3 className="cd2-track__title">Latest update</h3>
                <ul className="cd2-zero cd2-zero--one">
                  {latest
                    ? <Row to="/student/notifications" label={latest.title} value={shortDate(latest.createdAt)} />
                    : <Row to="/student/notifications" label="New updates" count={0} />}
                </ul>
              </div>
              <div className="cd2-track">
                <h3 className="cd2-track__title">My requests waiting</h3>
                <ul className="cd2-zero">
                  <Row to="/student/requests" label="Slot changes" count={slotPending} />
                  <Row to="/student/extra-hours" label="Extra hours" count={extraPending} />
                  <Row to="/student/extra-hours" label="To pay or defer" count={toPay} />
                  <Row to="/student/graduation" label="Exit exams" count={exitPending} />
                </ul>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
