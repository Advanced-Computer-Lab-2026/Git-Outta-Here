// Requirements 155, 156 and 160: the Coordinator's meetings. Confirm or reject a proposed time, record the outcome.
// Same layout as the advisor's and student's meetings page: Upcoming / Past chips with counts, one table under them,
// one icon per action column, fixed column widths. Search plus a Status filter drawer like the Feedback list.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Table from '../../components/common/Table/Table';
import { goColumn } from '../../components/coordinator/goColumn';
import FilterDrawer, { FilterTrigger } from '../../components/common/FilterDrawer/FilterDrawer';
import ConfirmDialog from '../../components/common/ConfirmDialog/ConfirmDialog';
import StatusText from '../../components/common/StatusText/StatusText';
import { useToast } from '../../context/ToastContext';
import { useSessionState } from '../../hooks/useSessionState';
import advisorFeedbackService, {
  MEETING_STATUS, RESULT_LABEL, formatDateTime, modeLabel, errorMessage,
} from '../../services/advisorFeedbackService';
import '../../styles/components/advisor-feedback.css';

const STATUS_OPTIONS = Object.entries(MEETING_STATUS).map(([value, s]) => ({ value, label: s.label }));

const CheckIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
);
const XIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
);
const NoteIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
);

export default function CoordinatorMeetingsPage({ service = advisorFeedbackService }) {
  const navigate = useNavigate();
  const { showSuccess } = useToast();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useSessionState('/coordinator/meetings:search', '');
  const [status, setStatus] = useSessionState('/coordinator/meetings:status', '');
  const [dialog, setDialog] = useState(null); // { type: 'confirm' | 'reject' | 'outcome', meeting }
  const [outcome, setOutcome] = useState('');
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState('');
  const [tab, setTab] = useSessionState('/coordinator/meetings:tab', 'upcoming');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [draft, setDraft] = useState({ status: [] });

  const load = useCallback(() => service.listMeetings()
    .then((list) => { setRows(list); setError(''); })
    .catch((err) => setError(errorMessage(err, 'Could not load the meetings.'))), [service]);

  useEffect(() => { load(); }, [load]);

  const { upcoming, past } = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = Date.now();
    const list = (rows || []).filter((m) => (!status || m.status === status)
      && (!q || [m.advisor?.name, m.participant?.name].filter(Boolean).join(' ').toLowerCase().includes(q)));
    const isPast = (m) => m.status === 'COMPLETED' || new Date(m.scheduledAt).getTime() < now;
    return {
      upcoming: list.filter((m) => !isPast(m)).sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt)),
      past: list.filter(isPast),
    };
  }, [rows, search, status]);

  const open = (type, meeting) => { setDialog({ type, meeting }); setOutcome(''); setDialogError(''); };

  const confirm = async () => {
    setBusy(true);
    setDialogError('');
    try {
      const { type, meeting } = dialog;
      if (type === 'confirm') await service.confirmProposal(meeting.id);
      if (type === 'reject') await service.rejectProposal(meeting.id);
      if (type === 'outcome') await service.recordOutcome(meeting.id, outcome);
      showSuccess({ confirm: 'Proposed time confirmed.', reject: 'Proposed time rejected. The original time stands.', outcome: 'Outcome recorded.' }[type]);
      setDialog(null);
      await load();
    } catch (err) {
      setDialogError(errorMessage(err, 'Could not update the meeting.'));
    } finally {
      setBusy(false);
    }
  };

  // Fixed widths that add up to the table width, so there is no sideways scroll.
  const shared = [
    { key: 'participant', width: '24%', title: 'With', nowrap: true, render: (v, m) => (
      <span title={m.participantRole === 'STUDENT' ? `About advisor ${m.advisor?.name || ''}` : undefined}>{v?.name || '—'}</span>
    ) },
    { key: 'participantRole', width: '12%', title: 'Role', nowrap: true, render: (v) => (v === 'STUDENT' ? 'Student' : 'Advisor') },
    { key: 'scheduledAt', width: '22%', title: 'Date and time', nowrap: true, render: (v) => formatDateTime(v) },
    { key: 'mode', width: '12%', title: 'Mode', nowrap: true, render: (v) => modeLabel(v) },
  ];

  // stopPropagation: the icon does its own action instead of opening the meeting page.
  const iconCell = (show, label, icon, onClick) => (show
    ? <button type="button" className="icon-btn" title={label} aria-label={label} onClick={(e) => { e.stopPropagation(); onClick(); }}>{icon}</button>
    : '—');

  // A column shows only when at least one row has, or needs, something in it.
  const anyProposed = upcoming.some((m) => m.status === 'TIME_PROPOSED');
  const anyToRecord = past.some((m) => m.status === 'CONFIRMED');
  const anyResult = past.some((m) => (m.improvement || []).some((i) => i.result));

  const resultWord = (m) => {
    const kinds = [...new Set((m.improvement || []).filter((i) => i.result).map((i) => i.result))];
    if (!kinds.length) return <span className="af-muted">—</span>;
    const k = kinds.length === 1 ? kinds[0] : null;
    const cls = { IMPROVED: 'af-res af-res--up', NO_CHANGE: 'af-res', WORSE: 'af-res af-res--down' };
    return <span className={k ? cls[k] : 'af-res'}>{k ? RESULT_LABEL[k] : 'Mixed'}</span>;
  };

  const upcomingColumns = [
    ...shared,
    { key: 'status', width: '20%', title: 'Status', nowrap: true, render: (v, m) => (
      <span title={v === 'TIME_PROPOSED' ? `Proposed: ${formatDateTime(m.proposedAt)}` : undefined}>
        <StatusText tone={MEETING_STATUS[v]?.tone || 'muted'}>{MEETING_STATUS[v]?.label || v}</StatusText>
      </span>
    ) },
    ...(anyProposed ? [
      { key: 'confirmTime', width: '8%', title: 'Confirm', render: (_, m) => iconCell(m.status === 'TIME_PROPOSED', 'Confirm proposed time', <CheckIcon />, () => open('confirm', m)) },
      { key: 'rejectTime', width: '8%', title: 'Reject', render: (_, m) => iconCell(m.status === 'TIME_PROPOSED', 'Reject proposed time', <XIcon />, () => open('reject', m)) },
    ] : []),
    goColumn(),
  ];

  const pastColumns = [
    ...shared,
    ...(anyResult ? [{ key: 'result', width: '14%', title: 'Result', nowrap: true, render: (_, m) => resultWord(m) }] : []),
    ...(anyToRecord ? [{ key: 'record', width: '14%', title: 'Record outcome', render: (_, m) => iconCell(m.status === 'CONFIRMED', 'Record outcome', <NoteIcon />, () => open('outcome', m)) }] : []),
    goColumn(),
  ];

  const openMeeting = (m) => navigate(`/coordinator/meetings/${m.advisor?.id}/${m.id}`);

  const hasFilters = Boolean(search || status);
  const titles = { confirm: 'Confirm the proposed time?', reject: 'Reject the proposed time?', outcome: 'Record the outcome' };

  return (
    <div className="af-page">
      <section className="filter-bar" aria-label="Meeting filters">
        <div className="filter-bar__field filter-bar__field--grow">
          <label htmlFor="af-meeting-search">Search</label>
          <input id="af-meeting-search" type="search" placeholder="Advisor or student name" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="filter-bar__actions">
          <FilterTrigger count={status ? 1 : 0} onClick={() => { setDraft({ status: status ? [status] : [] }); setDrawerOpen(true); }} />
        </div>
      </section>

      <FilterDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        groups={[{ key: 'status', label: 'Status', options: STATUS_OPTIONS }]}
        selected={draft}
        onToggle={(key, value) => setDraft((d) => ({ ...d, [key]: d[key].includes(value) ? [] : [value] }))}
        onApply={() => { setStatus(draft.status[0] || ''); setDrawerOpen(false); }}
        onClear={() => setDraft({ status: [] })}
        canApply={(draft.status[0] || '') !== status}
      />

      {hasFilters && (
        <div className="active-filters" aria-label="Active filters">
          {search && <span className="active-filters__chip">Search: {search}<button type="button" aria-label="Remove search" onClick={() => setSearch('')}>×</button></span>}
          {status && <span className="active-filters__chip">Status: {MEETING_STATUS[status]?.label}<button type="button" aria-label="Remove status filter" onClick={() => setStatus('')}>×</button></span>}
          <button type="button" className="active-filters__clear" onClick={() => { setSearch(''); setStatus(''); }}>Clear All</button>
        </div>
      )}

      {error && <p className="af-error" role="alert">{error}</p>}
      {!rows && !error && <p className="af-empty">Loading…</p>}
      {rows && (
        <>
          <div className="af-chips" role="group" aria-label="Upcoming or past meetings">
            {[{ key: 'upcoming', label: 'Upcoming', count: upcoming.length }, { key: 'past', label: 'Past', count: past.length }].map((t) => (
              <button key={t.key} type="button" className={tab === t.key ? 'chip is-active' : 'chip'} aria-pressed={tab === t.key} onClick={() => setTab(t.key)}>
                {t.label} ({t.count})
              </button>
            ))}
          </div>
          {tab === 'upcoming' ? (
            <Table
              columns={upcomingColumns}
              data={upcoming}
              onRowClick={openMeeting}
              rowTitle={() => 'Open this meeting'}
              emptyMessage={hasFilters ? 'No upcoming meetings match these filters.' : 'No upcoming meetings. Schedule one from a feedback entry or an advisor history.'}
            />
          ) : (
            <Table
              columns={pastColumns}
              data={past}
              onRowClick={openMeeting}
              rowTitle={() => 'Open this meeting'}
              emptyMessage={hasFilters ? 'No past meetings match these filters.' : 'No past meetings yet.'}
            />
          )}
        </>
      )}

      {dialog && (
        <ConfirmDialog
          idPrefix="af-coord-meeting"
          title={titles[dialog.type]}
          description={dialog.type === 'outcome'
            ? `Meeting with ${dialog.meeting.participant?.name || 'the participant'} on ${formatDateTime(dialog.meeting.scheduledAt)}.`
            : dialog.type === 'confirm'
              ? `The meeting moves to ${formatDateTime(dialog.meeting.proposedAt)}.`
              : `The original time, ${formatDateTime(dialog.meeting.scheduledAt)}, stands and ${dialog.meeting.participant?.name || 'the participant'} is asked again.`}
          tone={dialog.type === 'reject' ? 'danger' : 'primary'}
          confirmLabel={{ confirm: 'Confirm time', reject: 'Reject time', outcome: 'Save outcome' }[dialog.type]}
          busy={busy}
          error={dialogError}
          confirmDisabled={dialog.type === 'outcome' && !outcome.trim()}
          showClose
          onCancel={() => setDialog(null)}
          onConfirm={confirm}
        >
          {dialog.type === 'outcome' && (
            <div className="confirm-dialog__field af-field">
              <label htmlFor="af-outcome">Outcome</label>
              <textarea id="af-outcome" maxLength={2000} value={outcome} onChange={(e) => setOutcome(e.target.value)} placeholder="For example: agreed to reply to students within two working days." />
            </div>
          )}
        </ConfirmDialog>
      )}
    </div>
  );
}
