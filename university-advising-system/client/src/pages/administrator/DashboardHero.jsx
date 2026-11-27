import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import './adminOverview.css';

// Shared welcome band for every role's dashboard: greeting, one friendly line that changes with
// the day, and soft beige and gold circles on the right (decorative only).
const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

// One line per weekday (Sunday first); {t} becomes the term name
const DAY_LINES = [
  "New week, fresh start. Here's where {t} stands.",
  "Let's keep {t} moving. Here's what's on your desk.",
  "A good day to get things done. Here's {t} at a glance.",
  "Halfway through the week already. Here's where {t} stands.",
  "One small push and the week is done. Here's {t} today.",
  "Weekend's close. Here's a quick look at {t}.",
  "A calm day to catch up. Here's where {t} stands."
];

export function dayLine(termName) {
  return DAY_LINES[new Date().getDay()].replace('{t}', termName || 'this term');
}

export default function DashboardHero({ name, line, loading }) {
  const firstName = String(name || '').trim().split(/\s+/)[0] || 'there';
  return (
    <header className="cd2-hero">
      <div>
        <h2 className="cd2-hero__title">{greeting()}, {firstName}</h2>
        {!loading && line && <p className="cd2-hero__term">{line}</p>}
      </div>
      <svg className="cd2-hero__art" viewBox="0 0 320 120" aria-hidden="true" focusable="false">
        <circle cx="250" cy="30" r="78" fill="#ecdfc6" />
        <circle cx="170" cy="118" r="56" fill="#e8d6ae" opacity="0.7" />
        <circle cx="300" cy="104" r="40" fill="#dcc48f" opacity="0.55" />
        <circle cx="120" cy="20" r="14" fill="#e3cf9f" opacity="0.8" />
      </svg>
    </header>
  );
}

// One dashed row: a label on the left and a count badge or short text on the right; a link when `to` is given
export function Row({ to, label, count, value, muted, onClick }) {
  const zero = typeof count === 'number' && count === 0;
  const inner = (
    <>
      <span>{label}</span>
      {typeof count === 'number'
        ? <span className={`cd2-count${zero ? ' cd2-count--zero' : ''}`}>{count}</span>
        : <span className="cd2-val">{value ?? '—'}</span>}
    </>
  );
  const cls = `cd2-status${zero || muted ? ' is-zero' : ''}`;
  return <li>{to ? <Link to={to} className={cls} onClick={onClick}>{inner}</Link> : <span className={cls}>{inner}</span>}</li>;
}

