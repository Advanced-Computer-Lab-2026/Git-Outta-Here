// Requirements: 150, 151, 153–155 — one meeting: how to attend, changes, calendar file, record and history

import React, { useCallback, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Message from '../common/Message/Message';
import MessageSlot from '../common/Toast/MessageSlot';
import StatusText from '../common/StatusText/StatusText';
import DownloadIconButton from '../common/DownloadIconButton/DownloadIconButton';
import { useToast } from '../../context/ToastContext';
import { meetingService } from '../../services/meetingService';
import { errorMessage } from '../../services/summerService';
import { MODE_LABELS, ROLE_LABELS, STATUS_TONES, formatWhen, saveBlob } from '../../utils/meetingFormat';
import { LoadState, useLoad } from './LoadState';
import MeetingRecordCard from './MeetingRecordCard';
import { AcceptLocationDialog, CancelDialog, RescheduleDialog, SwitchDialog } from './MeetingDialogs';
import '../common/ProfileView/AccountProfileView.css';
import './meetings.css';

const Field = ({ label, children }) => (
  <div className="acct-field">
    <dt className="acct-label">{label}</dt>
    <dd className="acct-value">{children}</dd>
  </div>
);

function howToAttend(meeting) {
  if (meeting.mode === 'in_person') return <Field label="Office location">{meeting.location}</Field>;
  return (
    <Field label="Google Meet">
      {meeting.meetLink
        ? <a href={meeting.meetLink} target="_blank" rel="noreferrer">{meeting.meetLink}</a>
        : meeting.status === 'Cancelled' ? '—' : 'Link pending'}
    </Field>
  );
}

function requestText(request) {
  const who = request.requestedByMe ? 'You asked' : `${request.requestedByName} asks`;
  if (request.type === 'SWITCH') return `${who} to switch this meeting to ${MODE_LABELS[request.mode].toLowerCase()}.`;
  return `${who} to move this meeting to ${formatWhen(request.startsAt, request.endsAt)} (${MODE_LABELS[request.mode].toLowerCase()}).`;
}

export default function MeetingDetails({ role }) {
  const { meetingId } = useParams();
  const navigate = useNavigate();
  const { showSuccess, showError } = useToast();
  const load = useCallback(() => meetingService.getOne(meetingId), [meetingId]);
  const { data: meeting, setData, error, reload } = useLoad(load, 'The meeting could not be loaded.');
  const [dialog, setDialog] = useState('');
  const [busy, setBusy] = useState(false);

  if (!meeting) {
    return error ? (
      <div className="acct-page meetings">
        <Message variant="error">{error}</Message>
        <div><button type="button" className="btn btn--outline" onClick={() => navigate(`/${role}/office-hours`)}>Back to Office Hours</button></div>
      </div>
    ) : <LoadState error="" reload={reload} label="the meeting" />;
  }

  const { permissions, changeRequest } = meeting;
  const done = (title, message) => (updated) => {
    setDialog('');
    setData(updated);
    showSuccess(message, title);
  };

  const answer = async (run, title, message) => {
    setBusy(true);
    try {
      done(title, message)(await run());
    } catch (err) {
      showError(errorMessage(err, 'This could not be completed.'));
      await reload();
    } finally {
      setBusy(false);
    }
  };

  const download = async () => {
    try {
      saveBlob(await meetingService.downloadCalendarFile(meeting.id), 'meeting.ics');
      showSuccess('Open the file in any calendar app to add or update the meeting.', 'Calendar file downloaded');
    } catch {
      showError('The calendar file could not be created. Try again in a moment.');
    }
  };

  const people = permissions.isParticipant ? meeting.withName : `${meeting.guest.name} with ${meeting.host.name}`;

  return (
    <div className="acct-page meetings">
      <MessageSlot inline />
      <section className="acct-card meetings__card" aria-label="Meeting">
        <div className="meetings__head">
          <h3 className="meetings__title">{people}</h3>
          <StatusText tone={STATUS_TONES[meeting.displayStatus]}>{meeting.displayStatus}</StatusText>
        </div>
        <dl className="acct-grid">
          <Field label="Date and time">{formatWhen(meeting.startsAt, meeting.endsAt)}</Field>
          <Field label="Mode">{MODE_LABELS[meeting.mode]}</Field>
          {howToAttend(meeting)}
          <Field label={ROLE_LABELS[meeting.host.role]}>{meeting.host.name}</Field>
          <Field label={ROLE_LABELS[meeting.guest.role]}>
            {meeting.guest.name}{meeting.guest.studentId ? ` (${meeting.guest.studentId})` : ''}
          </Field>
          <Field label="Reason">{meeting.reason}</Field>
          {meeting.status === 'Cancelled' && (
            <Field label="Cancelled by">{meeting.cancelledByName}{meeting.cancelReason ? `: ${meeting.cancelReason}` : ''}</Field>
          )}
        </dl>

        {changeRequest && (
          <Message variant="warning">
            {requestText(changeRequest)}{changeRequest.requestedByMe ? ' Waiting for an answer.' : ''}
          </Message>
        )}

        {permissions.isParticipant && (
          <div className="meetings__buttons">
            <DownloadIconButton onClick={download} title="Download calendar file (.ics)" label="Download this meeting as a calendar file" className="icon-btn--outlined" />
            {permissions.canChange && (
              <button type="button" className="btn meetings__danger" disabled={busy} onClick={() => setDialog('cancel')}>Cancel Meeting</button>
            )}
            {permissions.canRequestChange && (
              <>
                <button
                  type="button"
                  className="btn btn--outline"
                  disabled={!meeting.switchOption.available}
                  title={meeting.switchOption.available ? undefined : 'Online needs the host to connect Google Calendar.'}
                  onClick={() => setDialog('switch')}
                >
                  Switch to {MODE_LABELS[meeting.switchOption.mode]}
                </button>
                <button type="button" className="btn btn--primary" onClick={() => setDialog('reschedule')}>Reschedule</button>
              </>
            )}
            {permissions.canWithdrawRequest && (
              <button type="button" className="btn btn--outline" disabled={busy} onClick={() => answer(() => meetingService.withdrawChange(meeting.id), 'Request withdrawn', 'The meeting stays as it was.')}>
                Withdraw Request
              </button>
            )}
            {permissions.canDecide && (
              <>
                <button type="button" className="btn btn--outline" disabled={busy} onClick={() => answer(() => meetingService.decideChange(meeting.id, 'decline'), 'Change declined', 'The meeting stays as it was and the other person was told.')}>
                  Decline
                </button>
                <button
                  type="button"
                  className="btn btn--primary"
                  disabled={busy}
                  onClick={() => (changeRequest.needsLocation
                    ? setDialog('accept')
                    : answer(() => meetingService.decideChange(meeting.id, 'accept'), 'Change accepted', 'The meeting was updated and the other person was told.'))}
                >
                  Accept Change
                </button>
              </>
            )}
          </div>
        )}
      </section>

      <MeetingRecordCard key={meeting.history.length} meeting={meeting} onSaved={setData} />

      <section className="acct-card meetings__card" aria-label="History">
        <h3 className="meetings__title">History</h3>
        <ul className="meetings__list">
          {meeting.history.map((entry, index) => (
            <li key={`${entry.at}-${index}`}>
              <span>{entry.action} by {entry.by}{entry.detail ? `: ${entry.detail}` : ''}</span>
              <span className="meetings__sub">{formatWhen(entry.at, entry.at).split(' – ')[0]}</span>
            </li>
          ))}
        </ul>
      </section>

      {dialog === 'cancel' && <CancelDialog meeting={meeting} onClose={() => setDialog('')} onDone={done('Meeting cancelled', 'The other person was told.')} />}
      {dialog === 'reschedule' && <RescheduleDialog meeting={meeting} onClose={() => setDialog('')} onDone={done('Request sent', 'The new time is held until it is answered.')} />}
      {dialog === 'switch' && <SwitchDialog meeting={meeting} onClose={() => setDialog('')} onDone={done('Request sent', 'The meeting changes once it is accepted.')} />}
      {dialog === 'accept' && <AcceptLocationDialog meeting={meeting} onClose={() => setDialog('')} onDone={done('Change accepted', 'The meeting was updated and the other person was told.')} />}
    </div>
  );
}
