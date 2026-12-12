// Requirements: 149 — an advisor's or coordinator's published office hour times

import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import Table from '../common/Table/Table';
import ConfirmDialog from '../common/ConfirmDialog/ConfirmDialog';
import DatePicker from '../common/DatePicker/DatePicker';
import TimePicker from '../common/TimePicker/TimePicker';
import StatusText from '../common/StatusText/StatusText';
import { PenIcon, PlusIcon, TrashIcon } from '../common/Icons/Icons';
import { useToast } from '../../context/ToastContext';
import { meetingService } from '../../services/meetingService';
import { errorMessage } from '../../services/summerService';
import { formParts, formatDay, formatRange, formatWhen, modesText } from '../../utils/meetingFormat';
import { LoadState, useLoad } from './LoadState';
import UpcomingMeetings, { useUpcomingMeetings } from './UpcomingMeetings';

const EMPTY = { date: '', startTime: '', endTime: '', modes: ['in_person'], location: '', repeatUntil: '' };
const MODE_CHOICES = [['in_person', 'In person'], ['online', 'Online']];

const formOf = (slot) => {
  const start = formParts(slot.startsAt);
  return {
    ...EMPTY,
    date: start.date,
    startTime: start.time,
    endTime: formParts(slot.endsAt).time,
    modes: [...slot.modes],
    location: slot.location,
  };
};

function slotStatus(slot) {
  if (slot.status === 'Booked') return ['active', `Booked by ${slot.bookedBy || 'someone'}`];
  return ['muted', 'Open'];
}

function SlotDialog({ slot, connected, onClose, onSaved }) {
  const { showSuccess } = useToast();
  const [form, setForm] = useState(() => (slot ? formOf(slot) : EMPTY));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const needsLocation = form.modes.includes('in_person');
  const complete = form.date && form.startTime && form.endTime && form.modes.length > 0 && (!needsLocation || form.location.trim());
  const toggleMode = (value) => set('modes', form.modes.includes(value) ? form.modes.filter((m) => m !== value) : [...form.modes, value]);

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      const { modes, ...rest } = form;
      const payload = { ...rest, mode: modes.length > 1 ? 'both' : modes[0] };
      if (slot) {
        await meetingService.updateSlot(slot.id, payload);
        showSuccess('The office hour time was updated.', 'Saved');
      } else {
        const created = await meetingService.publish(payload);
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
            <label htmlFor="office-slot-end">End time (max 1 hour)</label>
            <TimePicker id="office-slot-end" value={form.endTime} onChange={(value) => set('endTime', value)} />
          </div>
        </div>
        <div className="confirm-dialog__group" role="group" aria-label="Mode">
          <span className="confirm-dialog__label">Mode</span>
          <div className="meetings-form__inline">
            {MODE_CHOICES.map(([value, label]) => (
              <label key={value} className="confirm-dialog__option">
                <input
                  type="checkbox"
                  checked={form.modes.includes(value)}
                  disabled={value === 'online' && !connected && !form.modes.includes(value)}
                  onChange={() => toggleMode(value)}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
          {!connected && <p className="meetings__note">Online needs a connected Google Calendar.</p>}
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

export default function AvailabilityTab({ role, basePath, actionsSlot }) {
  // An advisor books the coordinator, so their coming meetings are on that tab instead.
  const upcoming = useUpcomingMeetings();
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
      {actionsSlot && createPortal(
        <>
          {!data.calendarConnected && (
            <button type="button" className="btn btn--sm meetings__outline" onClick={() => navigate(`${basePath}/calendar`)}>Connect Google Calendar</button>
          )}
          <button type="button" className="icon-btn" title="Publish office hours" aria-label="Publish office hours" onClick={() => setEditing('new')}>
            <PlusIcon size={20} />
          </button>
        </>,
        actionsSlot
      )}
      {role === 'coordinator' && <UpcomingMeetings upcoming={upcoming} basePath={basePath} onChanged={reload} />}
      <section className="meetings__section" aria-label="My times">
        {role === 'coordinator' && upcoming.meetings.length > 0 && <h3 className="meetings__heading">My times</h3>}
        <Table
          columns={columns}
          data={data.slots}
          emptyMessage="You have no upcoming office hours. Publish a time so it can be booked."
          // A booked time opens its meeting; an open one opens its edit dialog.
          onRowClick={(slot) => (slot.meetingId ? navigate(`${basePath}/office-hours/${slot.meetingId}`) : setEditing(slot))}
          rowTitle={(slot) => (slot.meetingId ? `Open the meeting of ${formatWhen(slot.startsAt, slot.endsAt)}` : `Edit the time on ${formatDay(slot.startsAt)}`)}
        />
      </section>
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
