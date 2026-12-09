// Requirements: 154, 155 — attendance, notes and follow-up actions of one meeting

import React, { useState } from 'react';
import Dropdown from '../common/Dropdown/Dropdown';
import DatePicker from '../common/DatePicker/DatePicker';
import StatusText from '../common/StatusText/StatusText';
import { PlusIcon, TrashIcon } from '../common/Icons/Icons';
import { useToast } from '../../context/ToastContext';
import { meetingService } from '../../services/meetingService';
import { errorMessage } from '../../services/summerService';
import { STATUS_TONES, formatDay } from '../../utils/meetingFormat';

const ATTENDANCE = [{ value: '', label: 'Not recorded' }, { value: 'Attended', label: 'Attended' }, { value: 'No-show', label: 'No-show' }];
const FOLLOW_UP = [{ value: 'Open', label: 'Open' }, { value: 'Done', label: 'Done' }];
const dueText = (dueDate) => (dueDate ? `Due ${formatDay(`${dueDate}T12:00:00Z`)}` : 'No due date');

function FollowUpList({ items }) {
  if (!items.length) return <p className="meetings__note">No follow-up actions.</p>;
  return (
    <ul className="meetings__followups">
      {items.map((item) => (
        <li key={item.id}>
          <div>
            <span className="meetings__followup-text">{item.text}</span>
            <span className="meetings__followup-due">{dueText(item.dueDate)}</span>
          </div>
          <StatusText tone={item.status === 'Done' ? 'active' : 'pending'}>{item.status}</StatusText>
        </li>
      ))}
    </ul>
  );
}

function RecordForm({ meeting, onSaved }) {
  const { showSuccess, showError } = useToast();
  const [attendance, setAttendance] = useState(meeting.attendance || '');
  const [notes, setNotes] = useState(meeting.notes || '');
  const [items, setItems] = useState(() => meeting.followUps.map((f) => ({ ...f, key: f.id })));
  const [busy, setBusy] = useState(false);
  const change = (key, field, value) => setItems((list) => list.map((item) => (item.key === key ? { ...item, [field]: value } : item)));

  const save = async () => {
    setBusy(true);
    try {
      const followUps = items.map(({ id, text, dueDate, status }) => ({ id, text, dueDate, status }));
      const saved = await meetingService.saveRecord(meeting.id, { attendance: attendance || null, notes, followUps });
      showSuccess('The meeting record was saved.', 'Saved');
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
          onClick={() => setItems((list) => [...list, { key: `new-${Date.now()}`, text: '', dueDate: null, status: 'Open' }])}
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
          <div className="meetings-field">
            <label htmlFor={`follow-up-status-${item.key}`}>Status</label>
            <Dropdown id={`follow-up-status-${item.key}`} options={FOLLOW_UP} value={item.status} onChange={(value) => change(item.key, 'status', value)} />
          </div>
          <button type="button" className="icon-btn" title="Remove" aria-label={`Remove follow-up action ${index + 1}`} onClick={() => setItems((list) => list.filter((x) => x.key !== item.key))}>
            <TrashIcon />
          </button>
        </div>
      ))}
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
  const { canRecord, canSeeNotes } = meeting.permissions;
  if (!canRecord && !meeting.attendance && !meeting.followUps.length && !meeting.notes) return null;
  const title = canRecord || canSeeNotes ? 'Meeting record' : 'Follow-up actions';

  return (
    <section className="acct-card meetings__card" aria-label={title}>
      <div className="meetings__head">
        <h3 className="meetings__title">{title}</h3>
        {meeting.attendance && <StatusText tone={STATUS_TONES[meeting.attendance]}>{meeting.attendance}</StatusText>}
      </div>
      {canRecord ? <RecordForm meeting={meeting} onSaved={onSaved} /> : (
        <>
          {canSeeNotes && <p className="meetings__text">{meeting.notes || 'No notes.'}</p>}
          <FollowUpList items={meeting.followUps} />
        </>
      )}
    </section>
  );
}
