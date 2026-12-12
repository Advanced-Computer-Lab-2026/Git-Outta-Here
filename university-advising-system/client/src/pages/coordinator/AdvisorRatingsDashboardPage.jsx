// Requirements 157 (ratings), 158 (advisor measures) and 159 (Needs attention flags).
// One component, four pages:
//   mode "overview" (/coordinator/advisor-ratings): term figures, then the trend graph and a Go to card with counts.
//   mode "ratings"  (/coordinator/advisor-ratings/by-advisor): search, filter drawer, the ratings table.
//   mode "workload" (/coordinator/advisor-ratings/workload): search, filter drawer, the workload table.
//   mode "history"  (/coordinator/advisor-ratings/history): every advisor with their status; the only way into an advisor's history.
// Ratings and Workload are view-only tables; only the Advisor history rows open a page.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Table from '../../components/common/Table/Table';
import { GoArrow } from '../administrator/DashboardHero';
import Dropdown from '../../components/common/Dropdown/Dropdown';
import FilterDrawer, { FilterTrigger } from '../../components/common/FilterDrawer/FilterDrawer';
import StatusText from '../../components/common/StatusText/StatusText';
import { useSessionState } from '../../hooks/useSessionState';
import advisorFeedbackService, { CRITERIA, formatDate, errorMessage } from '../../services/advisorFeedbackService';
import '../../styles/components/advisor-feedback.css';

const fmt = (v) => (v === null || v === undefined ? '—' : Number(v).toFixed(1));

const STATUS_OPTIONS = [
  { value: 'attention', label: 'Needs attention' },
  { value: 'ok', label: 'OK' },
];

// Academic year: Winter Y, Spring Y+1, Summer Y+1 (starting year Y). Used to put terms in date order.
const SEASON_ORDER = { Winter: 0, Fall: 0, Autumn: 0, Spring: 1, Summer: 2 };
function academicYear(termName = '') {
  const m = /^(\w+)\s+(\d{4})$/.exec(termName.trim());
  if (!m) return null;
  const year = Number(m[2]);
  return (SEASON_ORDER[m[1]] ?? 0) === 0 ? year : year - 1;
}

function TrendChart({ trend, advisorId, advisorName }) {
  // Draw at the box's real width and height, so the graph fills the rest of the card at any screen size
  // (the card is as tall as the link card beside it; at least 260px when the cards stack).
  const boxRef = useRef(null);
  const [boxW, setBoxW] = useState(680);
  const [boxH, setBoxH] = useState(260);
  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([entry]) => {
      setBoxW(Math.max(320, Math.round(entry.contentRect.width)));
      setBoxH(Math.max(260, Math.round(entry.contentRect.height)));
    });
    ro.observe(el);
    return () => ro.disconnect();
    // Re-attach once the graph appears (the first render may be the "No rated terms" line, with no box).
  }, [trend.length > 0]);
  if (!trend.length) return <p className="af-empty">No rated terms yet.</p>;
  // Grouped bars per term: the chosen advisor (gold) next to all advisors (light). With only a few terms,
  // bars read better than a two-point line. Values sit on top of each bar.
  const W = boxW; const H = boxH; const L = 28; const R = 8; const T = 28; const B = 40;
  const plotW = W - L - R; const plotH = H - T - B;
  const slot = plotW / trend.length;
  const bars = advisorId ? 2 : 1;
  const barW = Math.min(56, (slot * 0.6) / bars);
  const y = (v) => T + ((5 - v) * plotH) / 5;
  const bar = (v, cx, cls, label) => (v === null || v === undefined ? (
    <text className="af-chart__none" x={cx} y={y(0) - 8} textAnchor="middle">No data</text>
  ) : (
    <g>
      <rect className={cls} x={cx - barW / 2} y={y(v)} width={barW} height={y(0) - y(v)} rx="4"><title>{label}</title></rect>
      <text className="af-chart__value" x={cx} y={y(v) - 8} textAnchor="middle">{fmt(v)}</text>
    </g>
  ));
  return (
    <>
      <div ref={boxRef} className="af-chart-box">
      <svg className="af-chart" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Overall average rating per term">
        {[0, 1, 2, 3, 4, 5].map((v) => (
          <g key={v}>
            <line className="af-chart__grid" x1={L} x2={W - R} y1={y(v)} y2={y(v)} />
            <text className="af-chart__axis" x={L - 10} y={y(v) + 4} textAnchor="end">{v}</text>
          </g>
        ))}
        {trend.map((t, i) => {
          const mid = L + slot * i + slot / 2;
          const adv = advisorId ? (t.advisors[advisorId] ?? null) : undefined;
          return (
            <g key={t.term}>
              {advisorId && bar(adv, mid - barW / 2 - 4, 'af-chart__bar', `${advisorName}, ${t.term}: ${fmt(adv)}`)}
              {bar(t.allAdvisor, advisorId ? mid + barW / 2 + 4 : mid, 'af-chart__bar af-chart__bar--all', `All advisors, ${t.term}: ${fmt(t.allAdvisor)}`)}
              <text className="af-chart__term" x={mid} y={H - 12} textAnchor="middle">{t.term}</text>
            </g>
          );
        })}
      </svg>
      </div>
      <div className="af-legend af-legend--bars">
        {advisorId && <span>{advisorName}</span>}
        <span className="is-all">All advisors</span>
      </div>
    </>
  );
}

