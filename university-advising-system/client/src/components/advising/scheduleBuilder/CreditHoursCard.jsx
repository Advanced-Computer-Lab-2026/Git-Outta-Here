// Requirement 73: credit-hours card shared by the builder pages
// Left: Remaining, Selected, Allowed and Extra (each label beside its number) with a progress bar under
// them. Right (`controls`): the page's own controls, which run from the figures down to the bar.
// `extraFigure` adds one more figure (the bachelor-project counters); `children` go under the card's line
// (warnings).
import React from 'react';

export default function CreditHoursCard({ creditHours, extraFigure = null, controls = null, children = null }) {
  const totalHours = creditHours.totalAllowedHours;
  const fill = totalHours > 0 ? Math.min(100, Math.round((creditHours.selectedHours / totalHours) * 100)) : 0;
  const over = creditHours.isOverLimit;

  return (
    <section className="schedule-courses__card" aria-label="Credit hours">
      <div className={`schedule-courses__meter${over ? ' is-over' : ''}`}>
        <div className="schedule-courses__meter-main">
          <dl className="schedule-courses__figures">
            <div className="schedule-courses__figure schedule-courses__figure--main">
              <dt>{over ? 'Over the limit' : 'Remaining'}</dt>
              <dd>{over ? creditHours.selectedHours - totalHours : creditHours.remainingHours}</dd>
            </div>
            <div className="schedule-courses__figure">
              <dt>Selected</dt>
              <dd>{creditHours.selectedHours}</dd>
            </div>
            <div className="schedule-courses__figure">
              <dt>Allowed</dt>
              <dd>{creditHours.allowedHours}</dd>
            </div>
            <div className="schedule-courses__figure">
              <dt>Extra</dt>
              <dd>{creditHours.extraHours}</dd>
            </div>
            {extraFigure && (
              <div className="schedule-courses__figure">
                <dt>{extraFigure.label}</dt>
                <dd>{extraFigure.value}</dd>
              </div>
            )}
          </dl>

          {/* --fill comes from data, so it is passed as a custom property (see styling.md). */}
          <div
            className="schedule-courses__bar"
            role="progressbar"
            aria-label={`${creditHours.selectedHours} of ${totalHours} credit hours selected`}
            aria-valuemin={0}
            aria-valuemax={totalHours}
            aria-valuenow={creditHours.selectedHours}
            style={{ '--fill': `${fill}%` }}
          />
        </div>

        {controls && <div className="schedule-courses__controls">{controls}</div>}
      </div>

      {children}
    </section>
  );
}
