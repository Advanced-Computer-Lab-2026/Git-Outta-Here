// Requirement 161: the advisor or advising student sees the meetings the Coordinator asked for and picks a time. The
// Coordinator does not set the time: the person picks one of the Coordinator's open office hour times, which books an
// office hour meeting with the Coordinator. Meetings cannot be declined. A tab of Office Hours (Coordinator Meetings).
// It lists only the requests still waiting for a time: once a time is booked, the meeting is in My Meetings (type
// Report), where its details show the outcome, so it is not listed twice.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Table from '../../components/common/Table/Table';
import ConfirmDialog from '../../components/common/ConfirmDialog/ConfirmDialog';
import { CalendarPlusIcon } from '../../components/common/Icons/Icons';
import { useToast } from '../../context/ToastContext';
import advisorFeedbackService, { formatDate, errorMessage } from '../../services/advisorFeedbackService';
import { useSessionState } from '../../hooks/useSessionState';
import '../../styles/components/advisor-feedback.css';

const OFFICE_MODE_LABEL = { in_person: 'In Person', online: 'Online' };

// "Tue 15 Dec, 10:00 to 10:30"
const slotLabel = (s) => {
  const start = new Date(s.startsAt);
  const day = start.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const time = (d) => new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return `${day}, ${time(s.startsAt)} to ${time(s.endsAt)}`;
};

export default function MyCoordinatorMeetingsPage({ service = advisorFeedbackService }) {
  const [meetings, setMeetings] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [picking, setPicking] = useState(null); // the meeting whose time is being picked
  const [search, setSearch] = useSessionState('coordinator-meetings:search', '');

  const load = useCallback(() => service.getMyMeetings()
    .then((list) => { setMeetings(list); setLoadError(''); })
    .catch((err) => setLoadError(errorMessage(err, 'Could not load your meetings.'))), [service]);

  useEffect(() => { load(); }, [load]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (meetings || [])
      .filter((m) => m.status === 'AWAITING_TIME' && (!q || String(m.notes || '').toLowerCase().includes(q)))
      // The oldest request first: it has waited the longest
      .sort((a, b) => new Date(a.requestedAt) - new Date(b.requestedAt));
  }, [meetings, search]);

  const columns = [
    { key: 'requestedAt', width: '18%', title: 'Requested on', nowrap: true, render: (v) => formatDate(v) },
    { key: 'notes', width: '70%', title: 'Reason', render: (v) => v || '—' },
    { key: 'actions', width: '12%', title: 'Actions', render: (_, m) => (
      <button type="button" className="icon-btn" title="Choose a time" aria-label="Choose a time" onClick={() => setPicking(m)}><CalendarPlusIcon /></button>
    ) },
  ];

  const term = search.trim();

  if (loadError) return <div className="af-page"><p className="af-error">{loadError}</p></div>;
  if (!meetings) return <div className="af-page"><p className="af-empty">Loading…</p></div>;

  return (
    <div className="af-page">
      <section className="filter-bar" aria-label="Meeting filters">
        <div className="filter-bar__field filter-bar__field--grow">
          <label htmlFor="af-my-meeting-search">Search</label>
          <input id="af-my-meeting-search" type="search" placeholder="Reason" value={search} onChange={(e) => setSearch(e.target.value)} autoComplete="off" />
        </div>
      </section>

      {term && (
        <div className="active-filters" aria-label="Active filters">
          <span className="active-filters__chip">Search: {term}<button type="button" aria-label="Remove search" onClick={() => setSearch('')}>×</button></span>
          <button type="button" className="active-filters__clear" onClick={() => setSearch('')}>Clear All</button>
        </div>
      )}

      <Table
        columns={columns}
        data={visible}
        emptyMessage={term
          ? 'No requests match the search.'
          : 'No meeting requests from the Coordinator. Booked meetings with the Coordinator are in My Meetings.'}
      />

      {picking && (
        <ChooseTimeDialog
          meeting={picking}
          service={service}
          onClose={() => setPicking(null)}
          onBooked={async () => { setPicking(null); await load(); }}
        />
      )}
    </div>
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
      .then((res) => current && setSlots(res?.slots || []))
      .catch((err) => { if (current) { setSlots([]); setError(errorMessage(err, 'Could not load the Coordinator\'s times.')); } });
    return () => { current = false; };
  }, [service, meeting.id]);

  const slot = (slots || []).find((s) => s.id === slotId) || null;
  const pickSlot = (s) => { setSlotId(s.id); setMode(s.modes.length === 1 ? s.modes[0] : ''); };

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
      {slots === null && <p className="af-empty">Loading…</p>}
      {slots?.length === 0 && !error && (
        <p className="af-card__sub">The Coordinator has no open times right now. Check back later; this meeting stays here until you pick one.</p>
      )}
      {slots?.length > 0 && (
        <div className="confirm-dialog__field af-field">
          <span className="af-field__label" id="af-time-label">Time</span>
          <div className="af-choice af-choice--times" role="group" aria-labelledby="af-time-label">
            {slots.map((s) => (
              <button key={s.id} type="button" aria-pressed={slotId === s.id} onClick={() => pickSlot(s)}>{slotLabel(s)}</button>
            ))}
          </div>
        </div>
      )}
      {slot && (
        <div className="confirm-dialog__field af-field">
          <span className="af-field__label" id="af-pick-mode-label">Mode</span>
          <div className="af-choice" role="group" aria-labelledby="af-pick-mode-label">
            {slot.modes.map((m) => (
              <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}>{OFFICE_MODE_LABEL[m] || m}</button>
            ))}
          </div>
          {mode === 'in_person' && slot.location && <p className="af-card__sub">Location: {slot.location}</p>}
        </div>
      )}
    </ConfirmDialog>
  );
}
