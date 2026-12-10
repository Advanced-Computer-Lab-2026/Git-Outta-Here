// Requirements: 151 — moving a meeting to another of the host's open times

import React, { useCallback, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Table from '../common/Table/Table';
import ConfirmDialog from '../common/ConfirmDialog/ConfirmDialog';
import { CalendarCheckIcon } from '../common/Icons/Icons';
import { useToast } from '../../context/ToastContext';
import { meetingService } from '../../services/meetingService';
import { errorMessage } from '../../services/summerService';
import { MODE_LABELS, formatDay, formatRange, formatWhen, modesText } from '../../utils/meetingFormat';
import { LoadState, useLoad } from './LoadState';
import '../common/ProfileView/AccountProfileView.css';
import './meetings.css';

function MoveDialog({ meeting, slot, onClose, onMoved, onStale }) {
  // The meeting keeps its mode when the new time offers it; with one mode there is nothing to choose.
  const [mode, setMode] = useState(() => {
    if (slot.modes.length === 1) return slot.modes[0];
    return slot.modes.includes(meeting.mode) ? meeting.mode : '';
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const move = async () => {
    setBusy(true);
    setError('');
    try {
      await meetingService.changeMeeting(meeting.id, { type: 'RESCHEDULE', slotId: slot.id, mode });
      onMoved();
    } catch (err) {
      setError(errorMessage(err, 'The meeting could not be rescheduled.'));
      setBusy(false);
      onStale();
    }
  };

  const when = formatWhen(slot.startsAt, slot.endsAt);
  return (
    <ConfirmDialog
      idPrefix="reschedule-meeting"
      title="Move the meeting?"
      description={slot.modes.length === 1 ? `${when} · ${MODE_LABELS[mode]}` : when}
      confirmLabel="Reschedule"
      busy={busy}
      confirmDisabled={!mode}
      error={error}
      onCancel={onClose}
      onConfirm={move}
    >
      {slot.modes.length > 1 && (
        <div className="confirm-dialog__group" role="radiogroup" aria-label="Mode">
          <span className="confirm-dialog__label">Mode</span>
          {slot.modes.map((value) => (
            <label key={value} className="confirm-dialog__option">
              <input type="radio" name="new-mode" checked={mode === value} onChange={() => setMode(value)} />
              <span>{MODE_LABELS[value]}</span>
            </label>
          ))}
        </div>
      )}
    </ConfirmDialog>
  );
}

export default function RescheduleView({ role }) {
  const { meetingId } = useParams();
  const navigate = useNavigate();
  const { showSuccess } = useToast();
  const load = useCallback(async () => {
    const meeting = await meetingService.getOne(meetingId);
    const slots = meeting.permissions.canChange ? await meetingService.getRescheduleSlots(meetingId) : [];
    return { meeting, slots };
  }, [meetingId]);
  const { data, setData, error, reload } = useLoad(load, 'The open times could not be loaded.');
  const [chosen, setChosen] = useState(null);

  if (!data) return <LoadState error={error} reload={reload} label="open times" />;

  const { meeting, slots } = data;
  // Back to the meeting without leaving this page behind it in the history.
  const leave = () => {
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate(`/${role}/office-hours/${meeting.id}`, { replace: true });
  };

  if (!meeting.permissions.canChange) {
    return (
      <div className="acct-page meetings">
        <div className="meetings__empty">
          <p>Only an upcoming meeting can be rescheduled.</p>
          <button type="button" className="btn meetings__primary" onClick={leave}>Back to Meeting</button>
        </div>
      </div>
    );
  }

  const moved = () => {
    showSuccess('The other person was told.', 'Meeting rescheduled');
    leave();
  };
  const refreshQuietly = () => load().then(setData).catch(() => {});

  const columns = [
    { key: 'startsAt', title: 'Date', nowrap: true, render: (value) => formatDay(value) },
    { key: 'time', title: 'Time', nowrap: true, render: (_, slot) => formatRange(slot.startsAt, slot.endsAt) },
    { key: 'modes', title: 'Mode', nowrap: true, render: (value) => modesText(value) },
    { key: 'location', title: 'Location', render: (value, slot) => (slot.modes.includes('in_person') ? value : '—') },
    {
      key: 'actions',
      title: 'Actions',
      nowrap: true,
      render: (_, slot) => (
        <button type="button" className="icon-btn" title="Move here" aria-label={`Move the meeting to ${formatWhen(slot.startsAt, slot.endsAt)}`} onClick={() => setChosen(slot)}>
          <CalendarCheckIcon />
        </button>
      ),
    },
  ];

  return (
    <div className="acct-page meetings">
      <p className="meetings__note">{meeting.withName} · now {formatWhen(meeting.startsAt, meeting.endsAt)}</p>
      <Table
        columns={columns}
        data={slots}
        emptyMessage={meeting.permissions.isHost
          ? 'You have no other open times. Publish one in My Availability first.'
          : 'There are no other open times yet.'}
        onRowClick={setChosen}
        rowTitle="Move the meeting here"
      />
      {chosen && <MoveDialog meeting={meeting} slot={chosen} onClose={() => setChosen(null)} onMoved={moved} onStale={refreshQuietly} />}
    </div>
  );
}