// How many list rows fit under everything else in a panel without scrolling (follows the screen height).
// The list sits in a `.cd2-oldest-wrap` inside `boxRef`; it stays in the page (hidden at 0) so it can be measured.
export function useFitRows(boxRef, deps, max = 4) {
  const [fit, setFit] = useState(max);
  useEffect(() => {
    const box = boxRef.current;
    if (!box || typeof ResizeObserver === 'undefined') return undefined;
    const measure = () => {
      if (getComputedStyle(box).overflowY === 'visible') {
        setFit(max);
        return;
      }
      const wrap = box.querySelector('.cd2-oldest-wrap');
      if (!wrap) return;
      const padBottom = parseFloat(getComputedStyle(box).paddingBottom) || 0;
      const above = wrap.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
      const head = wrap.querySelector('.cd2-track__title');
      const room = box.clientHeight - padBottom - above - (head ? head.offsetHeight + 8 : 0);
      const rowH = wrap.querySelector('.cd2-req')?.offsetHeight || 52;
      setFit(Math.max(0, Math.min(max, Math.floor(room / rowH))));
    };
    // measure after the browser has laid the page out at its new size
    let frame = 0;
    const later = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure); };
    measure();
    const ro = new ResizeObserver(later);
    ro.observe(box);
    window.addEventListener('resize', later);
    return () => { ro.disconnect(); window.removeEventListener('resize', later); cancelAnimationFrame(frame); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return fit;
}

// ---- Next class (student dashboards) ----
const WEEK = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const COMPONENT = { lecture: 'Lecture', tutorial: 'Tutorial', lab: 'Lab', 'bachelor project': 'Bachelor project' };
// GUC slot start times -> slot number in the day
const SLOT_NO = { '08:15': '1st', '10:00': '2nd', '11:45': '3rd', '13:45': '4th', '15:45': '5th' };
const lower = (s) => String(s || '').trim().toLowerCase();
const dayIndex = (day) => WEEK.findIndex((d) => d.startsWith(lower(day).slice(0, 3)));
const mins = (time) => {
  const [h, m] = String(time || '').split(':').map(Number);
  return Number.isFinite(h) ? h * 60 + (m || 0) : 0;
};
const pad = (t) => (/^\d:/.test(String(t)) ? `0${t}` : String(t || ''));
export const componentName = (c) => COMPONENT[lower(c)] || c || '';

// The classes from now on, in time order: anything running now, then today, tomorrow and the rest of the week
export function upcomingClasses(slots, howMany, now = new Date()) {
  if (!slots?.length) return [];
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const out = [];
  for (let offset = 0; offset < 8 && out.length < howMany; offset++) {
    const index = (now.getDay() + offset) % 7;
    const label = offset === 0 ? 'Today' : offset === 1 ? 'Tomorrow' : WEEK[index][0].toUpperCase() + WEEK[index].slice(1);
    slots
      .filter((s) => dayIndex(s.day) === index && (offset !== 0 || mins(s.endTime || s.startTime) > nowMin))
      .sort((a, b) => mins(a.startTime) - mins(b.startTime))
      .forEach((slot) => out.push({ label, offset, slot }));
  }
  return out.slice(0, howMany);
}

const inWords = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`);

// A clock that ticks every 30 seconds so "ends in" and "starts in" stay true
export function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(id);
  }, []);
  return now;
}

// The class happening now (with how long is left) or the next one, in the site's beige
export function NextClass({ item, now, to = '/student/schedule' }) {
  const { slot, offset, label } = item;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const start = mins(slot.startTime);
  const end = mins(slot.endTime || slot.startTime);
  const live = offset === 0 && nowMin >= start && nowMin < end;
  const lead = live
    ? `Now · ends in ${inWords(end - nowMin)}`
    : offset === 0
      ? `Next · starts in ${inWords(start - nowMin)}`
      : `Next · ${label} at ${pad(slot.startTime)}`;
  const progress = live ? Math.round(((nowMin - start) / Math.max(1, end - start)) * 100) : 0;
  return (
    <Link to={to} className={`cd2-next${live ? ' is-live' : ''}`}>
      <span className="cd2-next__top">
        <span className="cd2-next__lead">{lead}</span>
        {SLOT_NO[pad(slot.startTime)] && <span className="cd2-next__slot">{SLOT_NO[pad(slot.startTime)]} slot</span>}
      </span>
      <span className="cd2-next__course">{slot.courseName || slot.courseCode}</span>
      <span className="cd2-next__type">{[slot.courseName ? slot.courseCode : null, componentName(slot.componentType)].filter(Boolean).join(' · ')}</span>
      <span className="cd2-next__where">
        {slot.room && <strong>{slot.room}</strong>}
        <span>{pad(slot.startTime)} – {pad(slot.endTime)}</span>
      </span>
      {live && <span className="cd2-next__bar" aria-hidden="true"><span style={{ width: `${progress}%` }} /></span>}
    </Link>
  );
}

// ---- Remembered dashboard data ----
// Every dashboard call takes one to two seconds (the database is far away), so each dashboard keeps its last
// loaded data in memory for this tab: coming back shows it at once and fresh data replaces it when it arrives.
// Kept per signed-in user; failed loads are not kept. A page reload starts empty again.
const remembered = new Map();
export const recallDashboard = (key) => (key ? remembered.get(key) ?? null : null);
export function useRememberDashboard(key, data) {
  useEffect(() => {
    if (key && data && !data.failed) remembered.set(key, data);
  }, [key, data]);
}

// The arrow at the end of a list row that opens a page (decorative: the whole row is the link)
export function GoArrow() {
  return (
    <span className="cd2-go" aria-hidden="true">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" focusable="false">
        <path d="M5 12h14" />
        <path d="M13 6l6 6-6 6" />
      </svg>
    </span>
  );
}
