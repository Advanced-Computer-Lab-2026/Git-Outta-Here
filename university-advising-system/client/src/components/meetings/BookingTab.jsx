// Requirements: 150 — booking an open office hour time

import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Table from '../common/Table/Table';
import ConfirmDialog from '../common/ConfirmDialog/ConfirmDialog';
import { CalendarPlusIcon } from '../common/Icons/Icons';
import { useToast } from '../../context/ToastContext';
import { meetingService } from '../../services/meetingService';
import { errorMessage } from '../../services/summerService';
import { MODE_LABELS, STACKED_WIDTHS, formatDay, formatRange, formatWhen, modesText, withWidths } from '../../utils/meetingFormat';
import { LoadState, useLoad } from './LoadState';
import UpcomingMeetings, { useUpcomingMeetings } from './UpcomingMeetings';
import CoordinatorRequests, { useCoordinatorRequests } from './CoordinatorRequests';
import advisorFeedbackService from '../../services/advisorFeedbackService';

const modeText = (slot, value) => `${MODE_LABELS[value]} (${value === 'in_person' ? slot.location : 'Google Meet'})`;

/**
 * The waiting request this time can answer: the oldest one whose Coordinator published it. undefined while it is being
 * looked up, null when there is none.
 */
function useRequestFor(slot, waiting) {
  const [request, setRequest] = useState(waiting.length ? undefined : null);
  const [error, setError] = useState('');
  const ids = waiting.map((m) => m.id).join();

  useEffect(() => {
    let current = true;
    const find = async () => {
      for (const id of ids ? ids.split(',') : []) {
        const { slots } = await advisorFeedbackService.getMeetingTimes(id);
        if (slots.some((s) => s.id === slot.id)) return waiting.find((m) => m.id === id);
      }
      return null;
    };
    find()
      .then((found) => current && setRequest(found))
      .catch((err) => current && setError(errorMessage(err, 'Could not check the Coordinator\'s request. Close this and try again.')));
    return () => { current = false; };
  }, [slot.id, ids]); // eslint-disable-line react-hooks/exhaustive-deps

  return { request, error };
}

function BookDialog({ slot, waiting, onClose, onBooked, onStale }) {
  // While a request waits, booking answers it unless the person says the meeting is about something else.
  const { request, error: requestError } = useRequestFor(slot, waiting);
  const [forRequest, setForRequest] = useState(true);
  const [mode, setMode] = useState(slot.modes.length === 1 ? slot.modes[0] : '');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const needsReason = request === null || !forRequest;

  const book = async () => {
    setBusy(true);
    setError('');
    try {
      if (request && forRequest) {
        const { officeMeetingId } = await advisorFeedbackService.chooseMeetingTime(request.id, slot.id, mode);
        onBooked({ id: officeMeetingId, host: slot.host, startsAt: slot.startsAt, endsAt: slot.endsAt });
      } else {
        onBooked(await meetingService.book(slot.id, mode, reason.trim()));
      }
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
      confirmDisabled={!mode || request === undefined || (needsReason && !reason.trim())}
      error={error || requestError}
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
        {request && (
          <div className="confirm-dialog__group" role="radiogroup" aria-label="Is this for the Coordinator's request?">
            <span className="confirm-dialog__label">Is this for the Coordinator&apos;s request?</span>
            {request.notes && <p className="meetings__note">{request.notes}</p>}
            {[[true, 'Yes'], [false, 'No, something else']].map(([value, label]) => (
              <label key={label} className="confirm-dialog__option">
                <input type="radio" name="book-request" checked={forRequest === value} onChange={() => setForRequest(value)} />
                <span>{label}</span>
              </label>
            ))}
          </div>
        )}
        {needsReason && (
          <label className="meetings-field">
            Reason for the meeting
            <textarea value={reason} maxLength={500} placeholder="e.g. Choosing electives for next term" onChange={(event) => setReason(event.target.value)} />
          </label>
        )}
      </div>
    </ConfirmDialog>
  );
}

export default function BookingTab({ basePath, role }) {
  const navigate = useNavigate();
  const { showSuccess } = useToast();
  const { data, setData, error, reload } = useLoad(meetingService.getAvailableSlots, 'The open times could not be loaded.');
  const [booking, setBooking] = useState(null);
  const upcoming = useUpcomingMeetings();
  const coordinatorRequests = useCoordinatorRequests();

  if (!data) return <LoadState error={error} reload={reload} label="open times" />;

  // A request booked here also takes one of the open times and becomes an upcoming meeting.
  const requests = <CoordinatorRequests requests={coordinatorRequests} onBooked={() => { upcoming.reload(); reload(); }} />;

  if (!data.hasHost) {
    return (
      <>
        {requests}
        <UpcomingMeetings upcoming={upcoming} basePath={basePath} onChanged={reload} />
        <div className="meetings__empty">
          <p>{role === 'student' ? 'You have no assigned advisor yet, so there is nobody to book.' : 'There is no active coordinator to book.'}</p>
          <button type="button" className="btn meetings__primary" onClick={() => navigate(`${basePath}/notifications`)}>View Notifications</button>
        </div>
      </>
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

  const refreshQuietly = () => { coordinatorRequests.reload(); meetingService.getAvailableSlots().then(setData).catch(() => {}); };

  return (
    <>
      {requests}
      <UpcomingMeetings upcoming={upcoming} basePath={basePath} onChanged={reload} />
      <section className="meetings__section" aria-label="Open times">
        {upcoming.meetings.length > 0 && <h3 className="meetings__heading">Open times</h3>}
        <Table
          columns={withWidths(columns, STACKED_WIDTHS)}
          data={data.slots}
          emptyMessage={role === 'student'
            ? 'Your advisor has no open times right now. You will find new times here once they are published.'
            : 'No coordinator has open times right now.'}
          onRowClick={setBooking}
          rowTitle="Book this time"
        />
      </section>
      {booking && <BookDialog slot={booking} waiting={role === 'advisor' ? coordinatorRequests.waiting : []} onClose={() => setBooking(null)} onBooked={booked} onStale={refreshQuietly} />}
    </>
  );
}
