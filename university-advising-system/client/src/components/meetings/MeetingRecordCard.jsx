// Requirements: 154, 155, 184–188 — the record and the follow-up actions tabs of one meeting

import React, { useState } from 'react';
import ConfirmDialog from '../common/ConfirmDialog/ConfirmDialog';
import DatePicker from '../common/DatePicker/DatePicker';
import StatusText from '../common/StatusText/StatusText';
import Table from '../common/Table/Table';
import { PenIcon, PlusIcon, TrashIcon } from '../common/Icons/Icons';
import { useToast } from '../../context/ToastContext';
import { meetingService } from '../../services/meetingService';
import { errorMessage } from '../../services/summerService';
import advisorFeedbackService from '../../services/advisorFeedbackService';
import { FOLLOW_UP_TONES, formParts, formatDay } from '../../utils/meetingFormat';
import FollowUpDialog, { FollowUpDetails, followUpButtons } from './FollowUpActions';

const ATTENDANCE = ['Attended', 'No-show'];
const OWN_ICONS = [['edit', 'Edit', PenIcon], ['remove', 'Remove', TrashIcon]];
const toPayload = (list) => list.map(({ id, text, dueDate }) => ({ id, text, dueDate }));

/** The host records attendance and notes. Attendance is final once saved, so setting it is confirmed first. */
function RecordForm({ meeting, report, onSaved, onReportSaved }) {
  const { showSuccess, showError } = useToast();
  const [attendance, setAttendance] = useState(meeting.attendance || '');
  // On a Report meeting (advisor feedback) the notes are the meeting's outcome, which the other person sees
  const [notes, setNotes] = useState(meeting.notes || report?.outcome || '');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const locked = Boolean(meeting.attendance);
  const changed = attendance !== (meeting.attendance || '') || notes !== (meeting.notes || '');

  const save = async () => {
    setBusy(true);
    try {
      const saved = await meetingService.saveRecord(meeting.id, { attendance: attendance || null, notes, followUps: toPayload(meeting.followUps) });
      const started = new Date(meeting.startsAt).getTime() <= Date.now();
      // Only a meeting that took place has an outcome: a No-show keeps the text as notes and the request stays open
      if (report && started && attendance === 'Attended' && notes.trim() && notes.trim() !== (report.outcome || '')) {
        await advisorFeedbackService.recordOutcome(report.id, notes.trim());
        await onReportSaved?.();
      }
      showSuccess('The meeting record was saved.', 'Saved');
      onSaved(saved);
    } catch (err) {
      showError(errorMessage(err, 'The record could not be saved.'));
    } finally {
      setConfirming(false);
      setBusy(false);
    }
  };

  return (
    <div className="meetings-form">
      <div className="meetings-field">
        <span id="attendance-label">Attendance</span>
        <div className="meetings-toggle" role="group" aria-labelledby="attendance-label">
          {ATTENDANCE.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={attendance === value}
              disabled={locked}
              onClick={() => setAttendance(attendance === value ? '' : value)}
            >
              {value}
            </button>
          ))}
        </div>
        {locked && <p className="meetings__note">Attendance cannot be changed once saved.</p>}
      </div>
      <label className="meetings-field">
        {report ? 'Outcome' : 'Notes'}
        {report && <span className="meetings__note">Saved as the outcome when Attendance is Attended.</span>}
        <textarea value={notes} maxLength={report ? 2000 : 4000} placeholder={report ? 'e.g. Agreed to reply to students within two working days' : 'e.g. Reviewed the study plan and the elective options'} onChange={(event) => setNotes(event.target.value)} />
      </label>
      <div className="meetings__buttons">
        <button type="button" className="btn meetings__primary" disabled={busy || !changed} onClick={() => (!locked && attendance ? setConfirming(true) : save())}>
          {busy ? 'Saving…' : 'Save'}
        </button>
      </div>
      {confirming && (
        <ConfirmDialog
          idPrefix="attendance"
          title={`Record as ${attendance}?`}
          description="Attendance cannot be changed after it is saved."
          confirmLabel="Save"
          busy={busy}
          onCancel={() => setConfirming(false)}
          onConfirm={save}
        />
      )}
    </div>
  );
}

/** The host writes the record; other staff read it. */
export function MeetingRecord({ meeting, report, onSaved, onReportSaved }) {
  if (meeting.permissions.canRecord) return <RecordForm meeting={meeting} report={report} onSaved={onSaved} onReportSaved={onReportSaved} />;
  return <p className="meetings__text">{meeting.notes || 'No notes.'}</p>;
}

