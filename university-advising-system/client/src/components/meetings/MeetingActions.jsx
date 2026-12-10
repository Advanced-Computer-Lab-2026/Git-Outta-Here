// Requirements: 151 — the reschedule, switch and cancel icons of a meeting in the tables

import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarXIcon, MapPinIcon, RescheduleIcon, VideoIcon } from '../common/Icons/Icons';
import { useToast } from '../../context/ToastContext';
import { MODE_LABELS } from '../../utils/meetingFormat';
import { CancelDialog, SwitchDialog } from './MeetingDialogs';

/**
 * The Actions column of a table of meetings and the dialogs it opens. A meeting that can no longer change shows a dash.
 * onChanged is called after a cancel or a switch, so the table reads the meetings again.
 */
export default function useMeetingActions(basePath, onChanged) {
  const navigate = useNavigate();
  const { showSuccess } = useToast();
  const [target, setTarget] = useState(null); // null | { kind: 'cancel' | 'switch', meeting }

  const done = (title) => () => {
    setTarget(null);
    showSuccess('The other person was told.', title);
    onChanged();
  };

  const column = {
    key: 'actions',
    title: 'Actions',
    nowrap: true,
    render: (_, meeting) => {
      if (!meeting.canChange) return '—';
      const { switchOption } = meeting;
      const switchTo = switchOption && `Switch to ${MODE_LABELS[switchOption.mode].toLowerCase()}`;
      return (
        <div className="meetings__actions-cell">
          <button type="button" className="icon-btn" title="Reschedule" aria-label={`Reschedule the meeting with ${meeting.withName}`} onClick={() => navigate(`${basePath}/office-hours/${meeting.id}/reschedule`)}>
            <RescheduleIcon />
          </button>
          {switchOption && (
            <button
              type="button"
              className="icon-btn"
              title={switchOption.available ? switchTo : switchOption.reason}
              aria-label={`${switchTo}: meeting with ${meeting.withName}`}
              disabled={!switchOption.available}
              onClick={() => setTarget({ kind: 'switch', meeting })}
            >
              {switchOption.mode === 'online' ? <VideoIcon /> : <MapPinIcon />}
            </button>
          )}
          <button type="button" className="icon-btn is-danger" title="Cancel meeting" aria-label={`Cancel the meeting with ${meeting.withName}`} onClick={() => setTarget({ kind: 'cancel', meeting })}>
            <CalendarXIcon />
          </button>
        </div>
      );
    },
  };

  const dialogs = target && (target.kind === 'cancel'
    ? <CancelDialog meeting={target.meeting} onClose={() => setTarget(null)} onDone={done('Meeting cancelled')} />
    : <SwitchDialog meeting={target.meeting} onClose={() => setTarget(null)} onDone={done('Meeting switched')} />);

  return { column, dialogs };
}
