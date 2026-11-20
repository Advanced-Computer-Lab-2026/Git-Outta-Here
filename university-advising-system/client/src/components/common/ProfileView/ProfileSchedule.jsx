import React, { useEffect, useState } from 'react';
import { formatRoom } from '../../../utils/formatUtils';
import { scheduleService } from '../../../services/scheduleService';
import '../../schedule/adminSchedule.css';
import './AccountProfileView.css';

import './ProfileSchedule.css';
// Same days and time rows as the Weekly Schedule page.
const DAYS = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];
const SLOTS = [
  { start: '08:15', end: '09:45' },
  { start: '10:00', end: '11:30' },
  { start: '11:45', end: '13:15' },
  { start: '13:45', end: '15:15' },
  { start: '15:45', end: '17:15' },
];

/**
 * Read-only Weekly Calendar for a student's finalized schedule.
 * Same markup and wording as the Weekly Schedule page; only font sizes and colors differ.
 * Renders nothing unless the schedule is Processed (finalized), so the area stays empty otherwise.
 */
export default function ProfileSchedule({ studentId }) {
  const [schedule, setSchedule] = useState(null);

  useEffect(() => {
    if (!studentId) return undefined;
    let isCurrent = true;

    scheduleService
      .getWeeklySchedule(studentId)
      .then((response) => {
        if (isCurrent) setSchedule(response.data || response);
      })
      .catch(() => {
        if (isCurrent) setSchedule(null);
      });

    return () => {
      isCurrent = false;
    };
  }, [studentId]);

  if (!schedule || schedule.scheduleStatus !== 'Processed') return null;

  const slots = schedule.slots || [];
  const subtitle = `${schedule.studyGroup ? `Group ${schedule.studyGroup} · ` : ''}${schedule.term || '—'}`;
  const slotFor = (day, rowStart, rowEnd) =>
    slots.find((s) => s.day === day && s.startTime === rowStart && s.endTime === rowEnd);

  return (
    <div className="admin-schedule acct-schedule">
      <section className="admin-schedule__calendar-card acct-schedule__card" aria-label="Weekly calendar">
        <h3 className="admin-schedule__calendar-title">Weekly Calendar</h3>
        <p className="admin-schedule__subtitle profile-schedule__p-1">{subtitle}</p>
        <div className="admin-schedule__table-scroll">
          <table className="admin-schedule__table" aria-label="Weekly schedule">
            <thead>
              <tr>
                <th scope="col" className="admin-schedule__day-heading">Day \ Slot</th>
                {SLOTS.map((row) => (
                  <th key={row.start} scope="col">
                    {row.start} – {row.end}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {DAYS.map((day) => {
                const hasSlots = slots.some((s) => s.day === day);
                return (
                  <tr key={day}>
                    <th scope="row" className="admin-schedule__day">{day}</th>
                    {!hasSlots ? (
                      <td className="is-day-off" colSpan={SLOTS.length}>
                        <span className="admin-schedule__day-off-label">Free</span>
                      </td>
                    ) : (
                      SLOTS.map((row) => {
                        const slot = slotFor(day, row.start, row.end);
                        return (
                          <td key={row.start} className={slot ? 'is-booked' : undefined}>
                            {slot && (
                              <div className="admin-schedule__slot">
                                <strong>{slot.courseCode}</strong>
                                <span>{slot.componentType}</span>
                                <span>{formatRoom(slot.room)}</span>
                              </div>
                            )}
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
      </section>
    </div>
  );
}
