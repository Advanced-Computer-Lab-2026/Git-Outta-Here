// Requirements: 151, 153–155 — one meeting: how to attend, calendar file, record, follow-up actions and history

import React, { useCallback } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Message from '../common/Message/Message';
import MessageSlot from '../common/Toast/MessageSlot';
import StatusText from '../common/StatusText/StatusText';
import DownloadIconButton from '../common/DownloadIconButton/DownloadIconButton';
import { useToast } from '../../context/ToastContext';
import { meetingService } from '../../services/meetingService';
import { MODE_LABELS, ROLE_LABELS, STATUS_TONES, formatDay, formatRange, formatTime, saveBlob } from '../../utils/meetingFormat';
import { LoadState, useLoad } from './LoadState';
import { MeetingFollowUps, MeetingRecord } from './MeetingRecordCard';
import { useReportMeetings } from './reportMeetings';
import '../common/ProfileView/AccountProfileView.css';
import '../common/SlotChangeRequests/slotChangeRequestAccount.css';
import '../common/ExtraHours/extraHoursFinancials.css';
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
        ? <a className="meetings__meet-link" href={meeting.meetLink} target="_blank" rel="noreferrer">{meeting.meetLink}</a>
        : meeting.status === 'Cancelled' ? '—' : 'Link pending'}
    </Field>
  );
}

const initials = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return `${parts[0][0]}${parts.length > 1 ? parts[parts.length - 1][0] : ''}`.toUpperCase();
};

/** The same look as the history of an extra hours financial record, the latest step first. */
function History({ entries }) {
  return (
    <ul className="eh-financials__events meetings__history">
      {[...entries].reverse().map((entry, index) => (
        <li key={`${entry.at}-${index}`} className={`eh-financials__event${index === 0 ? ' is-latest' : ''}`}>
          <span className="eh-financials__event-dot" aria-hidden="true" />
          <div className="eh-financials__event-copy">
            <div className="eh-financials__event-head">
              <span className="eh-financials__event-title">{entry.action} · {entry.by}</span>
              <time className="eh-financials__event-time" dateTime={entry.at}>{formatDay(entry.at)}, {formatTime(entry.at)}</time>
            </div>
            <p className="eh-financials__event-note">{entry.detail || '—'}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function MeetingDetails({ role }) {
  const { meetingId } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { showSuccess, showError } = useToast();
  const load = useCallback(() => meetingService.getOne(meetingId), [meetingId]);
  const { data: meeting, setData, error, reload } = useLoad(load, 'The meeting could not be loaded.');
  // A Report meeting (asked for by the Coordinator about a problem report) also has an outcome
  const { byOfficeMeeting, reload: reloadReport } = useReportMeetings(role);
  const report = meeting ? byOfficeMeeting.get(String(meeting.id)) : null;

  if (!meeting) {
    return error ? (
      <div className="acct-page meetings">
        <Message variant="error">{error}</Message>
        <div><button type="button" className="btn meetings__primary" onClick={() => navigate(`/${role}/office-hours`)}>Back to Office Hours</button></div>
      </div>
    ) : <LoadState error="" reload={reload} label="the meeting" />;
  }

  const { permissions } = meeting;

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

  const tabs = [
    ['details', 'Meeting details'],
    (permissions.canRecord || (permissions.canSeeNotes && (meeting.notes || meeting.attendance))) && ['record', 'Meeting record'],
    (permissions.canRecord || meeting.followUps.length > 0) && ['follow-ups', 'Follow-up actions'],
    ['history', 'History'],
  ].filter(Boolean);
  const tab = tabs.some(([id]) => id === params.get('tab')) ? params.get('tab') : 'details';

  return (
    <div className="acct-page meetings">
      <MessageSlot inline />
      <article className="acct-card">
        <div className="acct-identity acct-identity--in-card">
          <div className="acct-identity__avatar" aria-hidden="true">{initials(permissions.isParticipant ? meeting.withName : meeting.guest.name)}</div>
          <div className="acct-identity__copy slot-request__identity-copy">
            <div className="slot-request__name-row">
              <h3 className="acct-identity__name">{people}</h3>
              <div className="meetings__icons">
                <StatusText tone={STATUS_TONES[meeting.displayStatus]}>{meeting.displayStatus}</StatusText>
                {/* A no-show has nothing left to put in a calendar. */}
                {permissions.isParticipant && meeting.displayStatus !== 'No-show' && (
                  <DownloadIconButton onClick={download} title="Download calendar file (.ics)" label="Download this meeting as a calendar file" />
                )}
              </div>
            </div>
            <p className="acct-identity__meta">{about}</p>
          </div>
        </div>

        <div className="acct-tabs" role="tablist" aria-label="Meeting sections">
          {tabs.map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={id === tab}
              className={`acct-tab${id === tab ? ' is-active' : ''}`}
              onClick={() => setParams({ tab: id }, { replace: true })}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="acct-panel" role="tabpanel">
          {tab === 'details' && (
            <dl className="acct-grid">
              <Field label="Date">{formatDay(meeting.startsAt)}</Field>
              <Field label="Time">{formatRange(meeting.startsAt, meeting.endsAt)}</Field>
              <Field label="Mode">{MODE_LABELS[meeting.mode]}</Field>
              {howToAttend(meeting)}
              <Field label="Type">{report ? 'Report' : 'Office hours'}</Field>
              <Field label="Reason">{meeting.reason}</Field>
              {/* The Coordinator writes the outcome in the Meeting record; the other person reads it here */}
              {report && role !== 'coordinator' && <Field label="Outcome">{report.outcome || 'Not recorded yet'}</Field>}
              {meeting.status === 'Cancelled' && (
                <Field label="Cancelled by">{meeting.cancelledByName}{meeting.cancelReason ? `: ${meeting.cancelReason}` : ''}</Field>
              )}
            </dl>
          )}
          {/* The record stays mounted while another tab is open, so what is typed and not saved is kept. */}
          {tabs.some(([id]) => id === 'record') && (
            <div hidden={tab !== 'record'}><MeetingRecord key={`${meeting.id}-${report ? 'report' : 'office'}`} meeting={meeting} report={report} onSaved={setData} onReportSaved={reloadReport} /></div>
          )}
          {tab === 'follow-ups' && <MeetingFollowUps meeting={meeting} onSaved={setData} />}
          {tab === 'history' && <History entries={meeting.history} />}
        </div>
      </article>
    </div>
  );
}