/** Adding or editing one action; the whole record is saved with it. */
function ActionDialog({ item, onClose, onSave }) {
  const [text, setText] = useState(item?.text || '');
  const [dueDate, setDueDate] = useState(item?.dueDate || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await onSave({ ...(item && { id: item.id }), text: text.trim(), dueDate: dueDate || null });
    } catch (err) {
      setError(errorMessage(err, 'The follow-up action could not be saved.'));
      setBusy(false);
    }
  };

  return (
    <ConfirmDialog
      idPrefix="follow-up-item"
      title={item ? 'Edit follow-up action' : 'Add follow-up action'}
      confirmLabel={item ? 'Save' : 'Add'}
      busy={busy}
      confirmDisabled={!text.trim()}
      error={error}
      onCancel={onClose}
      onConfirm={save}
    >
      <div className="meetings-form meetings-form--dates">
        <label className="meetings-field">
          Action
          <input type="text" value={text} maxLength={500} placeholder="e.g. Send the list of electives" onChange={(event) => setText(event.target.value)} />
        </label>
        <div className="meetings-field meetings-field--up">
          <label htmlFor="follow-up-item-due">Due date</label>
          <DatePicker id="follow-up-item-due" value={dueDate} min={formParts(Date.now()).date} onChange={(value) => setDueDate(value || '')} placeholder="None" />
        </div>
      </div>
    </ConfirmDialog>
  );
}

/** The actions of the meeting as a table, the same for everyone; only the icons differ with what they may do. */
export function MeetingFollowUps({ meeting, onSaved }) {
  const { showSuccess } = useToast();
  const [editing, setEditing] = useState(null); // null | 'new' | item
  const [removing, setRemoving] = useState(null);
  const [removeError, setRemoveError] = useState('');
  const [busy, setBusy] = useState(false);
  const [target, setTarget] = useState(null);
  const { canRecord, canSubmitFollowUps, canReviewFollowUps } = meeting.permissions;

  const saveList = async (list, title, message) => {
    const saved = await meetingService.saveRecord(meeting.id, { attendance: meeting.attendance, notes: meeting.notes || '', followUps: toPayload(list) });
    showSuccess(message, title);
    onSaved(saved);
  };

  const saveItem = async (item) => {
    const list = item.id ? meeting.followUps.map((f) => (f.id === item.id ? item : f)) : [...meeting.followUps, item];
    await saveList(list, 'Saved', item.id ? 'The follow-up action was updated.' : 'The follow-up action was added.');
    setEditing(null);
  };

  const remove = async () => {
    setBusy(true);
    setRemoveError('');
    try {
      await saveList(meeting.followUps.filter((f) => f.id !== removing.id), 'Removed', 'The follow-up action was removed.');
      setRemoving(null);
    } catch (err) {
      setRemoveError(errorMessage(err, 'The follow-up action could not be removed.'));
    } finally {
      setBusy(false);
    }
  };

  const act = (kind, item) => {
    if (kind === 'edit') setEditing(item);
    else if (kind === 'remove') { setRemoveError(''); setRemoving(item); } else setTarget({ kind, item, meetingId: meeting.id });
  };

  const columns = [
    { key: 'text', title: 'Follow-up action', minWidth: 200, render: (value, item) => <>{value}<FollowUpDetails item={item} /></> },
    { key: 'dueDate', title: 'Due date', nowrap: true, render: (value) => (value ? formatDay(`${value}T12:00:00Z`) : '—') },
    { key: 'status', title: 'Status', nowrap: true, render: (value) => <StatusText tone={FOLLOW_UP_TONES[value]}>{value}</StatusText> },
    {
      key: 'actions',
      title: 'Actions',
      nowrap: true,
      render: (_, item) => followUpButtons(item, {
        canSubmit: canSubmitFollowUps,
        canReview: canRecord || canReviewFollowUps,
        onAct: act,
        extra: canRecord && item.status === 'Open' ? OWN_ICONS : [],
      }) || '—',
    },
  ];

  return (
    <div className="meetings__followup-table meetings__followup-table--meeting">
      {canRecord && (
        <div className="meetings__panel-actions">
          <button type="button" className="icon-btn" title="Add follow-up" aria-label="Add follow-up" onClick={() => setEditing('new')}>
            <PlusIcon size={20} />
          </button>
        </div>
      )}
      <Table columns={columns} data={meeting.followUps} emptyMessage="No follow-up actions." />
      {editing && <ActionDialog item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSave={saveItem} />}
      {removing && (
        <ConfirmDialog
          idPrefix="follow-up-remove"
          title="Remove this follow-up action?"
          description={removing.text}
          tone="danger"
          confirmLabel="Remove"
          busy={busy}
          error={removeError}
          onCancel={() => setRemoving(null)}
          onConfirm={remove}
        />
      )}
      {target && <FollowUpDialog target={target} onClose={() => setTarget(null)} onDone={(updated) => { setTarget(null); onSaved(updated); }} />}
    </div>
  );
}
