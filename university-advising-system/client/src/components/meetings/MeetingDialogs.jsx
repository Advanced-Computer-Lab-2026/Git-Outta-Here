// Requirements: 151 — cancelling a meeting and switching its mode

import React, { useState } from 'react';
import ConfirmDialog from '../common/ConfirmDialog/ConfirmDialog';
import { meetingService } from '../../services/meetingService';
import { errorMessage } from '../../services/summerService';
import { MODE_LABELS, formatWhen } from '../../utils/meetingFormat';

/** Runs the action of a dialog, keeping the dialog open with the message when it is refused. */
function useAction(run, onDone, fallback) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const act = async () => {
    setBusy(true);
    setError('');
    try {
      onDone(await run());
    } catch (err) {
      setError(errorMessage(err, fallback));
      setBusy(false);
    }
  };
  return { busy, error, act };
}

export function CancelDialog({ meeting, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const required = meeting.permissions.isHost;
  const { busy, error, act } = useAction(() => meetingService.cancel(meeting.id, reason.trim()), onDone, 'The meeting could not be cancelled.');
  return (
    <ConfirmDialog
      idPrefix="cancel-meeting"
      title="Cancel this meeting?"
      description={`${formatWhen(meeting.startsAt, meeting.endsAt)}. The other person is told at once.`}
      tone="danger"
      cancelLabel="Keep Meeting"
      confirmLabel="Cancel Meeting"
      busy={busy}
      confirmDisabled={required && !reason.trim()}
      error={error}
      onCancel={onClose}
      onConfirm={act}
    >
      <div className="confirm-dialog__field">
        <label htmlFor="cancel-reason">{required ? 'Reason' : 'Reason (optional)'}</label>
        <textarea id="cancel-reason" value={reason} maxLength={500} placeholder="e.g. I have an exam at this time" onChange={(event) => setReason(event.target.value)} />
      </div>
    </ConfirmDialog>
  );
}

export function SwitchDialog({ meeting, onClose, onDone }) {
  const { mode, needsLocation } = meeting.switchOption;
  const [location, setLocation] = useState('');
  const { busy, error, act } = useAction(
    () => meetingService.changeMeeting(meeting.id, { type: 'SWITCH', mode, location: location.trim() }), onDone, 'The meeting could not be switched.'
  );
  return (
    <ConfirmDialog
      idPrefix="switch-meeting"
      title={`Switch to ${MODE_LABELS[mode].toLowerCase()}?`}
      description="The other person is told."
      confirmLabel="Switch"
      busy={busy}
      confirmDisabled={needsLocation && !location.trim()}
      error={error}
      onCancel={onClose}
      onConfirm={act}
    >
      {needsLocation && <LocationField value={location} onChange={setLocation} />}
    </ConfirmDialog>
  );
}

function LocationField({ value, onChange }) {
  return (
    <div className="meetings-form">
      <label className="meetings-field">
        Office location
        <input type="text" value={value} maxLength={120} placeholder="e.g. C7.201" onChange={(event) => onChange(event.target.value)} />
      </label>
    </div>
  );
}
