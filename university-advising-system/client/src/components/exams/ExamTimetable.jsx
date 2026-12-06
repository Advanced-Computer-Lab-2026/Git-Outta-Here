import React, { useMemo } from 'react';
import { formatExamDay, KIND_LABELS, slotsOf, byCode } from '../../utils/examFormat';
import '../schedule/adminSchedule.css';

/**
 * The exam timetable: one row per exam date, one column per slot of the schedule, the same table look as the weekly
 * schedule. A booked cell shows the course code, its name and, on a Finals schedule, whether it is the final or the
 * second-chance midterm. `days` lists the rows to show (the whole period for the Coordinator); without it only the
 * dates that have an exam are shown.
 */
export default function ExamTimetable({ type, placements = [], days = null, courseNames = null, ariaLabel = 'Exam timetable' }) {
  const slots = slotsOf(type);
  const rows = useMemo(() => {
    const dates = days || [...new Set(placements.map((p) => p.date))].sort();
    return dates;
  }, [days, placements]);

  if (!rows.length) return <p className="exams__empty">No exams are placed yet.</p>;

  return (
    <div className="admin-schedule__table-scroll">
      <table className="admin-schedule__table exams__timetable" aria-label={ariaLabel}>
        <thead>
          <tr>
            <th scope="col" className="admin-schedule__day-heading">Date \ Slot</th>
            {slots.map((slot) => (
              <th key={slot.key} scope="col">
                {slot.start} – {slot.end}
                {type === 'FINAL' && <span className="admin-schedule__day-note">{KIND_LABELS[slot.kind]}</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((date) => (
            <tr key={date}>
              <th scope="row" className="admin-schedule__day">{formatExamDay(date)}</th>
              {slots.map((slot) => {
                const inCell = placements.filter((p) => p.date === date && p.slot === slot.key).sort((a, b) => byCode(a.courseCode, b.courseCode));
                return (
                  <td key={slot.key} className={inCell.length ? 'is-booked' : undefined}>
                    {inCell.map((p) => (
                      <div className="admin-schedule__slot" key={`${p.courseCode}-${p.kind}`}>
                        <strong>{p.courseCode}</strong>
                        {(p.courseName || courseNames?.get?.(p.courseCode)) && (
                          <span className="admin-schedule__slot-name">{p.courseName || courseNames.get(p.courseCode)}</span>
                        )}
                      </div>
                    ))}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
