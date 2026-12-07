import React from 'react';
import { useSessionState } from '../../hooks/useSessionState';
import { byCode } from '../../utils/examFormat';

const PLOT_HEIGHT = 240;
const TICKS = [0, 20, 40, 60, 80, 100];

const chevronProps = {
  width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 2.25, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
};

/**
 * Req. 173 — the voting results as a bar graph, one semester at a time with ‹ and › to move between semesters (as in the
 * group swap schedules). A bar per course: the percentage of its registered students who asked to move its exam. No names.
 */
export default function VoteResultsChart({ rows }) {
  const semesters = [...new Set(rows.map((row) => row.semester))].sort((a, b) => a - b);
  const [chosen, setChosen] = useSessionState('exams:results:semester', null);
  if (!semesters.length) return <p className="exams__empty">No course of this schedule is open to voting.</p>;

  const index = Math.max(0, semesters.indexOf(chosen));
  const semester = semesters[index];
  const single = semesters.length < 2;
  const go = (delta) => setChosen(semesters[(index + delta + semesters.length) % semesters.length]);
  const courses = rows.filter((row) => row.semester === semester).sort((a, b) => byCode(a.courseCode, b.courseCode));

  const arrow = (delta, label, path) => (
    <button type="button" className="icon-btn icon-btn--lg exams__graph-arrow" aria-label={label} title={label} disabled={single} onClick={() => go(delta)}>
      <svg {...chevronProps}><path d={path} /></svg>
    </button>
  );

  return (
    <section className="exams__graph" aria-label={`Move requests, semester ${semester}`}>
      <div className="exams__graph-body">
        {arrow(-1, 'Previous semester', 'M15 6l-6 6 6 6')}
        <div className="exams__graph-scroll">
          <div className="exams__plot">
            <div className="exams__y-axis" aria-hidden="true">
              {TICKS.map((tick) => (
                <span key={tick} className="exams__tick" style={{ bottom: (tick / 100) * PLOT_HEIGHT }}>{tick}%</span>
              ))}
            </div>
            <ul className="exams__columns">
              {courses.map((row) => {
                const percent = row.registered ? Math.min(100, Math.round((row.requests / row.registered) * 100)) : 0;
                const text = row.registered
                  ? `${row.courseCode} ${row.courseName}: ${percent}% asked to move it`
                  : `${row.courseCode} ${row.courseName}: no registered students`;
                return (
                  <li key={row.courseCode} className="exams__column" title={text} aria-label={text}>
                    <span className="exams__column-area" aria-hidden="true">
                      <span className="exams__column-value">{percent}%</span>
                      <span className="exams__column-bar" style={{ height: (percent / 100) * PLOT_HEIGHT }} />
                    </span>
                    <strong className="exams__column-code" aria-hidden="true">{row.courseCode}</strong>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
        {arrow(1, 'Next semester', 'M9 6l6 6-6 6')}
      </div>
    </section>
  );
}
