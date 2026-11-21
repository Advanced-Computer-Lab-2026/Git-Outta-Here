import React from 'react';
import ScheduleGrid from '../schedule/ScheduleGrid';
import '../schedule/adminSchedule.css';
import '../../pages/coordinator/coordinatorPages.css';
import '../../pages/student/studentSwaps.css';


const iconProps = {
  width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 2.25, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
};
const ChevronLeft = () => <svg {...iconProps}><path d="M15 6l-6 6 6 6" /></svg>;
const ChevronRight = () => <svg {...iconProps}><path d="M9 6l6 6-6 6" /></svg>;

// Weekly grid, drawn with the same classes as the student's weekly schedule.
export function WeeklyGrid({ slots, label }) {
  return <ScheduleGrid slots={slots || []} ariaLabel={label} />;
}

// One schedule at a time: title and action on top, ‹ and › on either side of the schedule.
export default function SwapScheduleCarousel({ items, index, onIndexChange, renderTitle, renderMeta, renderAction, getSlots, footer }) {
  if (!items.length) return null;
  const i = Math.min(index, items.length - 1);
  const item = items[i];
  const single = items.length < 2;
  const go = (delta) => onIndexChange((i + delta + items.length) % items.length);

  // One card: the group's title, its position and the choose icon on top, the schedule between the arrows,
  // and the card's actions (footer) at the bottom.
  return (
    <section className="swap-carousel swap-carousel__card" aria-label="Groups to swap into">
      <div className="swap-carousel__header">
        <div className="swap-carousel__copy">
          <span className="swap-carousel__title">{renderTitle(item)}</span>
          <span className="swap-carousel__meta">
            {i + 1} of {items.length}{renderMeta ? ` · ${renderMeta(item)}` : ''}
          </span>
        </div>
        {renderAction(item)}
      </div>

      <div className="swap-carousel__body">
        <button
          type="button"
          className="icon-btn icon-btn--lg swap-carousel__arrow swap-carousel__arrow--prev"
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
          className="icon-btn icon-btn--lg swap-carousel__arrow swap-carousel__arrow--next"
          aria-label="Next schedule"
          disabled={single}
          onClick={() => go(1)}
        >
          <ChevronRight />
        </button>
      </div>

      {footer && <div className="swap-carousel__footer">{footer}</div>}
    </section>
  );}
