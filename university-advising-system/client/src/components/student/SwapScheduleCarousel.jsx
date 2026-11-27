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

// Same 16px round-stroke icons as the template pages' row actions.
const toggleIconProps = { ...iconProps, width: 16, height: 16 };
const PlusIcon = () => (
  <svg {...toggleIconProps}><line x1="5" y1="12" x2="19" y2="12" /><line x1="12" y1="5" x2="12" y2="19" /></svg>
);
const CheckIcon = () => <svg {...toggleIconProps}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;

// The card's choose-a-group action: + to choose the group shown, ✓ once chosen, with a short label on hover.
export function ChooseGroupButton({ group, chosen, disabled, onClick }) {
  return (
    <button
      type="button"
      className={`icon-btn icon-btn--lg swap-request__toggle${chosen ? ' is-chosen' : ''}`}
      aria-pressed={chosen}
      aria-label={chosen ? `Unchoose Group ${group}` : `Choose Group ${group}`}
      data-tip={chosen ? 'Remove group' : 'Choose group'}
      disabled={disabled}
      onClick={onClick}
    >
      {chosen ? <CheckIcon /> : <PlusIcon />}
    </button>
  );
}

// One schedule at a time: title and action on top, ‹ and › on either side of the schedule.
export default function SwapScheduleCarousel({ items, index, onIndexChange, renderTitle, renderMeta, renderAction, getSlots, footer, ariaLabel = 'Groups to swap into' }) {
  if (!items.length) return null;
  const i = Math.min(index, items.length - 1);
  const item = items[i];
  const single = items.length < 2;
  const go = (delta) => onIndexChange((i + delta + items.length) % items.length);

  // One card: the group's title, its position and the choose icon on top, the schedule between the arrows,
  // and the card's actions (footer) at the bottom.
  return (
    <section className="swap-carousel swap-carousel__card" aria-label={ariaLabel}>
      <div className="swap-carousel__header">
        <div className="swap-carousel__copy">
          <span className="swap-carousel__title">{renderTitle(item)}</span>
          <span className="swap-carousel__meta">
            {[`${i + 1} of ${items.length}`, renderMeta?.(item)].filter(Boolean).join(' · ')}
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
