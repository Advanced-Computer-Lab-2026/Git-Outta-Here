import React from 'react';
import { formatExamDay, KIND_LABELS, byCode } from '../../utils/examFormat';
import '../schedule/adminSchedule.css';

/**
 * An exam grid: one row per exam date, one column per slot, the same table look as the Group Schedules grids. `items`
 * are placed by their `date` and `slot`; `renderItem` draws a card and `renderAdd(date, slot)` may add an action under the
 * cards of a cell (shown while the cell is hovered or focused).
 */
export default function ExamTimetable({ type, slots, days, items = [], renderItem, renderAdd, ariaLabel = 'Exam timetable' }) {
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
          {days.map((date) => (
            <tr key={date}>
              <th scope="row" className="admin-schedule__day">{formatExamDay(date)}</th>
              {slots.map((slot) => {
                const inCell = items.filter((item) => item.date === date && item.slot === slot.key).sort((a, b) => byCode(a.courseCode, b.courseCode));
                const add = renderAdd?.(date, slot) || null;
                return (
                  <td key={slot.key} className={inCell.length ? 'is-booked' : undefined}>
                    {inCell.length > 0 && (
                      <div className="admin-slot-schedule__stack">
                        {inCell.map((item, index) => (
                          <React.Fragment key={`${item.courseCode}-${item.kind}`}>
                            {index > 0 && <div className="admin-slot-schedule__divider" aria-hidden="true" />}
                            {renderItem(item)}
                          </React.Fragment>
                        ))}
                      </div>
                    )}
                    {add}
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
