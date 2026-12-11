// Requirements 155, 160 and 161: the Coordinator asks for a meeting with either the advisor or the student, never both.
// The Coordinator does not set the time: the person picks one of the Coordinator's open office hour times.
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ConfirmDialog from '../common/ConfirmDialog/ConfirmDialog';
import { meetingService } from '../../services/meetingService';
import advisorFeedbackService, { errorMessage } from '../../services/advisorFeedbackService';
import '../../styles/components/advisor-feedback.css';

/**
 * feedback   optional problem report row ({ id, advisor, student }); with it the Coordinator may choose the student
 * advisor    { id, name } when scheduling from the advisor history (advisor only)
 */
export default function ScheduleMeetingDialog({ feedback, advisor, onClose, onScheduled, service = advisorFeedbackService, officeHours = meetingService }) {
  // How many open office hour times the Coordinator has now; the person can only pick from these.
  const [openTimes, setOpenTimes] = useState(null);
  useEffect(() => {
    let current = true;
    officeHours.getMySlots()
      .then((res) => {
        const now = Date.now();
        const open = (res?.slots || []).filter((s) => s.status === 'Open' && new Date(s.startsAt).getTime() > now);
        if (current) setOpenTimes(open.length);
      })
      .catch(() => current && setOpenTimes(null));
    return () => { current = false; };
  }, [officeHours]);
  const [participantRole, setParticipantRole] = useState('ADVISOR');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const advisorName = feedback?.advisor?.name || advisor?.name || 'the advisor';
  const personName = participantRole === 'STUDENT' ? feedback?.student?.name || 'The student' : (feedback?.advisor?.name || advisor?.name || 'The advisor');

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      const meeting = await service.scheduleMeeting({
        participantRole,
        feedbackId: feedback?.id,
        advisorId: feedback ? undefined : advisor?.id,
        notes,
      });
      onScheduled?.({ ...meeting, personName });
    } catch (err) {
      setError(errorMessage(err, 'Could not schedule the meeting.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ConfirmDialog
      idPrefix="af-schedule"
      title="Schedule A Meeting"
      description={`${personName} picks one of your open office hour times.`}
      confirmLabel="Schedule Meeting"
      busy={busy}
      error={error}
      confirmDisabled={!notes.trim()}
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
            {/* Shown only when there is nothing to pick from */}
      {openTimes === 0 && (
        <p className="af-card__sub af-meet-note">
          No open times yet. <Link className="af-count-link" to="/coordinator/office-hours?tab=availability">Add times</Link>
        </p>
      )}
      <div className="confirm-dialog__field af-field">
        {/* Required: the Coordinator writes the reason, and it becomes the reason of the office hour meeting */}
        <label htmlFor="af-notes">Reason</label>
        <textarea id="af-notes" value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} placeholder="For example: To discuss a problem report about slow replies to students." />
      </div>
    </ConfirmDialog>
  );
}
