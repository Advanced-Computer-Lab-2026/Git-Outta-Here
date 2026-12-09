// Requirements: 150, 151, 153–155 — one meeting: how to attend, changes, calendar file, record and history

import React, { useCallback, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Message from '../common/Message/Message';
import MessageSlot from '../common/Toast/MessageSlot';
import StatusText from '../common/StatusText/StatusText';
import DownloadIconButton from '../common/DownloadIconButton/DownloadIconButton';
import { CalendarXIcon, MapPinIcon, RescheduleIcon, VideoIcon } from '../common/Icons/Icons';
import { useToast } from '../../context/ToastContext';
import { meetingService } from '../../services/meetingService';
import { MODE_LABELS, ROLE_LABELS, STATUS_TONES, formatWhen, saveBlob } from '../../utils/meetingFormat';
import { LoadState, useLoad } from './LoadState';
import MeetingRecordCard from './MeetingRecordCard';
import { CancelDialog, SwitchDialog } from './MeetingDialogs';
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

export default function MeetingDetails({ role }) {
  const { meetingId } = useParams();
  const navigate = useNavigate();
  const { showSuccess, showError } = useToast();
  const load = useCallback(() => meetingService.getOne(meetingId), [meetingId]);
  const { data: meeting, setData, error, reload } = useLoad(load, 'The meeting could not be loaded.');
  const [dialog, setDialog] = useState('');

  if (!meeting) {
    return error ? (
      <div className="acct-page meetings">
        <Message variant="error">{error}</Message>
        <div><button type="button" className="btn meetings__primary" onClick={() => navigate(`/${role}/office-hours`)}>Back to Office Hours</button></div>
      </div>
    ) : <LoadState error="" reload={reload} label="the meeting" />;
  }

  const { permissions } = meeting;
  const done = (title, message) => (updated) => {
    setDialog('');
    setData(updated);
    showSuccess(message, title);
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
  const other = permissions.isHost ? meeting.guest : meeting.host;
  const about = permissions.isParticipant ? other.studentId || ROLE_LABELS[other.role] : meeting.guest.studentId;
  const switchTo = meeting.switchOption && MODE_LABELS[meeting.switchOption.mode].toLowerCase();

  return (
    <div className="acct-page meetings">
      <MessageSlot inline />
      <section className="acct-card meetings__card" aria-label="Meeting">
        <div className="meetings__head">
          <div className="meetings__who">
            <h3 className="meetings__title">{people}</h3>
            <span className="meetings__sub">{about}</span>
            <StatusText tone={STATUS_TONES[meeting.displayStatus]}>{meeting.displayStatus}</StatusText>
          </div>
          {permissions.isParticipant && (
            <div className="meetings__icons">
              {permissions.canChange && (
                <>
                  <button type="button" className="icon-btn" title="Reschedule" aria-label="Reschedule" onClick={() => navigate(`/${role}/office-hours/${meeting.id}/reschedule`)}>
                    <RescheduleIcon />
                  </button>
                  {meeting.switchOption && (
                    <button
                      type="button"
                      className="icon-btn"
                      title={meeting.switchOption.available ? `Switch to ${switchTo}` : meeting.switchOption.reason}
                      aria-label={`Switch to ${switchTo}`}
                      disabled={!meeting.switchOption.available}
                      onClick={() => setDialog('switch')}
                    >
                      {meeting.switchOption.mode === 'online' ? <VideoIcon /> : <MapPinIcon />}
                    </button>
                  )}
                </>
              )}
              <DownloadIconButton onClick={download} title="Download calendar file (.ics)" label="Download this meeting as a calendar file" />
              {permissions.canChange && (
                <button type="button" className="icon-btn is-danger" title="Cancel meeting" aria-label="Cancel meeting" onClick={() => setDialog('cancel')}>
                  <CalendarXIcon />
                </button>
              )}
            </div>
          )}
        </div>
        <dl className="acct-grid meetings__facts">
          <Field label="Date and time">{formatWhen(meeting.startsAt, meeting.endsAt)}</Field>
          <Field label="Mode">{MODE_LABELS[meeting.mode]}</Field>
          {howToAttend(meeting)}
          <Field label="Reason">{meeting.reason}</Field>
          {meeting.status === 'Cancelled' && (
            <Field label="Cancelled by">{meeting.cancelledByName}{meeting.cancelReason ? `: ${meeting.cancelReason}` : ''}</Field>
          )}
        </dl>
      </section>

      <MeetingRecordCard key={meeting.history.length} meeting={meeting} onSaved={setData} />

      <section className="acct-card meetings__card" aria-label="History">
        <h3 className="meetings__title">History</h3>
        <ol className="meetings__timeline">
          {meeting.history.map((entry, index) => (
            <li key={`${entry.at}-${index}`}>
              <span className="meetings__step" aria-hidden="true"><span className="meetings__bubble">{index + 1}</span></span>
              <strong>{entry.action}</strong>
              <span className="meetings__stepdetail">{entry.detail}</span>
              <span>{entry.by}</span>
              <span className="meetings__sub">{formatWhen(entry.at, entry.at).split(' – ')[0]}</span>
            </li>
          ))}
        </ol>
      </section>

      {dialog === 'cancel' && <CancelDialog meeting={meeting} onClose={() => setDialog('')} onDone={done('Meeting cancelled', 'The other person was told.')} />}
      {dialog === 'switch' && <SwitchDialog meeting={meeting} onClose={() => setDialog('')} onDone={done('Meeting switched', 'The other person was told.')} />}
    </div>
  );
}
