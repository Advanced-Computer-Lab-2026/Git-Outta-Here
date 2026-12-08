// Requirement 155: the Coordinator views advisor feedback and problem reports.
// Reports (n) and Feedback (n) chips, like the meetings pages, each showing its own table. A row opens the details page.
// `embedded`: table only (no filter bar), for use inside another page.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../../context/ToastContext';
import Table from '../../components/common/Table/Table';
import { goColumn } from '../../components/coordinator/goColumn';
import FilterDrawer, { FilterTrigger } from '../../components/common/FilterDrawer/FilterDrawer';
import StatusText from '../../components/common/StatusText/StatusText';
import { useSessionState } from '../../hooks/useSessionState';
import advisorFeedbackService, {
  formatDate, errorMessage,
} from '../../services/advisorFeedbackService';
import '../../styles/components/advisor-feedback.css';

const TABS = [
  { key: 'PROBLEM', label: 'Reports' },
  { key: 'POSITIVE', label: 'Feedback' },
];
const REVIEW_OPTIONS = [
  { value: 'false', label: 'Not reviewed' },
  { value: 'true', label: 'Reviewed' },
];

// Flag toggle in the Flag column: filled red flag when flagged, faint grey outline when not.
const FlagButton = ({ on, onToggle }) => (
  <button
    type="button"
    className={on ? 'icon-btn af-flag-mark is-on' : 'icon-btn af-flag-mark'}
    aria-pressed={on}
    aria-label={on ? 'Remove flag' : 'Flag'}
    title={on ? 'Remove flag' : 'Flag'}
    onClick={(e) => { e.stopPropagation(); onToggle(); }}
  >
    <svg width="18" height="18" viewBox="0 0 24 24" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 21V4" /><path d="M5 4h11l-2 4 2 4H5" />
    </svg>
  </button>
);

