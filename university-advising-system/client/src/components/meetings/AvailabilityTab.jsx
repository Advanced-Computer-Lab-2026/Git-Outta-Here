// Requirements: 149 — an advisor's or coordinator's published office hour times

import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Table from '../common/Table/Table';
import ConfirmDialog from '../common/ConfirmDialog/ConfirmDialog';
import DatePicker from '../common/DatePicker/DatePicker';
import TimePicker from '../common/TimePicker/TimePicker';
import StatusText from '../common/StatusText/StatusText';
import { PenIcon, TrashIcon } from '../common/Icons/Icons';
import { useToast } from '../../context/ToastContext';
import { meetingService } from '../../services/meetingService';
import { errorMessage } from '../../services/summerService';
import { formParts, formatDay, formatRange, formatWhen, modesText } from '../../utils/meetingFormat';
import { LoadState, useLoad } from './LoadState';

const EMPTY = { date: '', startTime: '', endTime: '', mode: 'in_person', location: '', repeatUntil: '' };
const MODE_CHOICES = [['in_person', 'In person'], ['online', 'Online'], ['both', 'Online or in person']];

const formOf = (slot) => {
  const start = formParts(slot.startsAt);
  return {
    ...EMPTY,
    date: start.date,
    startTime: start.time,
    endTime: formParts(slot.endsAt).time,
    mode: slot.modes.length > 1 ? 'both' : slot.modes[0],
    location: slot.location,
  };
};

function slotStatus(slot) {
  if (slot.status === 'Booked') return ['active', `Booked by ${slot.bookedBy || 'someone'}`];
  if (slot.status === 'Held') return ['pending', 'Held for a reschedule'];
  return ['muted', 'Open'];
}

function SlotDialog({ slot, connected, onClose, onSaved }) {
  const { showSuccess } = useToast();
  const [form, setForm] = useState(() => (slot ? formOf(slot) : EMPTY));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const needsLocation = form.mode !== 'online';
  const complete = form.date && form.startTime && form.endTime && (!needsLocation || form.location.trim());

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      if (slot) {
        await meetingService.updateSlot(slot.id, form);
        showSuccess('The office hour time was updated.', 'Saved');
      } else {
        const created = await meetingService.publish(form);
        showSuccess(created.length === 1 ? 'The time can now be booked.' : `${created.length} weekly times can now be booked.`, 'Published');
      }
      onSaved();
    } catch (err) {
      setError(errorMessage(err, 'The time could not be saved.'));
      setBusy(false);
    }
  };

  return (
    <ConfirmDialog
      idPrefix="office-slot"
      title={slot ? 'Edit this time' : 'Publish office hours'}
      confirmLabel={slot ? 'Save' : 'Publish'}
      busy={busy}
      confirmDisabled={!complete}
      error={error}
      onCancel={onClose}
      onConfirm={save}
    >
      <div className="meetings-form meetings-form--dates">
        <div className="meetings-field">
          <label htmlFor="office-slot-date">Date</label>
          <DatePicker id="office-slot-date" value={form.date} onChange={(value) => set('date', value)} min={formParts(Date.now()).date} />
        </div>
        <div className="meetings-form__row">
          <div className="meetings-field">
            <label htmlFor="office-slot-start">Start time</label>
            <TimePicker id="office-slot-start" value={form.startTime} onChange={(value) => set('startTime', value)} />
          </div>
          <div className="meetings-field">
            <label htmlFor="office-slot-end">End time (1 hour at most)</label>
            <TimePicker id="office-slot-end" value={form.endTime} onChange={(value) => set('endTime', value)} />
          </div>
        </div>
        <div className="confirm-dialog__group" role="radiogroup" aria-label="Mode">
          <span className="confirm-dialog__label">Mode</span>
          {MODE_CHOICES.map(([value, label]) => (
            <label key={value} className="confirm-dialog__option">
              <input
                type="radio"
                name="office-slot-mode"
                checked={form.mode === value}
                disabled={value !== 'in_person' && !connected}
                onChange={() => set('mode', value)}
              />
              <span>{label}</span>
            </label>
          ))}
          {!connected && <p className="meetings__note">Online times need your Google Calendar to be connected.</p>}
        </div>
        {needsLocation && (
          <label className="meetings-field">
            Office location
            <input type="text" value={form.location} maxLength={120} placeholder="e.g. C7.201" onChange={(event) => set('location', event.target.value)} />
          </label>
        )}
        {!slot && (
          <div className="meetings-field">
            <label htmlFor="office-slot-repeat">Repeat weekly until (optional)</label>
            <DatePicker id="office-slot-repeat" value={form.repeatUntil} onChange={(value) => set('repeatUntil', value)} min={form.date || undefined} placeholder="Does not repeat" />
          </div>
        )}
      </div>
    </ConfirmDialog>
  );
}

