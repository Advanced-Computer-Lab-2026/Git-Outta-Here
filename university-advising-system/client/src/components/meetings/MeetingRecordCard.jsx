// Requirements: 154, 155, 184–188 — attendance, notes and follow-up actions of one meeting

import React, { useState } from 'react';
import Dropdown from '../common/Dropdown/Dropdown';
import DatePicker from '../common/DatePicker/DatePicker';
import StatusText from '../common/StatusText/StatusText';
import { PenIcon, PlusIcon, TrashIcon } from '../common/Icons/Icons';
import { useToast } from '../../context/ToastContext';
import { meetingService } from '../../services/meetingService';
import { errorMessage } from '../../services/summerService';
import { FOLLOW_UP_TONES, STATUS_TONES, formatDay } from '../../utils/meetingFormat';
import FollowUpDialog, { FollowUpDetails, followUpButtons } from './FollowUpActions';

const ATTENDANCE = [{ value: '', label: 'Not recorded' }, { value: 'Attended', label: 'Attended' }, { value: 'No-show', label: 'No-show' }];
const dueText = (dueDate) => (dueDate ? `Due ${formatDay(`${dueDate}T12:00:00Z`)}` : 'No due date');

/** One saved action, the same for everyone; only the icons differ with what they may do. */
function FollowUpRow({ item, buttons }) {
  return (
    <li>
      <div>
        <span className="meetings__followup-text">{item.text}</span>
        <span className="meetings__followup-due">{dueText(item.dueDate)}</span>
        <FollowUpDetails item={item} />
      </div>
      <div className="meetings__followup-side">
        <StatusText tone={FOLLOW_UP_TONES[item.status]}>{item.status}</StatusText>
        {buttons}
      </div>
    </li>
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
  const [editing, setEditing] = useState([]);
  const drop = (key) => setItems((list) => list.filter((x) => x.key !== key));
  const rowAct = (kind, item) => {
    if (kind === 'edit') setEditing((keys) => [...keys, item.id]);
    else if (kind === 'remove') drop(item.id);
    else onAct(kind, item);
  };
  const OWN_ICONS = [['edit', 'Edit', PenIcon], ['remove', 'Remove', TrashIcon]];
  // Saved actions in their order, without those removed and not yet saved, then the new ones.
  const rows = [
    ...meeting.followUps.map((f) => (f.status === 'Open' ? items.find((item) => item.id === f.id) : f)).filter(Boolean),
    ...items.filter((item) => !item.id),
  ];
  const change = (key, field, value) => setItems((list) => list.map((item) => (item.key === key ? { ...item, [field]: value } : item)));

  const save = async () => {
    setBusy(true);
    try {
      const followUps = items.map(({ id, text, dueDate }) => ({ id, text, dueDate }));
      const saved = await meetingService.saveRecord(meeting.id, { attendance: attendance || null, notes, followUps });
      showSuccess('The meeting record was saved.', 'Saved');
      setItems(editable(saved.followUps));
      setEditing([]);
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
      {rows.length > 0 && (
        <ul className="meetings__followups">
          {rows.map((item, index) => (item.id && !editing.includes(item.id) ? (
            <FollowUpRow
              key={item.id}
              item={item}
              buttons={followUpButtons(item, { canReview: true, onAct: rowAct, extra: item.status === 'Open' ? OWN_ICONS : [] })}
            />
          ) : (
            <li key={item.key} className="meetings__followup-edit">
              <div className="meetings-followup">
                <label className="meetings-field">
                  Action
                  <input type="text" value={item.text} maxLength={500} placeholder="e.g. Send the list of electives" onChange={(event) => change(item.key, 'text', event.target.value)} />
                </label>
                <div className="meetings-field">
                  <label htmlFor={`follow-up-due-${item.key}`}>Due date</label>
                  <DatePicker id={`follow-up-due-${item.key}`} value={item.dueDate || ''} onChange={(value) => change(item.key, 'dueDate', value || null)} placeholder="None" />
                </div>
                <div className="meetings__actions-cell">
                  <button type="button" className="icon-btn" title="Remove" aria-label={`Remove follow-up action ${index + 1}`} onClick={() => drop(item.key)}>
                    <TrashIcon />
                  </button>
                </div>
              </div>
            </li>
          )))}
        </ul>
      )}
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
            ? <ul className="meetings__followups">{meeting.followUps.map((item) => <FollowUpRow key={item.id} item={item} buttons={buttons(item)} />)}</ul>
            : <p className="meetings__note">No follow-up actions.</p>}
        </>
      )}
      {target && <FollowUpDialog target={target} onClose={() => setTarget(null)} onDone={done} />}
    </section>
  );
}
