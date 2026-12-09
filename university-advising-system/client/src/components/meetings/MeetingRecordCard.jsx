// Requirements: 154, 155, 184–188 — attendance, notes and follow-up actions of one meeting

import React, { useState } from 'react';
import Dropdown from '../common/Dropdown/Dropdown';
import DatePicker from '../common/DatePicker/DatePicker';
import StatusText from '../common/StatusText/StatusText';
import { CheckIcon, PlusIcon, TrashIcon } from '../common/Icons/Icons';
import { useToast } from '../../context/ToastContext';
import { meetingService } from '../../services/meetingService';
import { errorMessage } from '../../services/summerService';
import { FOLLOW_UP_TONES, STATUS_TONES, formatDay } from '../../utils/meetingFormat';
import FollowUpDialog, { FollowUpDetails, followUpButtons } from './FollowUpActions';

const ATTENDANCE = [{ value: '', label: 'Not recorded' }, { value: 'Attended', label: 'Attended' }, { value: 'No-show', label: 'No-show' }];
const dueText = (dueDate) => (dueDate ? `Due ${formatDay(`${dueDate}T12:00:00Z`)}` : 'No due date');

function FollowUpList({ items, buttons }) {
  return (
    <ul className="meetings__followups">
      {items.map((item) => (
        <li key={item.id}>
          <div>
            <span className="meetings__followup-text">{item.text}</span>
            <span className="meetings__followup-due">{dueText(item.dueDate)}</span>
            <FollowUpDetails item={item} />
          </div>
          <div className="meetings__followup-side">
            <StatusText tone={FOLLOW_UP_TONES[item.status]}>{item.status}</StatusText>
            {buttons(item)}
          </div>
        </li>
      ))}
    </ul>
  );
}

const editable = (followUps) => followUps.filter((f) => f.status === 'Open').map((f) => ({ ...f, key: f.id }));

function RecordForm({ meeting, onSaved, onAct, reviewed }) {
  const { showSuccess, showError } = useToast();
  const [attendance, setAttendance] = useState(meeting.attendance || '');
  const [notes, setNotes] = useState(meeting.notes || '');
  const [items, setItems] = useState(() => editable(meeting.followUps));
  const [busy, setBusy] = useState(false);
  const [seen, setSeen] = useState(reviewed);
  // After a review the open actions are read again, keeping what is typed and not yet saved elsewhere in the form.
  if (seen !== reviewed) {
    setSeen(reviewed);
    setItems((list) => {
      const typed = new Map(list.map((item) => [item.id, item]));
      return [...editable(meeting.followUps).map((item) => typed.get(item.id) || item), ...list.filter((item) => !item.id)];
    });
  }
  const locked = meeting.followUps.filter((f) => f.status !== 'Open');
  const change = (key, field, value) => setItems((list) => list.map((item) => (item.key === key ? { ...item, [field]: value } : item)));

  const save = async () => {
    setBusy(true);
    try {
      const followUps = items.map(({ id, text, dueDate }) => ({ id, text, dueDate }));
      const saved = await meetingService.saveRecord(meeting.id, { attendance: attendance || null, notes, followUps });
      showSuccess('The meeting record was saved.', 'Saved');
      setItems(editable(saved.followUps));
      setBusy(false);
      onSaved(saved);
    } catch (err) {
      showError(errorMessage(err, 'The record could not be saved.'));
      setBusy(false);
    }
  };

  return (
    <div className="meetings-form">
      <div className="meetings-field">
        <label htmlFor="meeting-attendance">Attendance</label>
        <Dropdown id="meeting-attendance" options={ATTENDANCE} value={attendance} onChange={setAttendance} />
      </div>
      <label className="meetings-field">
        Notes
        <textarea value={notes} maxLength={4000} placeholder="e.g. Reviewed the study plan and the elective options" onChange={(event) => setNotes(event.target.value)} />
      </label>
      <div className="meetings__subhead">
        <span className="meetings__followup-title">Follow-up actions</span>
        <button
          type="button"
          className="icon-btn"
          title="Add follow-up"
          aria-label="Add follow-up"
          onClick={() => setItems((list) => [...list, { key: `new-${Date.now()}`, text: '', dueDate: null }])}
        >
          <PlusIcon />
        </button>
      </div>
      {items.map((item, index) => (
        <div key={item.key} className="meetings-followup">
          <label className="meetings-field">
            Action
            <input type="text" value={item.text} maxLength={500} placeholder="e.g. Send the list of electives" onChange={(event) => change(item.key, 'text', event.target.value)} />
          </label>
          <div className="meetings-field">
            <label htmlFor={`follow-up-due-${item.key}`}>Due date</label>
            <DatePicker id={`follow-up-due-${item.key}`} value={item.dueDate || ''} onChange={(value) => change(item.key, 'dueDate', value || null)} placeholder="None" />
          </div>
          <div className="meetings__actions-cell">
            {item.id && (
              <button type="button" className="icon-btn" title="Mark completed" aria-label={`Mark follow-up action ${index + 1} completed`} onClick={() => onAct('complete', item)}>
                <CheckIcon />
              </button>
            )}
            <button type="button" className="icon-btn" title="Remove" aria-label={`Remove follow-up action ${index + 1}`} onClick={() => setItems((list) => list.filter((x) => x.key !== item.key))}>
              <TrashIcon />
            </button>
          </div>
        </div>
      ))}
      {locked.length > 0 && <FollowUpList items={locked} buttons={(item) => followUpButtons(item, { canReview: true, onAct })} />}
      <div className="meetings__buttons">
        <button type="button" className="btn meetings__primary" disabled={busy || items.some((item) => !item.text.trim())} onClick={save}>
          {busy ? 'Saving…' : 'Save'}
        </button>
      </div>
    </div>
  );
}

/** The host gets the form; other staff read the record; whoever booked sees attendance and follow-ups. */
export default function MeetingRecordCard({ meeting, onSaved }) {
  const [target, setTarget] = useState(null);
  const [reviewed, setReviewed] = useState(0);
  const { canRecord, canSeeNotes, canSubmitFollowUps, canReviewFollowUps } = meeting.permissions;
  if (!canRecord && !meeting.attendance && !meeting.followUps.length && !meeting.notes) return null;
  const title = canRecord || canSeeNotes ? 'Meeting record' : 'Follow-up actions';

  const act = (kind, item) => setTarget({ kind, item, meetingId: meeting.id });
  const done = (updated) => {
    setTarget(null);
    setReviewed((count) => count + 1);
    onSaved(updated);
  };
  const buttons = (item) => followUpButtons(item, { canSubmit: canSubmitFollowUps, canReview: canReviewFollowUps, onAct: act });

  return (
    <section className="acct-card meetings__card" aria-label={title}>
      <div className="meetings__head">
        <h3 className="meetings__title">{title}</h3>
        {meeting.attendance && <StatusText tone={STATUS_TONES[meeting.attendance]}>{meeting.attendance}</StatusText>}
      </div>
      {canRecord ? <RecordForm meeting={meeting} onSaved={onSaved} onAct={act} reviewed={reviewed} /> : (
        <>
          {canSeeNotes && <p className="meetings__text">{meeting.notes || 'No notes.'}</p>}
          {meeting.followUps.length
            ? <FollowUpList items={meeting.followUps} buttons={buttons} />
            : <p className="meetings__note">No follow-up actions.</p>}
        </>
      )}
      {target && <FollowUpDialog target={target} onClose={() => setTarget(null)} onDone={done} />}
    </section>
  );
}
