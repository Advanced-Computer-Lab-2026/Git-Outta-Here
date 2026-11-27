import React, { useMemo } from 'react';
import './adminSchedule.css';

// Same day order and time rows as the student's WeeklySchedule grid.
export const GRID_DAYS = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];
export const GRID_SLOTS = [
  { start: '08:15', end: '09:45' },
  { start: '10:00', end: '11:30' },
  { start: '11:45', end: '13:15' },
  { start: '13:45', end: '15:15' },
  { start: '15:45', end: '17:15' },
];

const keyOf = (slot, idx) => String(slot.slotId || slot._id || `${slot.courseCode}-${slot.componentType}-${idx}`);

/**
 * Renders a weekly grid using the same markup and `admin-schedule__*` classes as
 * WeeklySchedule. Each cell may hold several slots; `renderSlot` decides how
 * a slot is drawn so the grid can serve both the "available" and "draft" views.
 *
 * Optional marks (used by the advising schedule builder for the student's preferences):
 * - dayMark(day) -> { className, title } on the day's row
 * - columnMark(row) -> { className, title, note } on a time column's header (note = short text under the time)
 * - cellClass(day, row, slotsInCell) -> extra class on a slot cell (the whole square), e.g. a preferred or avoided tint
 * - dayNote(day) -> short muted text under the day name (e.g. "Day off"), or nothing
 */
export default function TemplateGrid({ slots = [], renderSlot, ariaLabel = 'Weekly schedule', dayMark, columnMark, dayNote, cellClass }) {
  const cellSlots = (day, row) =>
    slots.filter((s) => s.day === day && s.startTime === row.start && s.endTime === row.end);

  const dayHasSlots = useMemo(() => {
    const map = {};
    GRID_DAYS.forEach((day) => {
      map[day] = GRID_SLOTS.some((row) =>
        slots.some((s) => s.day === day && s.startTime === row.start && s.endTime === row.end)
      );
    });
    return map;
  }, [slots]);

  const hasAny = slots.length > 0;

  return (
    <div className="admin-schedule__table-scroll">
      <table className="admin-schedule__table" aria-label={ariaLabel}>
        <thead>
          <tr>
            <th scope="col" className="admin-schedule__day-heading">Day \ Slot</th>
            {GRID_SLOTS.map((row, idx) => (
              <th key={idx} scope="col" className={columnMark?.(row)?.className} title={columnMark?.(row)?.title}>
                {row.start} – {row.end}
                {columnMark?.(row)?.note && <span className="admin-schedule__day-note">{columnMark(row).note}</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {GRID_DAYS.map((day) => {
            const isDayOff = hasAny && !dayHasSlots[day];
            const dayInfo = dayMark?.(day);
            const note = dayNote?.(day);
            return (
              <tr key={day} className={dayInfo?.className} title={dayInfo?.title}>
                <th scope="row" className="admin-schedule__day">
                  {day}
                  {note && <span className="admin-schedule__day-note">{note}</span>}
                </th>
                {isDayOff ? (
                  <td className="is-day-off" colSpan={GRID_SLOTS.length}>
                    <span className="admin-schedule__day-off-label">Free</span>
                  </td>
                ) : (
                  GRID_SLOTS.map((row, idx) => {
                    const inCell = cellSlots(day, row);
                    return (
                      <td key={idx} className={[inCell.length ? 'is-booked' : '', inCell.length ? cellClass?.(day, row, inCell) : ''].filter(Boolean).join(' ') || undefined}>
                        {inCell.length > 0 && (
                          <div className="admin-slot-schedule__stack">
                            {inCell.map((slot, i) => (
                              <React.Fragment key={keyOf(slot, i)}>
                                {i > 0 && <div className="admin-slot-schedule__divider" aria-hidden="true" />}
                                {renderSlot(slot)}
                              </React.Fragment>
                            ))}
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
  );
}
