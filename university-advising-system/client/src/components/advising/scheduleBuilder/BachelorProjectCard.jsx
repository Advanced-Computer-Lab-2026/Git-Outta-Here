// Requirement 60: bachelor-project card on the Mandatory page of the advising schedule builder
// Shown only for an eligible student, right under the credit-hours card. Left, on one line: the title and
// a note beside it. Right: "Selected to be done in <term>" and the switch.
// - On: the active term; the server puts BACH801 in the draft and its hours count at once. The note says
//   how the other courses' extra hours are requested: an advisor needs an approved request first; a
//   coordinator's courses are sent as a request in the advisor's name automatically.
// - Off: the next term (Winter Y is followed by Spring Y+1, Spring Y by Winter Y); the line says this term
//   keeps the full allowance.
// The choice is not carried to the next term: the switch is set again when that term's draft is built.
// The core / humanities limits are checked with the other validation issues on Slots.
import React from 'react';
import { nextTermName } from './courseRules';

const NO_DRAFT = 'Create the draft first';

export default function BachelorProjectCard({
  isCoordinator,
  term,
  allowedHours,
  busy,
  draftExists,
  isProcessed,
  takeProject,
  onToggle,
}) {
  const nextTerm = nextTermName(term) || 'the next term';
  const doneIn = takeProject ? term : nextTerm;
  const locked = busy || !draftExists || isProcessed;
  const switchTitle = !draftExists ? NO_DRAFT
    : takeProject ? `Move the bachelor project to ${nextTerm}` : `Take the bachelor project in ${term}`;

  let note;
  if (takeProject) {
    note = isCoordinator
      ? "Courses you add are sent to the coordinators as an extra-hours request in the advisor's name."
      : 'Each course needs an approved extra-hours request before it can be added.';
  } else {
    const allowance = allowedHours > 0 ? `full ${allowedHours}-hour allowance` : 'full allowance';
    note = `This term keeps the ${allowance}. Switch on to take the project in ${term} instead.`;
  }

  return (
    <section className="schedule-courses__card schedule-bachelor" aria-labelledby="schedule-bachelor-title">
      <div className="schedule-bachelor__row">
        <div className="schedule-bachelor__text">
          <h3 id="schedule-bachelor-title" className="schedule-bachelor__title">Bachelor project</h3>
          <p className="schedule-bachelor__note">{note}</p>
        </div>

        <div className="schedule-bachelor__controls">
          <span className="schedule-bachelor__chosen">Selected to be done in {doneIn}</span>
          <button
            type="button"
            role="switch"
            aria-checked={takeProject}
            aria-label={`Bachelor project in ${term}`}
            title={switchTitle}
            className={`switch${takeProject ? ' is-on' : ''}`}
            disabled={locked}
            onClick={() => onToggle(!takeProject)}
          >
            <span className="switch__knob" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
