import React from 'react';
import './adminSchedule.css';
import './PendingScheduleCard.css';

/**
 * The schedule card while there is no schedule to show (a draft that is hidden or not saved yet, reopened, or not
 * created): title, a short note and the same icons the schedule card has, at its top right, so they never disappear.
 * Used by the student's weekly schedule and exam schedule, and the student details pages of the Administrator,
 * Coordinator and Advisor.
 */
export default function PendingScheduleCard({ title, text, actions = null, label = 'Weekly calendar' }) {
  return (
    <section className="admin-schedule__calendar-card acct-schedule__card pending-schedule-card" aria-label={label}>
      <div className="weekly-schedule__card-tools no-print">{actions}</div>
      <h3 className="admin-schedule__calendar-title">{title}</h3>
      <p className="pending-schedule-card__text">{text}</p>
    </section>
  );
}

/** The card's title and note for staff, from the student's workflow status and why no schedule was returned. */
export function staffPendingSchedule(workflowStatus, loadError = '') {
  if (loadError && !/no saved draft|no schedule/i.test(loadError)) {
    return { title: 'The schedule could not be loaded', text: loadError };
  }
  if (workflowStatus === 'Reopened') {
    return {
      title: 'This schedule is a draft again',
      text: 'The advisor reopened it. It appears here once the advisor saves the draft, marks it ready for review or processes it.',
    };
  }
  if (!workflowStatus || workflowStatus === 'Not Started') {
    return { title: 'No schedule yet', text: 'No schedule has been started for this student yet.' };
  }
  return {
    title: 'This schedule is still a draft',
    text: 'The advisor has not saved it yet. It appears here once they click Save draft, mark it ready for review or process it.',
  };
}
