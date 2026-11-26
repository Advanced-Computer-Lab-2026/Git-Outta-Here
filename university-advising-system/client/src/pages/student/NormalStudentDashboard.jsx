import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import adminService from '../../services/adminService';
import { scheduleService } from '../../services/scheduleService';
import { calendarService } from '../../services/calendarService';
import { NotificationContext } from '../../context/NotificationContext';
import DashboardHero, { NextClass, Row, componentName, dayLine, upcomingClasses, useFitRows, useNow } from '../administrator/DashboardHero';
import '../administrator/adminOverview.css';

// Normal student home, same design as the Coordinator dashboard (1366x768, no scrolling):
//  1. welcome band
//  2. left: my classes — the one happening now or next, then what comes after
//  3. right: this term's deadlines (one line under the title), my swaps and my courses
const DAY = 24 * 60 * 60 * 1000;

const unwrap = (res) => res?.data ?? res;
const shortDate = (value) => {
  const d = value ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};
// a deadline in a few words for the line under a card title: "passed Nov 2" / "ends Jan 12"; only "passed"/"ended" is red
function due(value, pastVerb = 'passed', futureVerb = 'on') {
  const d = value ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) return 'not set';
  if (d.getTime() < Date.now() - DAY / 2) return <><span className="cd2-passed">{pastVerb}</span> {shortDate(value)}</>;
  return `${futureVerb} ${shortDate(value)}`;
}

export default function NormalStudentDashboard({ profile }) {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const studentId = user?.studentId;
  const listBox = useRef(null);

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
        calendarService.getStatus(),
        scheduleService.getEligibleOpenSwaps(),
        needsId(() => scheduleService.getSwapEligibleGroups(studentId))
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
        swapOffers: list(5),
        swapGroups: list(6),
        // swap offers and groups are extras: a failure there does not show the error bar
        failed: results.some((r, i) => r.status === 'rejected' && !(i === 1 && missingSchedule) && i < 5)
      });
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [studentId, attempt]);

  const { term, schedule, registered, mySwaps, calendar, swapOffers, swapGroups, failed } = data || {};
  // offers and groups only count while swaps are open; after the deadline they read "Closed"
  const swapsOpen = Boolean(term?.scheduleSwapDeadline) && new Date(term.scheduleSwapDeadline).getTime() >= Date.now();
  // the newest notification, from the app's notification list (bell in the top bar)
  const notes = useContext(NotificationContext)?.notifications || [];
  const latest = [...notes].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))[0];
  const group = schedule?.studyGroup ?? profile.studyGroup;
  const hasGroup = group != null && group !== '';
  const now = useNow();
  const upcoming = useMemo(() => upcomingClasses(schedule?.slots, 8, now), [schedule, now]);
  const openSwaps = mySwaps?.filter((r) => r.status === 'Open').length;
  const pastSwaps = mySwaps?.filter((r) => r.status !== 'Open').length;
  // GUC teaching days are Saturday to Thursday; list the ones with no class
  const freeDays = (() => {
    if (!schedule?.slots?.length) return '—';
    const has = new Set(schedule.slots.map((x) => String(x.day || '').trim().slice(0, 3).toLowerCase()));
    const off = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu'].filter((d) => !has.has(d.toLowerCase()));
    return off.length ? off.join(', ') : 'None';
  })();
  const fit = useFitRows(listBox, [loading, data]);
  const skeleton = <div className="ad-skeletons">{[0, 1, 2, 3].map((i) => <span key={i} className="ad-skeleton" />)}</div>;
  const num = (n) => (typeof n === 'number' ? n : undefined);
  // classes per week and how many different courses they belong to
  const weekly = schedule?.slots?.length
    ? { classes: schedule.slots.length, courses: new Set(schedule.slots.map((x) => x.courseCode)).size }
    : null;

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

      <DashboardHero name={profile.name} line={dayLine(term?.name)} loading={loading} />

      <div className="cd2-cols">
        {/* My group and swaps, then my next classes */}
        <section className="ad-card cd2-panel" aria-labelledby="ns2-week">
          <header className="cd2-panel__head cd2-panel__head--sub">
            <div>
              <h2 id="ns2-week" className="cd2-panel__title">My classes</h2>
              {/* one quiet line, like the Coordinator dashboard, so both card dividers line up */}
              {!loading && (
                <p className="cd2-panel__sub">
                  {weekly ? `${weekly.classes} classes a week across ${weekly.courses} ${weekly.courses === 1 ? 'course' : 'courses'}` : 'Your weekly classes'}
                </p>
              )}
            </div>
          </header>
          {loading ? skeleton : (
            <div className="cd2-scroll cd2-scroll--line" ref={listBox}>
              {upcoming.length > 0 ? (
                <>
                  <NextClass item={upcoming[0]} now={now} />
                  {upcoming.length > 1 && (
                    <div className={`cd2-oldest cd2-oldest-wrap${fit ? '' : ' is-hidden'}`}>
                      <h3 className="cd2-track__title">Coming up</h3>
                      <ul className="cd2-reqlist">
                        {upcoming.slice(1, 1 + fit).map(({ label, slot }, i) => (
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
                  {schedule === undefined ? 'Could not load your classes.' : hasGroup ? 'You have no classes coming up.' : 'Your classes appear here once the Coordinator assigns your group.'}
                </p>
              )}
            </div>
          )}
        </section>

        {/* This term and my courses */}
        <section className="ad-card cd2-panel" aria-labelledby="ns2-term">
          <header className="cd2-panel__head cd2-panel__head--sub">
            <div>
              <h2 id="ns2-term" className="cd2-panel__title">{term ? term.name : 'Academic term'}</h2>
              {/* the deadlines on one quiet line under the title, as on the Coordinator dashboard */}
              {!loading && term && (
                <p className="cd2-panel__sub">
                  Deadlines: swap {due(term.scheduleSwapDeadline)}, term {due(term.termEnd, 'ended', 'ends')}
                </p>
              )}
            </div>
          </header>
          {loading ? skeleton : (
            <div className="cd2-scroll cd2-scroll--line cd2-scroll--plain">
              {/* a fixed set of rows (nothing grows with the data), same order as the advising student dashboard */}
              <div className="cd2-track">
                <h3 className="cd2-track__title">My term</h3>
                <ul className="cd2-zero cd2-zero--one">
                  <Row to="/student/registered-courses" label="Registered courses" value={registered ? `${registered.courses?.length || 0} courses, ${registered.totalCreditHours || 0} credit hours` : '—'} />
                  <Row to="/student/schedule" label="Days with no classes" value={freeDays} />
                  {/* a normal student sees only a processed schedule, which can be downloaded */}
                  <Row to="/student/schedule" label="Schedule file" value={schedule ? 'Ready to download' : 'After your group is assigned'} />
                  <Row to="/student/calendar" label="Calendar sync" value={calendar === undefined ? '—' : calendar?.connected ? 'Connected' : 'Not connected'} />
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
                <h3 className="cd2-track__title">Schedule swaps</h3>
                <ul className="cd2-zero">
                  <Row to="/student/swaps" label="Open requests" count={num(openSwaps)} />
                  <Row to="/student/swaps" label="Past requests" count={num(pastSwaps)} />
                  {swapsOpen ? <Row to="/student/swaps" label="Swap offers" count={num(swapOffers?.length)} /> : <Row to="/student/swaps" label="Swap offers" value="Closed" />}
                  {swapsOpen ? <Row to="/student/swaps" label="Groups you can join" count={num(swapGroups?.length)} /> : <Row to="/student/swaps" label="Groups you can join" value="Closed" />}
                </ul>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