export default function AdvisorFeedbackListPage({ service = advisorFeedbackService, kind, embedded = false }) {
  const navigate = useNavigate();
  const { showSuccess, showError } = useToast();

  // Optimistic: the icon changes at once; it flips back only if the save fails.
  const toggleFlag = async (row) => {
    const next = !row.flagged;
    const set = (value) => setRows((list) => list.map((r) => (r.id === row.id ? { ...r, flagged: value } : r)));
    set(next);
    try {
      await service.setFlagged(row.id, next);
      showSuccess(next ? 'Flagged.' : 'Flag removed.');
    } catch (err) {
      set(!next);
      showError(errorMessage(err, 'Could not change the flag.'));
    }
  };
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [savedTab, setTab] = useSessionState('/coordinator/advisor-feedback:tab', 'PROBLEM');
  const tab = kind || savedTab;
  const [search, setSearch] = useSessionState('/coordinator/advisor-feedback:search', '');
  const [reviewed, setReviewed] = useSessionState('/coordinator/advisor-feedback:reviewed', '');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [draft, setDraft] = useState({ reviewed: [] });

  const load = useCallback(() => service.listFeedback()
    .then((list) => { setRows(list); setError(''); })
    .catch((err) => setError(errorMessage(err, 'Could not load the feedback.'))), [service]);

  useEffect(() => { load(); }, [load]);

  const isReports = tab === 'PROBLEM';

  const matches = (r) => {
    const q = search.trim().toLowerCase();
    return (!reviewed || String(r.reviewed) === reviewed)
      && (!q || [r.advisor?.name, r.student?.name, r.student?.studentId, r.description].filter(Boolean).join(' ').toLowerCase().includes(q));
  };
  const counts = {
    PROBLEM: (rows || []).filter((r) => r.kind === 'PROBLEM' && matches(r)).length,
    POSITIVE: (rows || []).filter((r) => r.kind !== 'PROBLEM' && matches(r)).length,
  };

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (rows || []).filter((r) => (isReports ? r.kind === 'PROBLEM' : r.kind !== 'PROBLEM')
      && (embedded || !reviewed || String(r.reviewed) === reviewed)
      && (embedded || !q || [r.advisor?.name, r.student?.name, r.student?.studentId, r.description].filter(Boolean).join(' ').toLowerCase().includes(q)));
  }, [rows, search, reviewed, isReports, embedded]);

  // Same columns style as the Slot change requests table. Fixed widths so the Reports and Feedback tables line up.
  const columns = [
    { key: 'student', width: '30%', title: 'Student', nowrap: true, render: (v) => <span title={v?.studentId}>{v?.name || '—'}</span> },
    { key: 'advisor', width: '28%', title: 'Advisor', nowrap: true, render: (v) => v?.name || '—' },
    { key: 'createdAt', width: '16%', title: 'Date', nowrap: true, render: (v) => formatDate(v) },
    { key: 'reviewed', width: '16%', title: 'Status', nowrap: true, render: (v) => (v
      ? <StatusText tone="muted">Reviewed</StatusText>
      : <StatusText tone="pending">Not reviewed</StatusText>) },
    { key: 'flagged', width: '10%', title: 'Flag', nowrap: true, render: (v, r) => <FlagButton on={v} onToggle={() => toggleFlag(r)} /> },
  ];

  const hasFilters = !embedded && Boolean(search || reviewed);
  const noun = isReports ? 'reports' : 'feedback';

  return (
    <div className={embedded ? undefined : 'af-page'}>
      {!embedded && (<>
      <section className="filter-bar" aria-label="Feedback filters">
        <div className="filter-bar__field filter-bar__field--grow">
          <label htmlFor="af-search">Search</label>
          <input id="af-search" type="search" placeholder="Advisor, student, student ID or text" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="filter-bar__actions">
          <FilterTrigger
            count={reviewed ? 1 : 0}
            onClick={() => { setDraft({ reviewed: reviewed ? [reviewed] : [] }); setDrawerOpen(true); }}
          />
        </div>
      </section>

      <FilterDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        groups={[{ key: 'reviewed', label: 'Status', options: REVIEW_OPTIONS }]}
        selected={draft}
        onToggle={(key, value) => setDraft((d) => ({ ...d, [key]: d[key].includes(value) ? [] : [value] }))}
        onApply={() => { setReviewed(draft.reviewed[0] || ''); setDrawerOpen(false); }}
        onClear={() => setDraft({ reviewed: [] })}
        canApply={(draft.reviewed[0] || '') !== reviewed}
      />

      {hasFilters && (
        <div className="active-filters" aria-label="Active filters">
          {search && <span className="active-filters__chip">Search: {search}<button type="button" aria-label="Remove search" onClick={() => setSearch('')}>×</button></span>}
          {reviewed && <span className="active-filters__chip">Status: {REVIEW_OPTIONS.find((o) => o.value === reviewed)?.label}<button type="button" aria-label="Remove status filter" onClick={() => setReviewed('')}>×</button></span>}
          <button type="button" className="active-filters__clear" onClick={() => { setSearch(''); setReviewed(''); }}>Clear All</button>
        </div>
      )}
      </>)}

      {error && <p className="af-error" role="alert">{error}</p>}
      {!rows && !error && <p className="af-empty">Loading…</p>}
      {rows && !kind && (
        <div className="af-chips" role="group" aria-label="Reports or feedback">
          {TABS.map((x) => (
            <button key={x.key} type="button" className={tab === x.key ? 'chip is-active' : 'chip'} aria-pressed={tab === x.key} onClick={() => setTab(x.key)}>
              {x.label} ({counts[x.key]})
            </button>
          ))}
        </div>
      )}
      {rows && (
        <Table
          columns={[...columns, goColumn()]}
          data={visible}
          rowTitle={(r) => `Open the ${isReports ? 'report' : 'feedback'} from ${r.student?.name || 'this student'}`}
          onRowClick={(r) => navigate(`/coordinator/advisor-feedback/${r.id}`)}
          emptyMessage={hasFilters
            ? `No ${noun} match these filters. Clear them to see all ${noun}.`
            : `No ${noun} yet. Students send it from their Advisor Feedback page.`}
        />
      )}
    </div>
  );
}
