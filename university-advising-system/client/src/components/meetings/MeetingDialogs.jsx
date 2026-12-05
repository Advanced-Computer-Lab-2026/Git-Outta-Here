// Requirements: 151 — cancelling a meeting and asking to reschedule or switch it

import React, { useCallback, useState } from 'react';
import ConfirmDialog from '../common/ConfirmDialog/ConfirmDialog';
import { meetingService } from '../../services/meetingService';
import { errorMessage } from '../../services/summerService';
import { MODE_LABELS, formatWhen, modesText } from '../../utils/meetingFormat';
import { useLoad } from './LoadState';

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

export function RescheduleDialog({ meeting, onClose, onDone }) {
  const load = useCallback(() => meetingService.getRescheduleSlots(meeting.id), [meeting.id]);
  const { data: slots, error: loadError } = useLoad(load, 'The open times could not be loaded.');
  const [slotId, setSlotId] = useState('');
  const [mode, setMode] = useState('');
  const slot = slots?.find((s) => s.id === slotId);
  // The mode stays when the new time offers it; otherwise the other one has to be chosen.
  const chosen = slot ? (slot.modes.includes(mode) ? mode : slot.modes.includes(meeting.mode) ? meeting.mode : '') : '';
  const { busy, error, act } = useAction(
    () => meetingService.requestChange(meeting.id, { type: 'RESCHEDULE', slotId, mode: chosen }), onDone, 'The request could not be sent.'
  );

  return (
    <ConfirmDialog
      idPrefix="reschedule-meeting"
      title="Ask to reschedule"
      description="Choose another open time. It is held until the other person accepts or declines."
      confirmLabel="Send Request"
      busy={busy}
      confirmDisabled={!slot || !chosen}
      error={error || loadError}
      onCancel={onClose}
      onConfirm={act}
    >
      <div className="meetings-form">
        {!slots && !loadError && <p className="meetings__note">Loading open times…</p>}
        {slots?.length === 0 && <p className="meetings__note">There are no other open times. {meeting.permissions.isHost ? 'Publish one in My Availability first.' : 'Try again once a new time is published.'}</p>}
        {slots?.length > 0 && (
          <div className="confirm-dialog__group meetings-form__options" role="radiogroup" aria-label="New time">
            {slots.map((s) => (
              <label key={s.id} className="confirm-dialog__option">
                <input type="radio" name="new-time" checked={slotId === s.id} onChange={() => setSlotId(s.id)} />
                <span>{formatWhen(s.startsAt, s.endsAt)}<span className="meetings__sub">{modesText(s.modes)}{s.location ? ` · ${s.location}` : ''}</span></span>
              </label>
            ))}
          </div>
        )}
        {slot && slot.modes.length > 1 && (
          <div className="confirm-dialog__group" role="radiogroup" aria-label="Mode">
            <span className="confirm-dialog__label">Mode</span>
            {slot.modes.map((value) => (
              <label key={value} className="confirm-dialog__option">
                <input type="radio" name="new-mode" checked={chosen === value} onChange={() => setMode(value)} />
                <span>{MODE_LABELS[value]}</span>
              </label>
            ))}
          </div>
        )}
      </div>
    </ConfirmDialog>
  );
}

export function SwitchDialog({ meeting, onClose, onDone }) {
  const { mode, needsLocation } = meeting.switchOption;
  const [location, setLocation] = useState('');
  const { busy, error, act } = useAction(
    () => meetingService.requestChange(meeting.id, { type: 'SWITCH', mode, location: location.trim() }), onDone, 'The request could not be sent.'
  );
  return (
    <ConfirmDialog
      idPrefix="switch-meeting"
      title={`Ask to switch to ${MODE_LABELS[mode].toLowerCase()}?`}
      description="The meeting changes once the other person accepts."
      confirmLabel="Send Request"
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

/** Accepting a switch to in person when the host still has to name the office. */
export function AcceptLocationDialog({ meeting, onClose, onDone }) {
  const [location, setLocation] = useState('');
  const { busy, error, act } = useAction(() => meetingService.decideChange(meeting.id, 'accept', location.trim()), onDone, 'The change could not be accepted.');
  return (
    <ConfirmDialog
      idPrefix="accept-change"
      title="Where will you meet?"
      confirmLabel="Accept Change"
      busy={busy}
      confirmDisabled={!location.trim()}
      error={error}
      onCancel={onClose}
      onConfirm={act}
    >
      <LocationField value={location} onChange={setLocation} />
    </ConfirmDialog>
  );
}