export default function AvailabilityTab({ basePath }) {
  const navigate = useNavigate();
  const { showSuccess } = useToast();
  const { data, error, reload } = useLoad(meetingService.getMySlots, 'Your office hours could not be loaded.');
  const [editing, setEditing] = useState(null); // null | 'new' | slot
  const [removing, setRemoving] = useState(null);
  const [removeError, setRemoveError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!data) return <LoadState error={error} reload={reload} label="your office hours" />;

  const saved = () => {
    setEditing(null);
    reload();
  };

  const withdraw = async () => {
    setBusy(true);
    setRemoveError('');
    try {
      await meetingService.withdrawSlot(removing.id);
      setRemoving(null);
      showSuccess('The time can no longer be booked.', 'Withdrawn');
      reload();
    } catch (err) {
      setRemoveError(errorMessage(err, 'The time could not be withdrawn.'));
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    { key: 'startsAt', title: 'Date', nowrap: true, render: (value) => formatDay(value) },
    { key: 'time', title: 'Time', nowrap: true, render: (_, slot) => formatRange(slot.startsAt, slot.endsAt) },
    { key: 'modes', title: 'Mode', nowrap: true, render: (value) => modesText(value) },
    { key: 'location', title: 'Location', render: (value) => value || '—' },
    {
      key: 'status',
      title: 'Status',
      render: (_, slot) => {
        const [tone, label] = slotStatus(slot);
        return <StatusText tone={tone}>{label}</StatusText>;
      },
    },
    {
      key: 'actions',
      title: 'Actions',
      nowrap: true,
      render: (_, slot) => (slot.status !== 'Open' ? '—' : (
        <div className="meetings__actions-cell">
          <button type="button" className="icon-btn" title="Edit" aria-label={`Edit the time on ${formatDay(slot.startsAt)}`} onClick={() => setEditing(slot)}>
            <PenIcon />
          </button>
          <button type="button" className="icon-btn" title="Withdraw" aria-label={`Withdraw the time on ${formatDay(slot.startsAt)}`} onClick={() => { setRemoveError(''); setRemoving(slot); }}>
            <TrashIcon />
          </button>
        </div>
      )),
    },
  ];

  return (
    <>
      <div className="meetings__toolbar">
        <p className="meetings__note">
          {data.calendarConnected ? 'Your Google Calendar is connected, so you can offer online meetings.' : (
            <>
              To offer online meetings, <button type="button" className="meetings__link" onClick={() => navigate(`${basePath}/calendar`)}>connect your Google Calendar</button>.
            </>
          )}
        </p>
        <button type="button" className="btn btn--primary" onClick={() => setEditing('new')}>Publish Time</button>
      </div>
      <Table
        columns={columns}
        data={data.slots}
        emptyMessage="You have no upcoming office hours. Publish a time so it can be booked."
        isRowClickable={(slot) => Boolean(slot.meetingId)}
        onRowClick={(slot) => navigate(`${basePath}/office-hours/${slot.meetingId}`)}
        rowTitle={(slot) => (slot.meetingId ? `Open the meeting of ${formatWhen(slot.startsAt, slot.endsAt)}` : undefined)}
      />
      {editing && (
        <SlotDialog slot={editing === 'new' ? null : editing} connected={data.calendarConnected} onClose={() => setEditing(null)} onSaved={saved} />
      )}
      {removing && (
        <ConfirmDialog
          idPrefix="office-slot-withdraw"
          title="Withdraw this time?"
          description={`${formatWhen(removing.startsAt, removing.endsAt)} can no longer be booked.`}
          tone="danger"
          confirmLabel="Withdraw"
          busy={busy}
          error={removeError}
          onCancel={() => setRemoving(null)}
          onConfirm={withdraw}
        />
      )}
    </>
  );
}
