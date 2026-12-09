// Requirements: 150 — booking an open office hour time

import React, { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Table from '../common/Table/Table';
import ConfirmDialog from '../common/ConfirmDialog/ConfirmDialog';
import { CalendarPlusIcon } from '../common/Icons/Icons';
import { useToast } from '../../context/ToastContext';
import { meetingService } from '../../services/meetingService';
import { errorMessage } from '../../services/summerService';
import { MODE_LABELS, formatDay, formatRange, formatWhen, modesText } from '../../utils/meetingFormat';
import { LoadState, useLoad } from './LoadState';

const modeText = (slot, value) => `${MODE_LABELS[value]} (${value === 'in_person' ? slot.location : 'Google Meet'})`;
const noMeetings = () => Promise.resolve([]);

/** The student's coming meetings, the nearest first, above the times that can still be booked. */
function UpcomingMeetings({ meetings, basePath }) {
  const navigate = useNavigate();
  const columns = [
    { key: 'startsAt', title: 'Date', nowrap: true, render: (value) => formatDay(value) },
    { key: 'time', title: 'Time', nowrap: true, render: (_, m) => formatRange(m.startsAt, m.endsAt) },
    { key: 'withName', title: 'With' },
    { key: 'mode', title: 'Mode', nowrap: true, render: (value) => MODE_LABELS[value] },
    { key: 'reason', title: 'Reason', minWidth: 160 },
  ];
  return (
    <section className="meetings__section" aria-label="Upcoming meetings">
      <h3 className="meetings__heading">Upcoming meetings</h3>
      <Table
        columns={columns}
        data={meetings}
        onRowClick={(m) => navigate(`${basePath}/office-hours/${m.id}`)}
        rowTitle={(m) => `Open the meeting of ${formatWhen(m.startsAt, m.endsAt)}`}
      />
    </section>
  );
}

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
      description={slot.modes.length === 1
        ? `${formatWhen(slot.startsAt, slot.endsAt)} · ${modeText(slot, slot.modes[0])}`
        : formatWhen(slot.startsAt, slot.endsAt)}
      confirmLabel="Book Meeting"
      busy={busy}
      confirmDisabled={!mode || !reason.trim()}
      error={error}
      onCancel={onClose}
      onConfirm={book}
    >
      <div className="meetings-form">
        {slot.modes.length > 1 && (
          <div className="confirm-dialog__group" role="radiogroup" aria-label="Mode">
            <span className="confirm-dialog__label">Mode</span>
            {slot.modes.map((value) => (
              <label key={value} className="confirm-dialog__option">
                <input type="radio" name="book-mode" checked={mode === value} onChange={() => setMode(value)} />
                <span>{modeText(slot, value)}</span>
              </label>
            ))}
          </div>
        )}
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
  const loadMine = useCallback(() => (role === 'student' ? meetingService.list() : noMeetings()), [role]);
  const mine = useLoad(loadMine, 'Your meetings could not be loaded.');

  if (!data) return <LoadState error={error} reload={reload} label="open times" />;

  if (!data.hasHost) {
    return (
      <div className="meetings__empty">
        <p>{role === 'student' ? 'You have no assigned advisor yet, so there is nobody to book.' : 'There is no active coordinator to book.'}</p>
        <button type="button" className="btn meetings__primary" onClick={() => navigate(`${basePath}/notifications`)}>View Notifications</button>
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
      render: (_, slot) => (
        <button type="button" className="icon-btn" title="Book" aria-label={`Book the time on ${formatWhen(slot.startsAt, slot.endsAt)}`} onClick={() => setBooking(slot)}>
          <CalendarPlusIcon />
        </button>
      ),
    },
  ];

  const refreshQuietly = () => meetingService.getAvailableSlots().then(setData).catch(() => {});

  const upcoming = (mine.data || [])
    .filter((m) => m.status === 'Scheduled' && new Date(m.startsAt).getTime() > Date.now())
    .sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt));

  return (
    <>
      {mine.error && <LoadState error={mine.error} reload={mine.reload} label="your meetings" />}
      {upcoming.length > 0 && <UpcomingMeetings meetings={upcoming} basePath={basePath} />}
      <section className="meetings__section" aria-label="Open times">
        {upcoming.length > 0 && <h3 className="meetings__heading">Open times</h3>}
        <Table
          columns={columns}
          data={data.slots}
          emptyMessage={role === 'student'
            ? 'Your advisor has no open times right now. You will find new times here once they are published.'
            : 'No coordinator has open times right now.'}
          onRowClick={setBooking}
          rowTitle="Book this time"
        />
      </section>
      {booking && <BookDialog slot={booking} onClose={() => setBooking(null)} onBooked={booked} onStale={refreshQuietly} />}
    </>
  );
}
