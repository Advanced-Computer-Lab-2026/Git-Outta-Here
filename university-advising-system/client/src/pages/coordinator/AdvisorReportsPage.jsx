// Requirement 160: the Coordinator views the problem reports students sent about their advisor.
// A row opens the Report Details page. `embedded`: table only (no filter bar), for use inside another page.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Table from '../../components/common/Table/Table';
import FilterDrawer, { FilterTrigger } from '../../components/common/FilterDrawer/FilterDrawer';
import StatusText from '../../components/common/StatusText/StatusText';
import { useSessionState } from '../../hooks/useSessionState';
import advisorFeedbackService, {
  formatDate, errorMessage,
} from '../../services/advisorFeedbackService';
import '../../styles/components/advisor-feedback.css';

const REVIEW_OPTIONS = [
  { value: 'false', label: 'Not reviewed' },
  { value: 'true', label: 'Reviewed' },
];

export default function AdvisorReportsPage({ service = advisorFeedbackService, embedded = false }) {
  const navigate = useNavigate();

  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useSessionState('/coordinator/advisor-reports:search', '');
  const [reviewed, setReviewed] = useSessionState('/coordinator/advisor-reports:reviewed', '');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [draft, setDraft] = useState({ reviewed: [] });

  const load = useCallback(() => service.listReports()
    .then((list) => { setRows(list); setError(''); })
    .catch((err) => setError(errorMessage(err, 'Could not load the reports.'))), [service]);

  useEffect(() => { load(); }, [load]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (rows || []).filter((r) => (embedded || !reviewed || String(r.reviewed) === reviewed)
      && (embedded || !q || [r.advisor?.name, r.student?.name, r.student?.studentId, r.description].filter(Boolean).join(' ').toLowerCase().includes(q)));
  }, [rows, search, reviewed, embedded]);

  // Same columns style as the Slot change requests table.
  const columns = [
    { key: 'student', width: '34%', title: 'Student', nowrap: true, render: (v) => <span title={v?.studentId}>{v?.name || '—'}</span> },
    { key: 'advisor', width: '30%', title: 'Advisor', nowrap: true, render: (v) => v?.name || '—' },
    { key: 'createdAt', width: '18%', title: 'Date', nowrap: true, render: (v) => formatDate(v) },
    { key: 'reviewed', width: '18%', title: 'Status', nowrap: true, render: (v) => (v
      ? <StatusText tone="muted">Reviewed</StatusText>
      : <StatusText tone="pending">Not reviewed</StatusText>) },
  ];

  const hasFilters = !embedded && Boolean(search || reviewed);

  return (
    <div className={embedded ? undefined : 'af-page'}>
      {!embedded && (<>
      <section className="filter-bar" aria-label="Report filters">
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
      {rows && (
        <Table
          columns={columns}
          data={visible}
          rowTitle={(r) => `Open the report from ${r.student?.name || 'this student'}`}
          onRowClick={(r) => navigate(`/coordinator/advisor-reports/${r.id}`)}
          emptyMessage={hasFilters
            ? 'No reports match these filters. Clear them to see all reports.'
            : 'No reports yet. Students send them from their Advisor Feedback page.'}
        />
      )}
    </div>
  );
}
