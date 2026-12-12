// Requirements: 189 — choosing the discussion time of a follow-up action from the reviewer's open times

import React, { useCallback, useEffect, useState } from 'react';
import ConfirmDialog from '../common/ConfirmDialog/ConfirmDialog';
import Dropdown from '../common/Dropdown/Dropdown';
import { useToast } from '../../context/ToastContext';
import { meetingService } from '../../services/meetingService';
import { errorMessage } from '../../services/summerService';
import { MODE_LABELS, formatWhen, modesText } from '../../utils/meetingFormat';
import { useLoad } from './LoadState';

const DEFAULT_REASON = 'Required follow up meeting';

/** target: { kind: 'book' | 'move', item, meetingId }. Booking sends the action to review; moving keeps it there. */
export default function FollowUpTimeDialog({ target, onClose, onDone }) {
  const { kind, item, meetingId } = target;
  const moving = kind === 'move';
  const { showSuccess } = useToast();
  const load = useCallback(async () => {
    if (moving) return meetingService.getRescheduleSlots(item.linkedMeetingId);
    const { slots } = await meetingService.getAvailableSlots();
    return slots.filter((slot) => slot.host.id === item.reviewerId);
  }, [moving, item]);
  const { data: slots, error: loadError, reload } = useLoad(load, 'The open times could not be loaded.');
  const [slot, setSlot] = useState(null);
  const [mode, setMode] = useState('');
  const [reason, setReason] = useState(DEFAULT_REASON);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const choose = (next) => {
    setSlot(next);
    // With one mode there is nothing to choose; otherwise the choice made stays when the new time offers it.
    setMode((current) => (next.modes.length === 1 ? next.modes[0] : (next.modes.includes(current) && current) || ''));
  };

  // The earliest time is chosen already (again when the times are read anew), so booking it takes one click.
  useEffect(() => {
    if (slots?.length) choose(slots[0]);
  }, [slots]);

  const run = async () => {
    setBusy(true);
    setError('');
    try {
      if (moving) await meetingService.changeMeeting(item.linkedMeetingId, { type: 'RESCHEDULE', slotId: slot.id, mode });
      else await meetingService.book(slot.id, mode, reason.trim());
      showSuccess(
        `The meeting is on ${formatWhen(slot.startsAt, slot.endsAt)}.`,
        moving ? 'Meeting rescheduled' : 'Meeting booked',
      );
      onDone(await meetingService.getOne(meetingId));
    } catch (err) {
      setError(errorMessage(err, 'The meeting time could not be saved.'));
      setSlot(null);
      setBusy(false);
      reload();
    }
  };

  return (
    <ConfirmDialog
      idPrefix="follow-up-time"
      title={moving ? 'Change the meeting time' : 'Choose a meeting time'}
      description={item.text}
      confirmLabel={moving ? 'Reschedule' : 'Book Meeting'}
      busy={busy}
      confirmDisabled={!slot || !mode || (!moving && !reason.trim())}
      error={error || loadError}
      onCancel={onClose}
      onConfirm={run}
    >
      <div className="meetings-form">
        {!slots && !loadError && <p className="meetings__note">Loading open times…</p>}
        {slots && !slots.length && <p className="meetings__note">There are no open times right now. Check again once new times are published.</p>}
        {slots?.length > 0 && (
          <div className="meetings-field">
            <label htmlFor="follow-up-time-select">Open times</label>
            <Dropdown
              id="follow-up-time-select"
              ariaLabel="Open times"
              noun="open times"
              options={slots.map((option) => ({ value: option.id, label: `${formatWhen(option.startsAt, option.endsAt)} · ${modesText(option.modes)}` }))}
              value={slot?.id || ''}
              onChange={(id) => choose(slots.find((option) => option.id === id))}
            />
          </div>
        )}
        {slot && slot.modes.length > 1 && (
          <div className="confirm-dialog__group" role="radiogroup" aria-label="Mode">
            <span className="confirm-dialog__label">Mode</span>
            {slot.modes.map((value) => (
              <label key={value} className="confirm-dialog__option">
                <input type="radio" name="follow-up-mode" checked={mode === value} onChange={() => setMode(value)} />
                <span>{MODE_LABELS[value]}</span>
              </label>
            ))}
          </div>
        )}
        {!moving && slots?.length > 0 && (
          <label className="meetings-field">
            Reason for the meeting
            <textarea value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} />
          </label>
        )}
      </div>
    </ConfirmDialog>
  );
}
