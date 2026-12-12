// Requirement 161: the advisor or student sees the meetings the Coordinator asked for and picks a time. The Coordinator
// does not set the time: the person picks one of the Coordinator's open office hour times, which books an office hour
// meeting with the Coordinator. Meetings cannot be declined. A section of the Book a Meeting tab that lists only the
// requests still waiting for a time: a booked one is in My Meetings (type Report), so it is not listed twice.
import React, { useCallback, useEffect, useState } from 'react';
import Table from '../common/Table/Table';
import ConfirmDialog from '../common/ConfirmDialog/ConfirmDialog';
import StatusText from '../common/StatusText/StatusText';
import Dropdown from '../common/Dropdown/Dropdown';
import { CalendarPlusIcon } from '../common/Icons/Icons';
import { useToast } from '../../context/ToastContext';
import advisorFeedbackService, { errorMessage } from '../../services/advisorFeedbackService';
import { formatDay, formatWhen, withWidths } from '../../utils/meetingFormat';
import { LoadState, useLoad } from './LoadState';
import { WAITING_STATUS } from './reportMeetings';
import '../../styles/components/advisor-feedback.css';

// Lines up with the date, time and actions columns of the tables below it.
const WIDTHS = ['18%', '18%', '52%', '12%'];

const OFFICE_MODE_LABEL = { in_person: 'In Person', online: 'Online' };

/** My requests still waiting for a time, the oldest first: it has waited the longest. */
export function useCoordinatorRequests() {
  const { data, error, reload } = useLoad(advisorFeedbackService.getMyMeetings, 'The Coordinator\'s meeting requests could not be loaded.');
  const waiting = (data || [])
    .filter((m) => m.status === 'AWAITING_TIME')
    .sort((a, b) => new Date(a.requestedAt) - new Date(b.requestedAt));
  return { waiting, error, reload };
}

/** Nothing is shown while no request waits. onBooked lets the tab read its meetings and times again. */
export default function CoordinatorRequests({ requests, onBooked }) {
  const { waiting, error, reload } = requests;
  const [picking, setPicking] = useState(null); // the request whose time is being picked

  if (error) return <LoadState error={error} reload={reload} label="meeting requests" />;

  if (!waiting.length) return null;

  const columns = [
    { key: 'requestedAt', title: 'Requested on', nowrap: true, render: (value) => formatDay(value) },
    { key: 'status', title: 'Status', nowrap: true, render: () => <StatusText tone="pending">{WAITING_STATUS}</StatusText> },
    { key: 'with', title: 'With', render: () => 'Coordinator' },
    { key: 'actions', title: 'Actions', nowrap: true, render: (_, m) => (
      <button type="button" className="icon-btn" title="Choose a time" aria-label="Choose a time" onClick={() => setPicking(m)}><CalendarPlusIcon /></button>
    ) },
  ];

  return (
    <section className="meetings__section" aria-label="Requested by the Coordinator">
      <h3 className="meetings__heading">Requested by the Coordinator</h3>
      <Table
        columns={withWidths(columns, WIDTHS)}
        data={waiting}
        // The row does what its icon does: it opens the dialog to choose a time.
        onRowClick={setPicking}
        rowTitle="Choose a time for this meeting"
      />
      {picking && (
        <ChooseTimeDialog
          meeting={picking}
          service={advisorFeedbackService}
          onClose={() => setPicking(null)}
          onBooked={async () => { setPicking(null); await reload(); onBooked(); }}
        />
      )}
    </section>
  );
}

// Lists the Coordinator's open office hour times; picking one and a mode books the meeting (one primary action).
function ChooseTimeDialog({ meeting, service, onClose, onBooked }) {
  const { showSuccess } = useToast();
  const [slots, setSlots] = useState(null);
  const [slotId, setSlotId] = useState('');
  const [mode, setMode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let current = true;
    service.getMeetingTimes(meeting.id)
      .then((res) => {
        if (!current) return;
        const open = res?.slots || [];
        setSlots(open);
        // The earliest time is chosen already, so booking it takes one click.
        if (open.length) {
          setSlotId(open[0].id);
          setMode(open[0].modes.length === 1 ? open[0].modes[0] : '');
        }
      })
      .catch((err) => { if (current) { setSlots([]); setError(errorMessage(err, 'Could not load the Coordinator\'s times.')); } });
    return () => { current = false; };
  }, [service, meeting.id]);

  const slot = (slots || []).find((s) => s.id === slotId) || null;
  // With one mode there is nothing to choose; otherwise the choice made stays when the new time offers it.
  const pickSlot = (id) => {
    const next = slots.find((s) => s.id === id);
    setSlotId(id);
    setMode((current) => (next.modes.length === 1 ? next.modes[0] : (next.modes.includes(current) && current) || ''));
  };

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      await service.chooseMeetingTime(meeting.id, slotId, mode);
      showSuccess('Meeting booked. It is now in My Meetings.');
      await onBooked();
    } catch (err) {
      setError(errorMessage(err, 'Could not book this time.'));
      setBusy(false);
    }
  };

  return (
    <ConfirmDialog
      idPrefix="af-pick-time"
      title="Choose A Time"
      description="Pick one of the Coordinator's open office hour times."
      confirmLabel="Book This Time"
      busy={busy}
      error={error}
      confirmDisabled={!slot || !mode}
      showClose
      onCancel={onClose}
      onConfirm={submit}
    >
      {meeting.notes && (
        <div className="confirm-dialog__field af-field">
          <span className="af-field__label">Reason</span>
          <p className="af-card__sub">{meeting.notes}</p>
        </div>
      )}
      {slots === null && <p className="af-empty">Loading…</p>}
      {slots?.length === 0 && !error && (
        <p className="af-card__sub">The Coordinator has no open times right now. Check back later; this meeting stays here until you pick one.</p>
      )}
      {slot && (
        <div className="confirm-dialog__field af-field">
          <span className="af-field__label" id="af-pick-mode-label">Mode</span>
          <div className="af-mode-row">
            {/* One mode is information, not a choice: plain text. Two modes still have to be picked from. */}
            {slot.modes.length === 1 ? <p className="af-card__sub">{OFFICE_MODE_LABEL[slot.modes[0]] || slot.modes[0]}</p> : (
              <div className="af-choice" role="group" aria-labelledby="af-pick-mode-label">
                {slot.modes.map((m) => (
                  <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}>{OFFICE_MODE_LABEL[m] || m}</button>
                ))}
              </div>
            )}
            {mode === 'in_person' && slot.location && <p className="af-card__sub">Location: {slot.location}</p>}
          </div>
        </div>
      )}
      {slots?.length > 0 && (
        <div className="confirm-dialog__field af-field">
          <label className="af-field__label" htmlFor="af-pick-time-select">Time</label>
          <Dropdown
            id="af-pick-time-select"
            ariaLabel="Time"
            noun="open times"
            options={slots.map((s) => ({ value: s.id, label: formatWhen(s.startsAt, s.endsAt) }))}
            value={slotId}
            onChange={pickSlot}
          />
        </div>
      )}
    </ConfirmDialog>
  );
}
