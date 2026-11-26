import React from 'react';
import { formatRoom } from '../../utils/formatUtils';
import useCourseNames from '../../hooks/useCourseNames';
import './adminSchedule.css';

/**
 * The weekly schedule grid used by every read-only schedule in the app (student details, the student's
 * weekly schedule, profile calendar, schedule history, swap carousel, registered course slots).
 * Reference: the schedule card on the administrator's student details page.
 *
 *   Day \ Slot | 08:15 – 09:45 | 10:00 – 11:30 | ...
 *   Saturday   | CSEN 301      |               | ...        a booked cell: bold code, course name,
 *              | Data Structures ...                        type, room (and group when asked). Never the instructor.
 *   Monday     | Free  (a day without classes is one "Free" cell)
 *
 * The interactive builder grids use TemplateGrid; they share the days, slots and the table styles.
 */
export const GRID_DAYS = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];
export const GRID_SLOTS = [
  { start: '08:15', end: '09:45' },
  { start: '10:00', end: '11:30' },
  { start: '11:45', end: '13:15' },
  { start: '13:45', end: '15:15' },
  { start: '15:45', end: '17:15' },
];

const norm = (code) => String(code || '').replace(/\s+/g, '').toUpperCase();

/** Card title for a student's schedule: "Group 3 · Winter 2026" once processed, otherwise "Winter 2026 · Draft". */
export function scheduleCardTitle({ status, term, studyGroup }) {
  if (status === 'Processed') {
    return [studyGroup != null && studyGroup !== '' ? `Group ${studyGroup}` : null, term || '—'].filter(Boolean).join(' · ');
  }
  return [term || '—', status].filter(Boolean).join(' · ');
}

/** Contents of one booked slot: code, course name, type, [group], room. A schedule never shows the instructor. */
export function ScheduleSlotContent({ slot, courseName, showGroup = false }) {
  const name = slot.courseName || courseName;
  const room = formatRoom(slot.room);
  return (
    <>
      <strong>{slot.courseCode || '—'}</strong>
      {name && <span className="admin-schedule__slot-name">{name}</span>}
      {slot.componentType && <span>{slot.componentType}</span>}
      {showGroup && slot.groupNumber && <span>Group {slot.groupNumber}</span>}
      {room && <span>{room}</span>}
    </>
  );
}

export default function ScheduleGrid({
  slots = [],
  ariaLabel = 'Weekly schedule',
  periods = GRID_SLOTS,
  days = GRID_DAYS,
  courseNames,
  showGroup = false,
  renderExtra,
}) {
  const list = slots || [];
  const lookup = courseNames instanceof Map ? courseNames : null;
  // Every schedule shows the course name under the code. When a slot does not carry its name and the page gave
  // no lookup for it, the name comes from the course catalogue.
  const needsCatalogue = list.some((slot) => !slot.courseName && !lookup?.get(norm(slot.courseCode)));
  const catalogue = useCourseNames(needsCatalogue);

  return (
    <div className="admin-schedule__table-scroll">
      <table className="admin-schedule__table" aria-label={ariaLabel}>
        <thead>
          <tr>
            <th scope="col" className="admin-schedule__day-heading">Day \ Slot</th>
            {periods.map((period) => (
              <th key={`${period.start}-${period.end}`} scope="col">
                {period.start && period.end ? `${period.start} – ${period.end}` : 'Time unavailable'}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {days.map((day) => {
            const hasSlots = list.some((slot) => slot.day === day);
            return (
              <tr key={day}>
                <th scope="row" className="admin-schedule__day">{day}</th>
                {!hasSlots ? (
                  <td className="is-day-off" colSpan={periods.length}>
                    <span className="admin-schedule__day-off-label">Free</span>
                  </td>
                ) : (
                  periods.map((period) => {
                    const inCell = list.filter(
                      (slot) => slot.day === day && slot.startTime === period.start && slot.endTime === period.end
                    );
                    return (
                      <td key={`${period.start}-${period.end}`} className={inCell.length ? 'is-booked' : undefined}>
                        {inCell.map((slot, index) => (
                          <div className="admin-schedule__slot" key={`${slot.slotId || slot._id || slot.courseCode}-${slot.componentType}-${index}`}>
                            <ScheduleSlotContent
                              slot={slot}
                              courseName={lookup?.get(norm(slot.courseCode)) || catalogue.get(norm(slot.courseCode))}
                              showGroup={showGroup}
                            />
                            {renderExtra?.(slot)}
                          </div>
                        ))}
                      </td>
                    );
                  })
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
