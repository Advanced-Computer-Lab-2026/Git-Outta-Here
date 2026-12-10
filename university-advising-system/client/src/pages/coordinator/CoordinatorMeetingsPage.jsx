// Requirements 160, 161 and 165: the Coordinator's meetings. Record the outcome after a meeting.
// Same layout as the advisor's and student's meetings page: Upcoming / Past chips with counts, one table under them,
// one icon per action column, fixed column widths. Search plus a Status filter drawer like the Reports list.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Table from '../../components/common/Table/Table';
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
  const [dialog, setDialog] = useState(null); // { type: 'outcome', meeting }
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
      await service.recordOutcome(dialog.meeting.id, outcome);
      showSuccess('Outcome recorded.');
      setDialog(null);
      await load();
    } catch (err) {
      setDialogError(errorMessage(err, 'Could not update the meeting.'));
    } finally {
      setBusy(false);
    }
  };

  // Fixed widths: the shared columns are 68%, and Past adds Result (14%) and Record outcome (18%) to make 100%,
  // so there is no sideways scroll. Upcoming adds Status (32%).
  const shared = [
    { key: 'participant', width: '22%', title: 'With', nowrap: true, render: (v, m) => (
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
    { key: 'status', width: '32%', title: 'Status', nowrap: true, render: (v) => (
      <StatusText tone={MEETING_STATUS[v]?.tone || 'muted'}>{MEETING_STATUS[v]?.label || v}</StatusText>
    ) },
  ];

  const pastColumns = [
    ...shared,
    ...(anyResult ? [{ key: 'result', width: '14%', title: 'Result', nowrap: true, render: (_, m) => resultWord(m) }] : []),
    ...(anyToRecord ? [{ key: 'record', width: '18%', title: 'Outcome', render: (_, m) => iconCell(m.status === 'CONFIRMED', 'Record outcome', <NoteIcon />, () => open('outcome', m)) }] : []),
  ];

  const openMeeting = (m) => navigate(`/coordinator/meetings/${m.advisor?.id}/${m.id}`);

  const hasFilters = Boolean(search || status);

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
              emptyMessage={hasFilters ? 'No upcoming meetings match these filters.' : 'No upcoming meetings. Schedule one from a report or an advisor history.'}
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
          title="Record The Outcome"
          description={`Meeting with ${dialog.meeting.participant?.name || 'the participant'} on ${formatDateTime(dialog.meeting.scheduledAt)}.`}
          confirmLabel="Save Outcome"
          busy={busy}
          error={dialogError}
          confirmDisabled={!outcome.trim()}
          showClose
          onCancel={() => setDialog(null)}
          onConfirm={confirm}
        >
          <div className="confirm-dialog__field af-field">
            <label htmlFor="af-outcome">Outcome</label>
            <textarea id="af-outcome" maxLength={2000} value={outcome} onChange={(e) => setOutcome(e.target.value)} placeholder="For example: agreed to reply to students within two working days." />
          </div>
        </ConfirmDialog>
      )}
    </div>
  );
}
