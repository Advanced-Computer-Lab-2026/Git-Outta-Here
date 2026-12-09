// Requirements: 184, 186–189 — the icons and dialogs that submit and review a follow-up action and book its meeting

import React, { useState } from 'react';
import ConfirmDialog from '../common/ConfirmDialog/ConfirmDialog';
import DatePicker from '../common/DatePicker/DatePicker';
import { CalendarCheckIcon, CalendarPlusIcon, CheckIcon, ReviewIcon, SendIcon } from '../common/Icons/Icons';
import { useToast } from '../../context/ToastContext';
import { meetingService } from '../../services/meetingService';
import { errorMessage } from '../../services/summerService';
import { formatDay } from '../../utils/meetingFormat';
import FollowUpTimeDialog from './FollowUpTimeDialog';

/** The note, the feedback and the discussion, under the text of an action. */
export function FollowUpDetails({ item }) {
  return (
    <>
      {item.note && <span className="meetings__sub">Note: {item.note}</span>}
      {item.feedback && <span className="meetings__sub">Feedback: {item.feedback}</span>}
      {item.linkedMeetingAt && <span className="meetings__sub">Discussion on {formatDay(item.linkedMeetingAt)}</span>}
    </>
  );
}

/** What the signed-in person can do with an action; each icon calls onAct(kind, item). Returns null when nothing. */
export function followUpButtons(item, { canSubmit, canReview, onAct }) {
  const needsMeeting = item.status === 'Needs Meeting';
  const waiting = needsMeeting || item.status === 'Under Review';
  // The discussion can move while it has not started.
  const movable = item.status === 'Under Review' && Boolean(item.linkedMeetingAt) && new Date(item.linkedMeetingAt) > new Date();
  const options = [
    canSubmit && (item.status === 'Open' || needsMeeting) && ['submit', 'Submit as done', SendIcon],
    canSubmit && needsMeeting && ['book', 'Choose a meeting time', CalendarPlusIcon],
    canSubmit && movable && ['move', 'Change the meeting time', CalendarCheckIcon],
    canReview && waiting && ['review', 'Review', ReviewIcon],
    canReview && item.status === 'Open' && ['complete', 'Mark completed', CheckIcon],
  ].filter(Boolean);
  if (!options.length) return null;
  return (
    <div className="meetings__actions-cell">
      {options.map(([kind, label, Icon]) => (
        <button key={kind} type="button" className="icon-btn" title={label} aria-label={`${label}: ${item.text}`} onClick={() => onAct(kind, item)}>
          <Icon />
        </button>
      ))}
    </div>
  );
}

const DONE = {
  submit: ['Submitted', 'The action is now under review.'],
  complete: ['Completed', 'The action was marked completed.'],
  accept: ['Accepted', 'The action is completed.'],
  reject: ['Rejected', 'The new action was assigned.'],
  meeting: ['Meeting requested', 'They were asked to book one of your open times.'],
};

/** target: { kind: 'submit' | 'complete' | 'review', item, meetingId }. onDone receives the updated meeting. */
function DecisionDialog({ target, onClose, onDone }) {
  const { kind, item, meetingId } = target;
  const { showSuccess } = useToast();
  const [decision, setDecision] = useState('');
  const [note, setNote] = useState('');
  const [nextText, setNextText] = useState('');
  const [nextDueDate, setNextDueDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async () => {
    setBusy(true);
    setError('');
    try {
      const chosen = kind === 'complete' ? 'accept' : decision;
      const meeting = kind === 'submit'
        ? await meetingService.submitFollowUp(meetingId, item.id, note.trim())
        : await meetingService.reviewFollowUp(meetingId, item.id, {
          decision: chosen, feedback: chosen === 'accept' ? '' : note.trim(), nextText: nextText.trim(), nextDueDate: nextDueDate || null,
        });
      const [title, message] = DONE[kind === 'review' ? decision : kind];
      showSuccess(message, title);
      onDone(meeting);
    } catch (err) {
      setError(errorMessage(err, 'The follow-up action could not be updated.'));
      setBusy(false);
    }
  };

  const shared = { idPrefix: 'follow-up', busy, error, onCancel: onClose, onConfirm: run };

  if (kind === 'complete') {
    return <ConfirmDialog {...shared} title="Mark as completed?" description={item.text} confirmLabel="Mark Completed" />;
  }

  if (kind === 'submit') {
    return (
      <ConfirmDialog {...shared} title="Submit for review?" description={item.text} confirmLabel="Submit">
        <div className="meetings-form">
          <label className="meetings-field">
            Note (optional)
            <textarea value={note} maxLength={500} placeholder="e.g. I emailed you the list of electives" onChange={(event) => setNote(event.target.value)} />
          </label>
        </div>
      </ConfirmDialog>
    );
  }

  const choices = [
    ['accept', 'Accept as completed'],
    ['reject', 'Reject and assign a new action'],
    // A meeting already asked for is not asked for again.
    item.status === 'Under Review' && ['meeting', 'Needs another meeting'],
  ].filter(Boolean);

  return (
    <ConfirmDialog
      {...shared}
      title="Review follow-up action"
      description={item.note ? `${item.text}. Note: ${item.note}` : item.text}
      confirmLabel="Save Decision"
      confirmDisabled={!decision || (decision === 'reject' && !nextText.trim())}
    >
      <div className="meetings-form">
        <div className="confirm-dialog__group" role="radiogroup" aria-label="Decision">
          <span className="confirm-dialog__label">Decision</span>
          {choices.map(([value, label]) => (
            <label key={value} className="confirm-dialog__option">
              <input type="radio" name="follow-up-decision" checked={decision === value} onChange={() => setDecision(value)} />
              <span>{label}</span>
            </label>
          ))}
        </div>
        {decision === 'reject' && (
          <>
            <label className="meetings-field">
              New action
              <input type="text" value={nextText} maxLength={500} placeholder="e.g. Add the two missing courses" onChange={(event) => setNextText(event.target.value)} />
            </label>
            <div className="meetings-field">
              <label htmlFor="follow-up-next-due">Due date</label>
              <DatePicker id="follow-up-next-due" value={nextDueDate} onChange={(value) => setNextDueDate(value || '')} placeholder="None" />
            </div>
          </>
        )}
        {(decision === 'reject' || decision === 'meeting') && (
          <label className="meetings-field">
            Feedback (optional)
            <textarea value={note} maxLength={500} placeholder="e.g. Let us go through the prerequisites together" onChange={(event) => setNote(event.target.value)} />
          </label>
        )}
      </div>
    </ConfirmDialog>
  );
}

/** Choosing a time has its own dialog; everything else is a decision on the action. */
export default function FollowUpDialog(props) {
  const { kind } = props.target;
  return kind === 'book' || kind === 'move' ? <FollowUpTimeDialog {...props} /> : <DecisionDialog {...props} />;
}