const ArrowIcon = () => <GoArrow />;

// Term results kept for this browser tab. The default (current) term is stored under '' and under its name.
const cache = new Map();
const pending = new Map();
function fetchTerm(service, term) {
  const key = term || '';
  if (cache.has(key)) return Promise.resolve(cache.get(key));
  if (!pending.has(key)) {
    pending.set(key, service.getDashboard(term ? { term } : {})
      .then((res) => {
        cache.set(key, res);
        if (!term && res.term?.name) cache.set(res.term.name, res);
        return res;
      })
      .finally(() => pending.delete(key)));
  }
  return pending.get(key);
}

export default function AdvisorRatingsDashboardPage({ service = advisorFeedbackService, mode = 'overview' }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const isOverview = mode === 'overview';
  const [term, setTerm] = useSessionState('/coordinator/advisor-ratings:term', '');
  const [search, setSearch] = useSessionState('/coordinator/advisor-ratings:search', '');
  const [status, setStatus] = useSessionState('/coordinator/advisor-ratings:status', '', params.get('status') || undefined);
  // A link such as Needs attention (?status=attention) sets the filter, also when this page is already mounted
  // (the overview and table routes share this component, so React keeps it instead of remounting).
  const statusParam = params.get('status');
  useEffect(() => { if (statusParam) setStatus(statusParam); }, [statusParam]); // eslint-disable-line react-hooks/exhaustive-deps
  const [compare, setCompare] = useSessionState('/coordinator/advisor-ratings:compare', '');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [draft, setDraft] = useState({ term: [], status: [] });
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  // Each term is loaded once and kept in memory (cache), and the other terms load in the background after the
  // first answer, so switching terms is instant. Only the latest choice may update the page: an older request
  // finishing later must not overwrite it.
  useEffect(() => {
    let current = true;
    const key = term || '';
    if (cache.has(key)) setData(cache.get(key));
    fetchTerm(service, term)
      .then((res) => {
        if (!current) return;
        setData(res);
        setError('');
        (res.terms || []).forEach((t) => { if (t.name !== res.term?.name) fetchTerm(service, t.name).catch(() => {}); });
      })
      .catch((err) => { if (current) setError(errorMessage(err, 'Could not load the advisor ratings.')); });
    return () => { current = false; };
  }, [service, term]);

  const currentTerm = data?.term?.name || '';
  const q = isOverview ? '' : search.trim().toLowerCase();

  const advisors = useMemo(() => {
    if (!data) return [];
    return data.advisors
      .map((a) => ({ ...a, id: a.advisorId }))
      .filter((a) => (!q || a.name.toLowerCase().includes(q))
        && (mode !== 'history' || !status || (status === 'attention' ? a.flags.length > 0 : a.flags.length === 0)))
      // Needs attention first, then by name
      .sort((a, b) => (b.flags.length > 0) - (a.flags.length > 0) || a.name.localeCompare(b.name));
  }, [data, q, status, isOverview]);

  const statusCell = (row) => {
    if (row.isAll) return '';
    if (!row.flags.length) return <StatusText tone="active">OK</StatusText>;
    return (
      <span title={row.flags.map((f) => f.label).join(', ')}>
        <StatusText tone="danger">Needs attention</StatusText>
      </span>
    );
  };

  const ratingCell = (key) => (_, row) => {
    if (row.isAll) return <strong className="af-num">{fmt(key === 'overall' ? row.allAdvisor.overall : row.allAdvisor.criteria[key])}</strong>;
    if (!row.ratings.enough) {
      return key === 'overall'
        ? <span className="af-muted" title="Fewer than 3 ratings, so not averaged">—</span>
        : <span className="af-muted">—</span>;
    }
    return <span className="af-num">{fmt(key === 'overall' ? row.ratings.overall : row.ratings.criteria[key])}</span>;
  };

  const ratingColumns = [
    { key: 'name', width: '22%', title: 'Advisor', nowrap: true, render: (v, row) => (row.isAll ? <strong className="af-total-name">{v}</strong> : v) },
    { key: 'count', width: '10%', title: 'Ratings', nowrap: true, render: (_, row) => (row.isAll
      ? <strong className="af-num" title="Ratings from advisors with 3 or more, the ones in this average">{countedRatings}</strong>
      : <span className="af-num" title={row.ratings.enough ? undefined : 'Fewer than 3 ratings, so not averaged'}>{row.ratings.count}</span>) },
    { key: 'overall', width: '12%', title: 'Overall', render: ratingCell('overall') },
    ...CRITERIA.map((c) => ({ key: c.key, width: '13%', title: c.key === 'responsiveness' ? 'Response' : c.label, nowrap: true, render: ratingCell(c.key) })),
  ];

  // Workload (req. 163): the last row is the all-advisor average, like Ratings By Advisor, so each value can be compared
  // with it. Values are not colored here; the Needs attention reasons are on Advisor History.
  const measureCell = (key, hint) => (_, row) => {
    if (row.isAll) return <strong className="af-num">{fmt(row.allAdvisor[key])}</strong>;
    return <span className="af-num" title={hint?.(row)}>{fmt(row.measures[key])}</span>;
  };
  const workloadColumns = [
    { key: 'name', width: '24%', title: 'Advisor', nowrap: true, render: (v, row) => (row.isAll ? <strong className="af-total-name">{v}</strong> : v) },
    { key: 'students', width: '19%', title: 'Students', nowrap: true, render: (_, row) => (row.isAll
      ? <strong className="af-num" title="Students assigned across all advisors">{totalStudents}</strong>
      : <span className="af-num">{row.measures.assignedStudents}</span>) },
    { key: 'days', width: '19%', title: 'Days to send', nowrap: true, render: measureCell('avgDaysToReview') },
    { key: 'changes', width: '19%', title: 'Slot changes', nowrap: true, render: measureCell('slotChangesPerStudent', () => 'Slot change requests per student') },
    { key: 'reopened', width: '19%', title: 'Reopened', nowrap: true, render: measureCell('reopenedPerStudent', (row) => `Schedules reopened per student (${row.measures.reopened} in total)`) },
  ];

  // Advisor history list: the status lives here (moved out of Ratings and Workload), with the reasons spelled out.
  // Each count opens the history on that tab; the rest of the row opens it on Needs attention.
  const openTab = (row, tab) => navigate(`/coordinator/advisor-ratings/${row.advisorId}?tab=${tab}`);
  const countLink = (row, tab, n, text) => (n
    ? <button type="button" className="af-count-link" onClick={(e) => { e.stopPropagation(); openTab(row, tab); }}>{text}</button>
    : <span className="af-muted">0</span>);
  const historyColumns = [
    { key: 'name', width: '28%', title: 'Advisor', nowrap: true },
    { key: 'reports', width: '24%', title: 'Reports', nowrap: true, render: (_, row) => countLink(row, 'REPORT', row.history?.reports, String(row.history?.reports)) },
    { key: 'meetings', width: '24%', title: 'Meetings', nowrap: true, render: (_, row) => countLink(row, 'MEETING', row.history?.meetings, String(row.history?.meetings)) },
    { key: 'flags', width: '24%', title: 'Status', nowrap: true, render: (_, row) => statusCell(row) },
  ];

  // Overview figures (whole term).
  const all = data?.advisors || [];
  const attention = all.filter((a) => a.flags.length > 0).length;
  const totalRatings = all.reduce((n, a) => n + (a.ratings?.count || 0), 0);
  // Totals for the All advisors average rows: only ratings that count toward the average (advisors with 3 or more).
  const countedRatings = all.reduce((n, a) => n + (a.ratings?.enough ? a.ratings.count : 0), 0);
  const totalStudents = all.reduce((n, a) => n + (a.measures?.assignedStudents || 0), 0);

  // Rating comments for the chosen term, anonymous (the student is never sent by the server).
  const comments = (data?.comments || []).map((c) => ({ ...c, id: c.id }))
    .filter((c) => !q || (c.advisorName || '').toLowerCase().includes(q));
  const commentColumns = [
    { key: 'advisorName', width: '24%', title: 'Advisor', nowrap: true },
    { key: 'createdAt', width: '16%', title: 'Date', nowrap: true, render: (v) => formatDate(v) },
    { key: 'comment', width: '60%', title: 'Comment', render: (v) => <span className="af-list__text">{v}</span> },
  ];

  const ratingRows = data && !q
    ? [...advisors, { id: '__all', isAll: true, name: 'All advisors average', allAdvisor: data.allAdvisor }]
    : advisors;
  const workloadRows = data && !q
    ? [...advisors, { id: '__all', isAll: true, name: 'All advisors average', allAdvisor: data.allAdvisor }]
    : advisors;


  // Status only applies to the Advisor history list.
  const useStatus = mode === 'history';
  const hasFilters = Boolean(search || (useStatus && status) || term);
  const termOptions = (data?.terms || []).map((t) => ({ value: t.name, label: t.name }));
  const advisorOptions = (data?.advisors || []).map((a) => ({ value: a.advisorId, label: a.name }));
  // The graph shows only the chosen term and the term before it (terms in date order: academic year, then
  // Winter, Spring, Summer).
  const termOrder = (name) => (academicYear(name) ?? 0) * 10 + (SEASON_ORDER[(name || '').split(' ')[0]] ?? 0);
  const shownTrend = useMemo(() => {
    if (!data) return [];
    const byTerm = new Map(data.trend.map((t) => [t.term, t]));
    const ordered = (data.terms || []).map((t) => t.name).sort((x, y) => termOrder(x) - termOrder(y));
    const i = ordered.indexOf(currentTerm);
    const names = i < 0 ? ordered.slice(-2) : ordered.slice(Math.max(0, i - 1), i + 1);
    return names.map((n) => byTerm.get(n) || { term: n, allAdvisor: null, advisors: {} });
  }, [data, currentTerm]);
  const compareName = advisorOptions.find((a) => a.value === compare)?.label || '';
  const openRow = (row) => navigate(`/coordinator/advisor-ratings/${row.advisorId}`);

  return (
    <div className="af-page">
      {/* What the numbers are: a short note at the top of the page, above the search. */}
      {mode === 'ratings' && (
        <p className="af-table-note">
          <strong>Every score is an average out of 5. An advisor needs 3 or more ratings to get an average.</strong> With fewer,
          the scores show a dash and the advisor is not counted in the All advisors average.
        </p>
      )}
      {!isOverview && (<>
      <section className="filter-bar" aria-label="Rating filters">
        <div className="filter-bar__field filter-bar__field--grow">
          <label htmlFor="af-ratings-search">Search</label>
          <input id="af-ratings-search" type="search" placeholder="Advisor name" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="filter-bar__actions">
          <FilterTrigger
            count={(term ? 1 : 0) + (useStatus && status ? 1 : 0)}
            onClick={() => { setDraft({ term: [term || currentTerm].filter(Boolean), status: status ? [status] : [] }); setDrawerOpen(true); }}
          />
        </div>
      </section>

      <FilterDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        groups={[
          { key: 'term', label: 'Term', options: termOptions },
          ...(!useStatus ? [] : [{ key: 'status', label: 'Status', options: STATUS_OPTIONS }]),
        ]}
        selected={draft}
        onToggle={(key, value) => setDraft((d) => ({ ...d, [key]: d[key].includes(value) ? [] : [value] }))}
        onApply={() => {
          const nextTerm = draft.term[0] || '';
          setTerm(nextTerm === currentTerm && !term ? '' : nextTerm);
          if (useStatus) setStatus(draft.status[0] || '');
          setDrawerOpen(false);
        }}
        onClear={() => setDraft({ term: [], status: [] })}
        canApply={(draft.term[0] || '') !== (term || currentTerm) || (useStatus && (draft.status[0] || '') !== status)}
      />

      {hasFilters && (
        <div className="active-filters" aria-label="Active filters">
          {search && <span className="active-filters__chip">Search: {search}<button type="button" aria-label="Remove search" onClick={() => setSearch('')}>×</button></span>}
          {term && <span className="active-filters__chip">Term: {term}<button type="button" aria-label="Remove term filter" onClick={() => setTerm('')}>×</button></span>}
          {useStatus && status && <span className="active-filters__chip">Status: {STATUS_OPTIONS.find((o) => o.value === status)?.label}<button type="button" aria-label="Remove status filter" onClick={() => setStatus('')}>×</button></span>}
          <button type="button" className="active-filters__clear" onClick={() => { setSearch(''); setTerm(''); setStatus(''); }}>Clear All</button>
        </div>
      )}
      </>)}

      {error && <p className="af-error" role="alert">{error}</p>}
      {!data && !error && <p className="af-empty">Loading…</p>}

      {data && (
        <>
          {mode === 'ratings' && (
            <Table
              columns={ratingColumns}
              data={ratingRows}
              rowClassName={(row) => (row.isAll ? 'af-total-row' : '')}
              emptyMessage={hasFilters ? 'No advisors match these filters.' : 'No active advisors.'}
            />
          )}

          {mode === 'comments' && (
            <Table
              columns={commentColumns}
              data={comments}
              emptyMessage={hasFilters ? 'No comments match these filters.' : `No rating comments for ${currentTerm || 'this term'} yet.`}
            />
          )}

          {mode === 'workload' && (
            <Table
              columns={workloadColumns}
              data={workloadRows}
              emptyMessage={hasFilters ? 'No advisors match these filters.' : 'No active advisors.'}
            />
          )}

          {mode === 'history' && (
            <Table
              columns={historyColumns}
              data={advisors}
              rowTitle={(row) => `Open ${row.name}'s history`}
              onRowClick={(row) => openTab(row, 'FLAG')}
              emptyMessage={hasFilters ? 'No advisors match these filters.' : 'No active advisors.'}
            />
          )}

          {isOverview && (
            <>
            {/* Card 1: the term figures, with the term picker (same head layout as the dashboard panels). */}
            <section className="af-card">
              <div className="af-card__head">
                <div>
                  <h2 className="af-card__title">Advisor Ratings Overview</h2>
                  <p className="af-card__sub">Averages count advisors with 3 or more ratings.</p>
                </div>
                <div className="af-trend-pick">
                  <Dropdown id="af-term" ariaLabel="Choose the term" placeholder="Term" options={termOptions} value={term || currentTerm} onChange={(v) => setTerm(v === currentTerm && !term ? '' : (v || ''))} noun="terms" />
                </div>
              </div>
              <dl className="af-stats">
                <div><dt>Overall average</dt><dd>{fmt(data.allAdvisor?.overall)}</dd></div>
                <div><dt>Ratings received</dt><dd>{totalRatings}</dd></div>
                <div><dt>Advisors</dt><dd>{all.length}</dd></div>
                <div><dt>Need attention</dt><dd className={attention ? 'is-danger' : undefined}>{attention}</dd></div>
              </dl>
            </section>

            {/* Card 2 (wide) and card 3 (narrow) side by side, like the Coordinator dashboard panels. */}
            <div className="af-grid af-grid--main">
              <section className="af-card af-chart-card">
                <div className="af-card__head">
                  <div>
                    <h2 className="af-card__title">
                      {compare && compareName ? `${compareName} Compared With All Advisors` : 'All Advisors, Overall Average'}
                    </h2>
                    <p className="af-card__sub">Selected term and the term before it.</p>
                  </div>
                  <div className="af-trend-pick">
                    <Dropdown id="af-compare" ariaLabel="Compare with advisor" placeholder="Compare With Advisor" options={advisorOptions} value={compare} onChange={setCompare} clearable noun="advisors" />
                  </div>
                </div>
                <TrendChart trend={shownTrend} advisorId={compare} advisorName={compareName} />
              </section>

              <section className="af-card">
                <div className="af-card__head">
                  <div>
                    <h2 className="af-card__title">Advisor Feedback</h2>
                    <p className="af-card__sub">Open a section to see its full table.</p>
                  </div>
                </div>
                <ul className="af-golist af-golist--one">
                  <li><Link to="/coordinator/advisor-ratings/by-advisor" className="af-go"><span title="Averages for each advisor">Ratings By Advisor</span><ArrowIcon /></Link></li>
                  <li><Link to="/coordinator/advisor-ratings/workload" className="af-go"><span title="Students, days to send, reopened">Workload</span><ArrowIcon /></Link></li>
                  <li><Link to="/coordinator/advisor-reports" className="af-go"><span title="Problems students reported about their advisor">Reports</span><ArrowIcon /></Link></li>
                  <li><Link to="/coordinator/advisor-ratings/comments" className="af-go"><span title="Anonymous comments left with ratings">Comments</span><ArrowIcon /></Link></li>
                  <li><Link to="/coordinator/advisor-ratings/history" className="af-go"><span title="Each advisor's flags, reports and meetings">Advisor History</span><ArrowIcon /></Link></li>
                </ul>
              </section>
            </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
