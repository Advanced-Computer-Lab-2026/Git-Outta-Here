// Requirements: 150 — booking an open office hour time

import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Table from '../common/Table/Table';
import ConfirmDialog from '../common/ConfirmDialog/ConfirmDialog';
import { useToast } from '../../context/ToastContext';
import { meetingService } from '../../services/meetingService';
import { errorMessage } from '../../services/summerService';
import { MODE_LABELS, formatDay, formatRange, formatWhen, modesText } from '../../utils/meetingFormat';
import { LoadState, useLoad } from './LoadState';

function BookDialog({ slot, onClose, onBooked, onStale }) {
  const [mode, setMode] = useState(slot.modes.length === 1 ? slot.modes[0] : '');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const book = async () => {
    setBusy(true);
    setError('');
    try {
      onBooked(await meetingService.book(slot.id, mode, reason.trim()));
    } catch (err) {
      setError(errorMessage(err, 'The meeting could not be booked.'));
      setBusy(false);
      onStale();
    }
  };

  return (
    <ConfirmDialog
      idPrefix="book-meeting"
      title={`Book a meeting with ${slot.host.name}?`}
      description={formatWhen(slot.startsAt, slot.endsAt)}
      confirmLabel="Book Meeting"
      busy={busy}
      confirmDisabled={!mode || !reason.trim()}
      error={error}
      onCancel={onClose}
      onConfirm={book}
    >
      <div className="meetings-form">
        <div className="confirm-dialog__group" role="radiogroup" aria-label="Mode">
          <span className="confirm-dialog__label">Mode</span>
          {slot.modes.map((value) => (
            <label key={value} className="confirm-dialog__option">
              <input type="radio" name="book-mode" checked={mode === value} onChange={() => setMode(value)} />
              <span>{value === 'in_person' ? `${MODE_LABELS[value]} (${slot.location})` : `${MODE_LABELS[value]} (Google Meet)`}</span>
            </label>
          ))}
        </div>
        <label className="meetings-field">
          Reason for the meeting
          <textarea value={reason} maxLength={500} placeholder="e.g. Choosing electives for next term" onChange={(event) => setReason(event.target.value)} />
        </label>
      </div>
    </ConfirmDialog>
  );
}

export default function BookingTab({ basePath, role }) {
  const navigate = useNavigate();
  const { showSuccess } = useToast();
  const { data, setData, error, reload } = useLoad(meetingService.getAvailableSlots, 'The open times could not be loaded.');
  const [booking, setBooking] = useState(null);

  if (!data) return <LoadState error={error} reload={reload} label="open times" />;

  if (!data.hasHost) {
    return (
      <div className="meetings__empty">
        <p>{role === 'student' ? 'You have no assigned advisor yet, so there is nobody to book.' : 'There is no active coordinator to book.'}</p>
        <button type="button" className="btn btn--outline" onClick={() => navigate(`${basePath}/notifications`)}>View Notifications</button>
      </div>
    );
  }

  const booked = (meeting) => {
    setBooking(null);
    showSuccess(`Your meeting with ${meeting.host.name} on ${formatWhen(meeting.startsAt, meeting.endsAt)} is booked.`, 'Meeting booked');
    navigate(`${basePath}/office-hours/${meeting.id}`);
  };

  const columns = [
    { key: 'startsAt', title: 'Date', nowrap: true, render: (value) => formatDay(value) },
    { key: 'time', title: 'Time', nowrap: true, render: (_, slot) => formatRange(slot.startsAt, slot.endsAt) },
    { key: 'host', title: role === 'student' ? 'Advisor' : 'Coordinator', render: (host) => host.name },
    { key: 'modes', title: 'Mode', nowrap: true, render: (value) => modesText(value) },
    { key: 'location', title: 'Location', render: (value, slot) => (slot.modes.includes('in_person') ? value : '—') },
    {
      key: 'actions',
      title: 'Actions',
      nowrap: true,
      render: (_, slot) => <button type="button" className="btn btn--outline btn--sm" onClick={() => setBooking(slot)}>Book</button>,
    },
  ];

  const refreshQuietly = () => meetingService.getAvailableSlots().then(setData).catch(() => {});

  return (
    <>
      <Table
        columns={columns}
        data={data.slots}
        emptyMessage={role === 'student'
          ? 'Your advisor has no open times right now. You will find new times here once they are published.'
          : 'No coordinator has open times right now.'}
        onRowClick={setBooking}
        rowTitle="Book this time"
      />
      {booking && <BookDialog slot={booking} onClose={() => setBooking(null)} onBooked={booked} onStale={refreshQuietly} />}
    </>
  );
}
