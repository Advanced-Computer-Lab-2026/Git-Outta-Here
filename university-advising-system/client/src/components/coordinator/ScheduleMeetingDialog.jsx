// Requirements 155 and 160: the Coordinator schedules a meeting with either the advisor or the student, never both.
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { calendarService } from '../../services/calendarService';
import ConfirmDialog from '../common/ConfirmDialog/ConfirmDialog';
import advisorFeedbackService, { toLocalInput, errorMessage } from '../../services/advisorFeedbackService';
import '../../styles/components/advisor-feedback.css';

/**
 * feedback   optional feedback row ({ id, advisor, student }); with it the Coordinator may choose the student
 * advisor    { id, name } when scheduling from the advisor history (advisor only)
 */
export default function ScheduleMeetingDialog({ feedback, advisor, onClose, onScheduled, service = advisorFeedbackService, google = calendarService }) {
  // Online meetings get a Google Meet link when the Coordinator connected Google Calendar on the Calendar page
  // (the same connection office hour meetings use).
  const [meet, setMeet] = useState(null);
  useEffect(() => {
    let current = true;
    google.getStatus()
      .then((res) => { const d = res?.data || res; if (current) setMeet({ configured: Boolean(d?.provider?.configured), connected: Boolean(d?.connected), email: d?.providerAccountEmail }); })
      .catch(() => current && setMeet({ configured: false }));
    return () => { current = false; };
  }, [google]);
  const tomorrow = new Date(Date.now() + 24 * 3600 * 1000);
  tomorrow.setHours(10, 0, 0, 0);
  const [participantRole, setParticipantRole] = useState('ADVISOR');
  const [when, setWhen] = useState(toLocalInput(tomorrow));
  const [mode, setMode] = useState('IN_PERSON');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const advisorName = feedback?.advisor?.name || advisor?.name || 'the advisor';
  const valid = when && new Date(when).getTime() > Date.now();

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      const meeting = await service.scheduleMeeting({
        participantRole,
        feedbackId: feedback?.id,
        advisorId: feedback ? undefined : advisor?.id,
        scheduledAt: new Date(when).toISOString(),
        mode,
        notes,
      });
      onScheduled?.(meeting);
    } catch (err) {
      setError(errorMessage(err, 'Could not schedule the meeting.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ConfirmDialog
      idPrefix="af-schedule"
      title="Schedule a meeting"
      description="The person is notified and can accept or propose another time. The student and the advisor are never met together."
      confirmLabel="Schedule meeting"
      busy={busy}
      error={error}
      confirmDisabled={!valid}
      showClose
      onCancel={onClose}
      onConfirm={submit}
    >
      {feedback?.student && (
        <div className="confirm-dialog__field af-field">
          <span className="af-field__label" id="af-with-label">Meet with</span>
          <div className="af-choice" role="group" aria-labelledby="af-with-label">
            <button type="button" aria-pressed={participantRole === 'ADVISOR'} onClick={() => setParticipantRole('ADVISOR')}>{advisorName} (advisor)</button>
            <button type="button" aria-pressed={participantRole === 'STUDENT'} onClick={() => setParticipantRole('STUDENT')}>{feedback.student.name} (student)</button>
          </div>
        </div>
      )}
      {!feedback?.student && <p className="af-card__sub">With {advisorName}.</p>}
      <div className="af-row">
        <div className="confirm-dialog__field af-field">
          <label htmlFor="af-when">Date and time</label>
          <input id="af-when" type="datetime-local" value={when} min={toLocalInput(new Date())} onChange={(e) => setWhen(e.target.value)} />
        </div>
        <div className="confirm-dialog__field af-field">
          <span className="af-field__label" id="af-mode-label">Mode</span>
          <div className="af-choice" role="group" aria-labelledby="af-mode-label">
            <button type="button" aria-pressed={mode === 'IN_PERSON'} onClick={() => setMode('IN_PERSON')}>In person</button>
            <button type="button" aria-pressed={mode === 'ONLINE'} onClick={() => setMode('ONLINE')}>Online</button>
          </div>
        </div>
      </div>
      {mode === 'ONLINE' && meet && (
        <p className="af-card__sub af-meet-note">
          {meet.connected && <>A Google Meet link is created in your Google Calendar{meet.email ? ` (${meet.email})` : ''} and shown to the participant.</>}
          {!meet.connected && meet.configured && (
            <>Your Google Calendar is not connected, so there will be no Meet link. <Link className="af-count-link" to="/coordinator/calendar">Connect it on the Calendar page</Link></>
          )}
          {!meet.configured && <>Google is not set up on this server, so there will be no Meet link.</>}
        </p>
      )}
      <div className="confirm-dialog__field af-field">
        <label htmlFor="af-notes">Notes (optional)</label>
        <textarea id="af-notes" value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} placeholder={mode === 'ONLINE' ? 'For example: Agenda, the report to discuss.' : 'For example: Room C7.201.'} />
      </div>
    </ConfirmDialog>
  );
}
