import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import adminService from '../../services/adminService';
import { userService } from '../../services/userService';
import { extraHoursService } from '../../services/extraHoursService';
import { activitylogService } from '../../services/activitylogService';
import DashboardHero, { dayLine, Row, useFitRows } from './DashboardHero';
import './adminOverview.css';

// Administrator home, same design as the Coordinator dashboard (1366x768, no scrolling):
//  1. welcome band
//  2. left: conflict and draft counts (two per row), then the double-booked rows (each row is a link)
//  3. right (the term card is on the right on every dashboard): deadlines under the title, then people, catalog and terms, and operations counts
const DAY = 24 * 60 * 60 * 1000;

const list = (value) => (Array.isArray(value) ? value : Array.isArray(value?.data) ? value.data : undefined);
const norm = (s) => String(s || '').trim().toLowerCase();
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
// One row per instructor or room. A single clash shows its courses and time
// ("CSEN 1005 & CSEN 605, Sun 15:45–17:15"); several show how many and which courses
// ("4 clashes across CSEN 102, CSEN 301 and CSEN 1016", or "18 clashes in 5 courses" when there are more
// than three courses, so the line stays on one row). The busiest come first.
const listWords = (items) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}` : items[0] || '');
function groupConflicts(list) {
  const groups = new Map();
  list.forEach((c) => {
    const p = parseConflict(c);
    if (!groups.has(p.who)) groups.set(p.who, { title: p.who, clashes: [], courses: new Set() });
    const g = groups.get(p.who);
    g.clashes.push(p);
    String(p.courses).split(/\s*&\s*/).filter(Boolean).forEach((code) => g.courses.add(code));
  });
  return [...groups.values()]
    .sort((a, b) => b.clashes.length - a.clashes.length)
    .map((g) => ({
      key: g.title,
      title: g.title,
      detail: g.clashes.length === 1
        ? [g.clashes[0].courses, g.clashes[0].time].filter(Boolean).join(', ')
        : g.courses.size <= 3
          ? `${g.clashes.length} clashes across ${listWords([...g.courses])}`
          : `${g.clashes.length} clashes in ${g.courses.size} courses`
    }));
}

// "Instructor Conflict: Dr. X double-booked between A & B (Monday 11:45–13:15)" -> parts
const parseConflict = (text) => {
  const m = String(text).match(/^\s*(\w+)\s+conflict:\s*(.+?)\s+double-booked\s+(?:between\s+(.+?)|in\s+(.+?))\s*\(([^)]*)\)\s*$/i);
  if (!m) return { type: 'Conflict', who: text, courses: '', time: '' };
  // "Saturday 11:45–13:15" -> "Sat 11:45–13:15" so the line fits on one row
  const time = m[5].replace(/^(\w{3})\w*/, '$1');
  return { type: `${m[1][0].toUpperCase()}${m[1].slice(1).toLowerCase()}`, who: m[2], courses: m[3] || m[4], time };
};

// ---- loading ----
// the active term, or the first one when none is marked active (same rule as getCurrentTerm)
const currentTermOf = (terms) => terms?.find((t) => String(t.status).toUpperCase() === 'ACTIVE') ?? terms?.[0] ?? null;

// One shared load: React runs the page's start-up twice in development, and both runs reuse this,
// so every request goes out once. The offerings start as soon as the term is known, alongside the rest.
let inflight = null;
function getLoad(force) {
  if (!force && inflight && Date.now() - inflight.at < 5000) return inflight;
  const terms = adminService.getTerms().then(list).catch(() => undefined);
  const others = Promise.allSettled([
    adminService.getStudents(),
    userService.getAllUsers(),
    adminService.getCourses({ includeInactive: true }),
    extraHoursService.getFinancialRecords(),
    activitylogService.getAll()
  ]);
  const offerings = terms.then((t) => {
    const current = currentTermOf(t);
    return current?._id ? adminService.getCourseOfferings(current._id).then(list) : undefined;
  }).catch(() => undefined);
  inflight = { at: Date.now(), terms, others, offerings };
  return inflight;
}

// The last loaded numbers, kept for this browser tab only, so coming back to the dashboard is instant
const CACHE_KEY = 'adminDashboard.v2';
function readCache() {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function writeCache(value) {
  try {
    if (value && !value.failedBase && !value.failedOffers) sessionStorage.setItem(CACHE_KEY, JSON.stringify(value));
  } catch {
    // storage full or blocked: the page still works, it just loads fresh next time
  }
}

export default function AdminDashboard() {
  const { user } = useAuth();
  // Show the last numbers straight away (if this browser tab has seen them) while fresh ones load
  const [data, setData] = useState(() => readCache());
  const [loading, setLoading] = useState(() => !readCache());
  const [offersLoading, setOffersLoading] = useState(() => !readCache());
  const [attempt, setAttempt] = useState(0);
  const listBox = useRef(null);

  useEffect(() => {
    let cancelled = false;
    const load = getLoad(attempt > 0);
    // the term and the counts fill the Winter 2026 card as soon as they arrive
    Promise.all([load.terms, load.others]).then(([terms, results]) => {
      if (cancelled) return;
      const val = (i) => (results[i].status === 'fulfilled' ? results[i].value : undefined);
      setData((prev) => ({
        ...prev,
        term: currentTermOf(terms),
        terms,
        students: list(val(0)),
        users: list(val(1)),
        courses: list(val(2)),
        finance: list(val(3)),
        activity: list(val(4)),
        failedBase: !terms || results.some((r) => r.status === 'rejected')
      }));
      setLoading(false);
    });
    // the offerings (the slowest call) fill the "Needs your attention" card on their own
    load.offerings.then((offerings) => {
      if (cancelled) return;
      setData((prev) => ({ ...prev, offerings, failedOffers: offerings === undefined }));
      setOffersLoading(false);
    });
    Promise.all([load.terms, load.others, load.offerings]).then(() => {
      if (!cancelled) setData((prev) => { writeCache(prev); return prev; });
    });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const { term, terms, students, users, courses, finance, activity, offerings, failedBase, failedOffers } = data || {};
  const failed = failedBase || failedOffers;
  // each conflict is reported on both offerings it involves, so count it once
  const conflicts = offerings ? [...new Set(offerings.flatMap((o) => (Array.isArray(o.conflicts) ? o.conflicts : [])))] : undefined;
  const drafts = offerings?.filter((o) => norm(o.publicationStatus || o.status) !== 'published');
  const payments = finance?.filter((r) => ['PAID', 'DEFERRED', 'REFUNDED', 'CANCELLED'].includes(r.settlementStatus));
  const fit = useFitRows(listBox, [offersLoading, data], 6);

  // the first few items to act on: conflicts first, otherwise the draft offerings
  const showConflicts = (conflicts?.length || 0) > 0;
  const items = showConflicts
    ? groupConflicts(conflicts)
    : (drafts || []).map((o) => ({
        key: o._id,
        title: `${o.course?.courseCode || 'Course'} ${o.course?.courseName || ''}`.trim(),
        detail: [`${(o.slots || []).length} slots`, (o.instructors || []).join(', ')].filter(Boolean).join(' · ')
      }));

  const skeleton = <div className="ad-skeletons">{[0, 1, 2, 3].map((i) => <span key={i} className="ad-skeleton" />)}</div>;
  const n = (arr) => (Array.isArray(arr) ? arr.length : undefined);
  const count = (arr, test) => (Array.isArray(arr) ? arr.filter(test).length : undefined);

  return (
    <div className="ad-page cd2-page" aria-busy={loading}>
      {failed && !loading && !offersLoading && (
        <div className="ad-error" role="alert">
          <span>Some information could not be loaded.</span>
          <button type="button" className="ad-retry" onClick={() => { setLoading(true); setOffersLoading(true); setAttempt((k) => k + 1); }}>
            Try again
          </button>
        </div>
      )}

      <DashboardHero name={user?.name || user?.fullName || 'Administrator'} line={dayLine(term?.name)} loading={loading} />

      <div className="cd2-cols">
        {/* What needs the admin, then the first few to act on */}
        <section className="ad-card cd2-panel" aria-labelledby="ad2-attn">
          <header className="cd2-panel__head cd2-panel__head--sub">
            <div>
              <h2 id="ad2-attn" className="cd2-panel__title">Needs your attention</h2>
              {!offersLoading && (
                <p className="cd2-panel__sub">
                  {(conflicts?.length || 0) + (drafts?.length || 0) === 0
                    ? 'Every offering is published and nothing is double-booked'
                    : 'Fix these so every student can be scheduled'}
                </p>
              )}
            </div>
          </header>
          {offersLoading ? skeleton : !offerings ? (
            <p className="ad-empty">Could not load the offerings.</p>
          ) : (
            <div className="cd2-scroll cd2-scroll--line cd2-scroll--plain cd2-scroll--airy cd2-scroll--roomy" ref={listBox}>
              {/* plain rows, two per row, under a heading, so both cards line up row for row */}
              <h3 className="cd2-track__title">This term's offerings</h3>
              <ul className="cd2-zero">
                <Row to="/admin/offerings" label="Schedule conflicts" count={n(conflicts)} />
                <Row to="/admin/offerings" label="Draft offerings" count={n(drafts)} />
              </ul>
              {items.length > 0 && (
                <div className={`cd2-oldest cd2-oldest-wrap${fit ? '' : ' is-hidden'}`}>
                  <h3 className="cd2-track__title">{showConflicts ? 'Double-booked' : 'Not published yet'}</h3>
                  {/* each row is the link, like the lists on the other dashboards */}
                  <ul className="cd2-reqlist">
                    {items.slice(0, fit).map((it) => (
                      <li key={it.key}>
                        <Link to="/admin/offerings" className="cd2-req cd2-req--link">
                          <span className="cd2-req__main">
                            <span className="cd2-req__who">{it.title}</span>
                            <span className="cd2-muted">{it.detail}</span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {items.length === 0 && (
                <p className="cd2-muted cd2-allclear">Every offering is published and nothing is double-booked.</p>
              )}
            </div>
          )}
        </section>

        {/* This term and the main counts; each row opens its page */}
        <section className="ad-card cd2-panel" aria-labelledby="ad2-term">
          <header className="cd2-panel__head cd2-panel__head--sub">
            <div>
              <h2 id="ad2-term" className="cd2-panel__title">{term ? term.name : 'Academic term'}</h2>
              {/* the deadlines on one quiet line under the title, as on the Coordinator dashboard */}
              {!loading && (
                <p className="cd2-panel__sub">
                  {term
                    ? <>Deadlines: advising {due(term.advisingDeadline)}, swap {due(term.scheduleSwapDeadline)}</>
                    : '0 active terms. Create one first.'}
                </p>
              )}
            </div>
          </header>
          {loading ? skeleton : (
            <div className="cd2-scroll cd2-scroll--line cd2-scroll--plain cd2-scroll--airy cd2-scroll--roomy">
              {/* only the counts the admin acts on; totals that add up from others, inactive items
                  and the term dates (on the Academic Terms page) are left out */}
              <div className="cd2-track">
                <h3 className="cd2-track__title">People</h3>
                <ul className="cd2-zero">
                  {/* the student rows open the Students list already filtered to that type */}
                  <Row to="/admin/students?studentType=ADVISING" label="Advising students" count={count(students, (x) => x.studentType === 'ADVISING')} />
                  <Row to="/admin/students?studentType=NORMAL" label="Normal students" count={count(students, (x) => x.studentType === 'NORMAL')} />
                  <Row to="/admin/users" label="Advisors" count={count(users, (u) => String(u.role || '').toUpperCase() === 'ADVISOR')} />
                  <Row to="/admin/users" label="User accounts" count={n(users)} />
                </ul>
              </div>
              <div className="cd2-track">
                <h3 className="cd2-track__title">Activity history</h3>
                <ul className="cd2-zero">
                  <Row to="/admin/activity?action=PROCESSED" label="Schedules processed" count={count(activity, (a) => a.action === 'PROCESSED')} />
                  <Row to="/admin/activity?action=REOPENED" label="Schedules reopened" count={count(activity, (a) => a.action === 'REOPENED')} />
                </ul>
              </div>
              <div className="cd2-track">
                <h3 className="cd2-track__title">Catalog and payments</h3>
                <ul className="cd2-zero">
                  <Row to="/admin/courses" label="Courses" count={n(courses)} />
                  <Row to="/admin/offerings" label="Course offerings" count={n(offerings)} />
                  <Row to="/admin/terms" label="Academic terms" count={n(terms)} />
                  <Row to="/admin/extra-hours-financials" label="Extra-hours payments" count={n(payments)} />
                </ul>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
