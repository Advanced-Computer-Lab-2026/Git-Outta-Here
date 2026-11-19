import React from 'react';
import { formatRoom } from '../../utils/formatUtils';
import '../schedule/adminSchedule.css';
import '../../pages/coordinator/coordinatorPages.css';
import '../../pages/student/studentSwaps.css';

const DAYS = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];
const SLOTS = [
  { start: '08:15', end: '09:45' }, { start: '10:00', end: '11:30' },
  { start: '11:45', end: '13:15' }, { start: '13:45', end: '15:15' },
  { start: '15:45', end: '17:15' },
];

const iconProps = {
  width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 2.25, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
};
const ChevronLeft = () => <svg {...iconProps}><path d="M15 6l-6 6 6 6" /></svg>;
const ChevronRight = () => <svg {...iconProps}><path d="M9 6l6 6-6 6" /></svg>;

// Weekly grid, drawn with the same classes as the student's weekly schedule.
export function WeeklyGrid({ slots, label }) {
  const list = slots || [];
  return (
    <div className="admin-schedule__table-scroll">
      <table className="admin-schedule__table" aria-label={label}>
        <thead>
          <tr>
            <th scope="col" className="admin-schedule__day-heading">Day \ Slot</th>
            {SLOTS.map((row) => <th key={row.start} scope="col">{row.start} – {row.end}</th>)}
          </tr>
        </thead>
        <tbody>
          {DAYS.map((day) => {
            const daySlots = list.filter((s) => s.day === day);
            return (
              <tr key={day}>
                <th scope="row" className="admin-schedule__day">{day}</th>
                {daySlots.length === 0 ? (
                  <td className="is-day-off" colSpan={SLOTS.length}>
                    <span className="admin-schedule__day-off-label">Free</span>
                  </td>
                ) : (
                  SLOTS.map((row) => {
                    const slot = daySlots.find((s) => s.startTime === row.start && s.endTime === row.end);
                    return (
                      <td key={row.start} className={slot ? 'is-booked' : undefined}>
                        {slot && (
                          <div className="admin-schedule__slot">
                            <strong>{slot.courseCode}</strong>
                            <span>{slot.componentType}</span>
                            {slot.room && <span>{formatRoom(slot.room)}</span>}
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

// One schedule at a time: title and action on top, ‹ and › on either side of the schedule.
export default function SwapScheduleCarousel({ items, index, onIndexChange, renderTitle, renderMeta, renderAction, getSlots }) {
  if (!items.length) return null;
  const i = Math.min(index, items.length - 1);
  const item = items[i];
  const single = items.length < 2;
  const go = (delta) => onIndexChange((i + delta + items.length) % items.length);

  return (
    <div className="swap-carousel">
      <div className="swap-carousel__header">
        <div className="swap-carousel__copy">
          <span className="swap-carousel__title">{renderTitle(item)}</span>
          <span className="swap-carousel__meta">
            {i + 1} of {items.length}{renderMeta ? ` · ${renderMeta(item)}` : ''}
          </span>
        </div>
        {renderAction(item)}
      </div>

      <div className="swap-carousel__body swap-carousel__card">
        <button
          type="button"
          className="coordinator-advisor__action coordinator-advisor__action--icon swap-carousel__arrow"
          aria-label="Previous schedule"
          disabled={single}
          onClick={() => go(-1)}
        >
          <ChevronLeft />
        </button>
        <div className="swap-carousel__grid">
          <WeeklyGrid slots={getSlots(item)} label={`Weekly schedule for ${renderTitle(item)}`} />
        </div>
        <button
          type="button"
          className="coordinator-advisor__action coordinator-advisor__action--icon swap-carousel__arrow"
          aria-label="Next schedule"
          disabled={single}
          onClick={() => go(1)}
        >
          <ChevronRight />
        </button>
      </div>
    </div>
  );
}
