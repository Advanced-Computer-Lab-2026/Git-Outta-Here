// Requirement 161: the advisor or advising student sees Coordinator meetings and accepts them.
// Meetings cannot be declined. Underlined tabs with counts, like Office Hours, with the table under them.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Table from '../../components/common/Table/Table';
import ConfirmDialog from '../../components/common/ConfirmDialog/ConfirmDialog';
import StatusText from '../../components/common/StatusText/StatusText';
import { useToast } from '../../context/ToastContext';
import advisorFeedbackService, {
  MEETING_STATUS, formatDateTime, modeLabel, errorMessage,
} from '../../services/advisorFeedbackService';
import { useSessionState } from '../../hooks/useSessionState';
import '../../styles/components/advisor-feedback.css';

const CheckIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
);

export default function MyCoordinatorMeetingsPage({ service = advisorFeedbackService }) {
  const { showSuccess } = useToast();
  const [meetings, setMeetings] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [dialog, setDialog] = useState(null); // { meeting } while the Accept dialog is open
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState('');
  const [tab, setTab] = useSessionState('coordinator-meetings:tab', 'upcoming');

  const load = useCallback(() => service.getMyMeetings()
    .then((list) => { setMeetings(list); setLoadError(''); })
    .catch((err) => setLoadError(errorMessage(err, 'Could not load your meetings.'))), [service]);

  useEffect(() => { load(); }, [load]);

  const now = Date.now();
  const { upcoming, past } = useMemo(() => {
    const list = meetings || [];
    const isPast = (m) => m.status === 'COMPLETED' || new Date(m.scheduledAt).getTime() < now;
    return {
      upcoming: list.filter((m) => !isPast(m)).sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt)),
      past: list.filter(isPast).sort((a, b) => new Date(b.scheduledAt) - new Date(a.scheduledAt)),
    };
  }, [meetings, now]);

  const open = (meeting) => {
    setDialog({ meeting });
    setDialogError('');
  };

  const confirm = async () => {
    setBusy(true);
    setDialogError('');
    try {
      await service.acceptMeeting(dialog.meeting.id);
      showSuccess('Meeting accepted.');
      setDialog(null);
      await load();
    } catch (err) {
      setDialogError(errorMessage(err, 'Could not update the meeting.'));
    } finally {
      setBusy(false);
    }
  };

  const statusCell = (m) => {
    const s = MEETING_STATUS[m.status] || { label: m.status, tone: 'muted' };
    return <StatusText tone={s.tone}>{s.label}</StatusText>;
  };

  const baseColumns = [
    { key: 'scheduledAt', width: '20%', title: 'Date and time', nowrap: true, render: (v) => formatDateTime(v) },
    { key: 'mode', width: '11%', title: 'Mode', nowrap: true, render: (v, m) => (m.meetingLink
      ? <>{modeLabel(v)}<div><a className="af-meet-link" href={m.meetingLink} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>Join meeting</a></div></>
      : modeLabel(v)) },
    { key: 'notes', width: '29%', title: 'Notes', render: (v) => v || '—' },
    { key: 'status', width: '20%', title: 'Status', nowrap: true, render: (_, m) => statusCell(m) },
  ];

  const upcomingColumns = [
    ...baseColumns,
    { key: 'accept', width: '20%', title: 'Accept', render: (_, m) => (m.status === 'PENDING'
      ? <button type="button" className="icon-btn" title="Accept" aria-label="Accept meeting" onClick={() => open(m)}><CheckIcon /></button>
      : '—') },
  ];

  const pastColumns = [
    ...baseColumns.slice(0, 3),
    { key: 'outcome', width: '40%', title: 'Outcome', render: (v, m) => v || (m.status === 'COMPLETED' ? '—' : 'Outcome not recorded yet') },
  ];

  if (loadError) return <div className="af-page"><p className="af-error">{loadError}</p></div>;
  if (!meetings) return <div className="af-page"><p className="af-empty">Loading…</p></div>;

  return (
    <div className="af-page">
      <div className="af-tabs" role="tablist" aria-label="Upcoming or past meetings">
        {[{ key: 'upcoming', label: 'Upcoming', count: upcoming.length }, { key: 'past', label: 'Past', count: past.length }].map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            className={tab === t.key ? 'af-tab is-active' : 'af-tab'}
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
          >
            {t.label} ({t.count})
          </button>
        ))}
      </div>

      {tab === 'upcoming' ? (
        <Table columns={upcomingColumns} data={upcoming} emptyMessage="You have no upcoming meetings with the Coordinator." />
      ) : (
        <Table columns={pastColumns} data={past} emptyMessage="No past meetings yet." />
      )}

      {dialog && (
        <ConfirmDialog
          idPrefix="af-meeting"
          title="Accept This Meeting?"
          description={`${formatDateTime(dialog.meeting.scheduledAt)}, ${modeLabel(dialog.meeting.mode).toLowerCase()}.`}
          confirmLabel="Accept"
          busy={busy}
          error={dialogError}
          showClose
          onCancel={() => setDialog(null)}
          onConfirm={confirm}
        />
      )}
    </div>
  );
}
