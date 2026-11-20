import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { graduationService } from '../../services/graduationService';
import { STATUS_META, advisorName, displayStatus, formatDate, isReturned, planSummary, studentName } from '../../utils/graduationFormat';
import PlanDetailsDrawer from './PlanDetailsDrawer';
import './graduationPlans.css';

const PAGE_SIZE = 20;
const COORDINATOR_TABS = [
  { key: 'ALL', label: 'All' },
  { key: 'SUBMITTED', label: 'Submitted' },
  { key: 'ACCEPTED', label: 'Accepted' },
  { key: 'REJECTED', label: 'Rejected' }
];
const ADVISOR_TABS = [
  { key: 'ALL', label: 'All' },
  { key: 'DRAFT', label: 'Draft' },
  { key: 'SUBMITTED', label: 'Submitted' },
  { key: 'ACCEPTED', label: 'Accepted' },
  { key: 'REJECTED', label: 'Rejected' }
];

/**
 * Submitted graduation plans (Req. 110 / 111 / 112).
 *  role="COORDINATOR": every submitted plan, searchable by student ID or Advisor name / GUC email, filterable by
 *                      status, Advisor and submission date. Private drafts are never listed.
 *  role="ADVISOR":     the plans this Advisor created and submitted (including their private drafts),
 *                      with status tabs, date filter and search.
 */
export default function SubmittedPlansView({ role = 'COORDINATOR', title, subtitle, embedded = false, refreshSignal = 0 }) {
  const isCoordinator = role === 'COORDINATOR';
  const tabs = isCoordinator ? COORDINATOR_TABS : ADVISOR_TABS;
  const listId = useId();

  const [searchInput, setSearchInput] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('ALL');
  const [advisorId, setAdvisorId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);

  const [result, setResult] = useState(null);
  const [advisorOptions, setAdvisorOptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [notice, setNotice] = useState(null);

  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const filterWrapRef = useRef(null);
  const lastTrigger = useRef(null);

  const dateError = from && to && from > to ? 'The start date must not be after the end date.' : null;

  // Search as you type, after a short pause
  useEffect(() => {
    const timer = setTimeout(() => {
      setQ((current) => {
        const next = searchInput.trim();
        if (current !== next) setPage(1);
        return next;
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (dateError) return undefined;
    const controller = new AbortController();
    const params = { page, limit: PAGE_SIZE };
    if (!isCoordinator) params.includeDrafts = true;
    if (q) params.q = q;
    if (status !== 'ALL') params.status = status;
    if (advisorId) params.advisorId = advisorId;
    if (from) params.from = from;
    if (to) params.to = to;

    setLoading(true);
    setError(null);
    graduationService
      .getSubmittedPlans(params, controller.signal)
      .then((data) => {
        setResult(data);
        if (Array.isArray(data?.advisors) && data.advisors.length) setAdvisorOptions(data.advisors);
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.code === 'ERR_CANCELED') return;
        setError(
          err?.response?.status && err.response.status < 500
            ? err.response?.data?.message || 'The plans could not be loaded.'
            : "Couldn't load the graduation plans. Check your connection and try again."
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [q, status, advisorId, from, to, page, reloadKey, refreshSignal, dateError]);

  // Close the filter panel with Esc or a click outside it
  useEffect(() => {
    if (!filtersOpen) return undefined;
    const onKey = (e) => e.key === 'Escape' && setFiltersOpen(false);
    const onDown = (e) => {
      if (filterWrapRef.current && !filterWrapRef.current.contains(e.target)) setFiltersOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
    };
  }, [filtersOpen]);

  const resetPage = (fn) => (value) => {
    fn(value);
    setPage(1);
  };
  const changeStatus = resetPage(setStatus);
  const changeAdvisor = resetPage(setAdvisorId);
  const changeFrom = resetPage(setFrom);
  const changeTo = resetPage(setTo);

  const panelFilterCount = (advisorId ? 1 : 0) + (from ? 1 : 0) + (to ? 1 : 0);
  const hasActiveFilters = Boolean(q || status !== 'ALL' || panelFilterCount);

  const clearAll = () => {
    setSearchInput('');
    setQ('');
    setStatus('ALL');
    setAdvisorId('');
    setFrom('');
    setTo('');
    setPage(1);
  };

  const openPlan = useCallback((plan, trigger) => {
    lastTrigger.current = trigger || null;
    setSelected(plan);
  }, []);

  const closePlan = useCallback(() => {
    setSelected(null);
    lastTrigger.current?.focus?.();
  }, []);

  const items = result?.items || [];
  const counts = result?.counts;
  const total = result?.total ?? 0;
  const totalPages = result?.totalPages ?? 1;
  const firstShown = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const lastShown = Math.min(page * PAGE_SIZE, total);
  const advisorLabel = advisorOptions.find((a) => a._id === advisorId)?.name || 'Selected advisor';
  const columns = isCoordinator ? 6 : 5;
  const firstLoad = loading && !result;

  const heading = title || (isCoordinator ? 'Graduation plans' : 'My submitted graduation plans');
  const intro =
    subtitle ||
    (isCoordinator
      ? 'Review the graduation plans advisors have submitted. Drafts stay private to the advisor who is still working on them.'
      : "The graduation plans you have submitted, and the Coordinator's decision on each.");

  return (
    <div className={`gp-page${embedded ? ' gp-page--embedded' : ''}`}>
      <header className="gp-header">
        {embedded ? (
          <>
            <h3 className="gp-section-title">{heading}</h3>
            <p className="gp-section-sub">{intro}</p>
          </>
        ) : (
          <>
            <h1 className="gp-title">{heading}</h1>
            <p className="gp-subtitle">{intro}</p>
          </>
        )}
      </header>

      {notice && (
        <div className="gp-notice" role="status">
          <span>{notice}</span>
          <button type="button" className="gp-btn" onClick={() => setNotice(null)}>
            Dismiss
          </button>
        </div>
      )}

      <div className="gp-tabs" role="tablist" aria-label="Plan status">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            className="gp-tab"
            aria-selected={status === tab.key}
            aria-controls={listId}
            onClick={() => changeStatus(tab.key)}
          >
            {tab.label}
            {counts ? ` (${counts[tab.key] ?? 0})` : ''}
          </button>
        ))}
      </div>

      <div className="gp-toolbar">
        <div className="gp-search">
          <input
            type="search"
            aria-label="Search graduation plans"
            placeholder={isCoordinator ? 'Search by student ID, advisor name or GUC email' : 'Search by student ID'}
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            autoComplete="off"
          />
          {searchInput && (
            <button
              type="button"
              className="gp-search-clear"
              onClick={() => {
                setSearchInput('');
              }}
            >
              Clear
            </button>
          )}
        </div>

        <div className="gp-filter-wrap" ref={filterWrapRef}>
          <button
            type="button"
            className="gp-btn"
            aria-expanded={filtersOpen}
            aria-haspopup="dialog"
            onClick={() => setFiltersOpen((open) => !open)}
          >
            Filters
            {panelFilterCount > 0 && <span className="gp-count">{panelFilterCount}</span>}
          </button>

          {filtersOpen && (
            <div className="gp-popover" role="dialog" aria-label="Filter graduation plans">
              <h2>Filter plans</h2>
              {isCoordinator && (
                <label className="gp-field">
                  <span>Advisor</span>
                  <select value={advisorId} onChange={(e) => changeAdvisor(e.target.value)}>
                    <option value="">All advisors</option>
                    {advisorOptions.map((a) => (
                      <option key={a._id} value={a._id}>
                        {a.name} ({a.count})
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <div className="gp-field-row">
                <label className="gp-field">
                  <span>Submitted from</span>
                  <input type="date" value={from} max={to || undefined} onChange={(e) => changeFrom(e.target.value)} />
                </label>
                <label className="gp-field">
                  <span>Submitted to</span>
                  <input type="date" value={to} min={from || undefined} onChange={(e) => changeTo(e.target.value)} />
                </label>
              </div>
              {dateError && <p className="gp-field-error" role="alert">{dateError}</p>}
              <div className="gp-popover-actions">
                <button
                  type="button"
                  className="gp-btn"
                  disabled={panelFilterCount === 0}
                  onClick={() => {
                    changeAdvisor('');
                    setFrom('');
                    setTo('');
                  }}
                >
                  Clear filters
                </button>
                <button type="button" className="gp-btn gp-btn--primary" onClick={() => setFiltersOpen(false)}>
                  Done
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {hasActiveFilters && (
        <div className="gp-active" aria-label="Active filters">
          {q && (
            <span className="gp-chip">
              Search: {q}
              <button type="button" aria-label="Remove search" onClick={() => { setSearchInput(''); setQ(''); setPage(1); }}>×</button>
            </span>
          )}
          {status !== 'ALL' && (
            <span className="gp-chip">
              Status: {STATUS_META[status]?.label}
              <button type="button" aria-label="Remove status filter" onClick={() => changeStatus('ALL')}>×</button>
            </span>
          )}
          {advisorId && (
            <span className="gp-chip">
              Advisor: {advisorLabel}
              <button type="button" aria-label="Remove advisor filter" onClick={() => changeAdvisor('')}>×</button>
            </span>
          )}
          {from && (
            <span className="gp-chip">
              From: {formatDate(`${from}T00:00:00Z`)}
              <button type="button" aria-label="Remove start date" onClick={() => changeFrom('')}>×</button>
            </span>
          )}
          {to && (
            <span className="gp-chip">
              To: {formatDate(`${to}T00:00:00Z`)}
              <button type="button" aria-label="Remove end date" onClick={() => changeTo('')}>×</button>
            </span>
          )}
          <button type="button" className="gp-link" onClick={clearAll}>Clear all</button>
        </div>
      )}

      {dateError && !filtersOpen && <p className="gp-field-error" role="alert">{dateError}</p>}

      {error && (
        <div className="gp-error" role="alert">
          <span>{error}</span>
          <button type="button" className="gp-btn" onClick={() => setReloadKey((n) => n + 1)}>Try again</button>
        </div>
      )}

      <div className="gp-summary">
        <span role="status" aria-live="polite">
          {result && !error ? (total === 0 ? 'No plans' : `Showing ${firstShown}–${lastShown} of ${total} ${total === 1 ? 'plan' : 'plans'}`) : ' '}
        </span>
        <span>Newest first</span>
      </div>

      <div className="gp-card" id={listId} role="tabpanel" aria-busy={loading}>
        {!error && !firstLoad && items.length === 0 ? (
          <div className="gp-empty">
            {hasActiveFilters ? (
              <>
                <h2>No plans match</h2>
                <p>Nothing matches this search and these filters. Try a different student ID or widen the dates.</p>
                <button type="button" className="gp-btn gp-btn--primary" onClick={clearAll}>Clear search and filters</button>
              </>
            ) : isCoordinator ? (
              <>
                <h2>No plans have been submitted yet</h2>
                <p>When an advisor submits a graduation plan it appears here. Drafts stay private to the advisor who is working on them.</p>
              </>
            ) : (
              <>
                <h2>You haven&apos;t created or submitted a graduation plan yet</h2>
                <p>Plans you create, submit, and the Coordinator&apos;s decision on them, appear here.</p>
              </>
            )}
          </div>
        ) : (
          <table className="gp-table">
            <thead>
              <tr>
                <th scope="col">Student</th>
                {isCoordinator && <th scope="col">Advisor</th>}
                <th scope="col">Plan</th>
                <th scope="col" className="gp-col-date">{isCoordinator ? 'Submitted' : 'Date'}</th>
                <th scope="col" className="gp-col-status">Status</th>
                <th scope="col" className="gp-col-action"><span className="gp-sr">Action</span></th>
              </tr>
            </thead>
            <tbody>
              {firstLoad
                ? Array.from({ length: 5 }, (_, i) => (
                    <tr key={i} aria-hidden="true">
                      {Array.from({ length: columns }, (__, c) => (
                        <td key={c}>
                          <span className="gp-skeleton" style={{ width: c === columns - 1 ? '70%' : '80%' }} />
                          {c < 2 && <span className="gp-skeleton gp-skeleton--short" />}
                        </td>
                      ))}
                    </tr>
                  ))
                : items.map((plan) => {
                    const meta = displayStatus(plan);
                    const summary = planSummary(plan);
                    return (
                      <tr key={plan._id} onClick={(e) => openPlan(plan, e.currentTarget.querySelector('button'))}>
                        <td data-label="Student">
                          <span className="gp-strong">{studentName(plan)}</span>
                          <span className="gp-sub">{plan.student?.studentId}</span>
                        </td>
                        {isCoordinator && (
                          <td data-label="Advisor">
                            <span className="gp-strong">{advisorName(plan)}</span>
                            <span className="gp-sub">{plan.advisor?.user?.email}</span>
                          </td>
                        )}
                        <td data-label="Plan">
                          <span>{summary.headline}</span>
                          <span className="gp-sub gp-ellipsis" title={summary.termNames}>{summary.termNames}</span>
                        </td>
                        <td data-label={plan.status === 'DRAFT' ? 'Updated' : 'Submitted'} className="gp-col-date">
                          {formatDate(plan.submittedOn || plan.submittedAt || plan.updatedAt)}
                        </td>
                        <td data-label="Status" className="gp-col-status">
                          <span className={`gp-status gp-status--${meta.tone}`}>{meta.label}</span>
                          {plan.status === 'SUBMITTED' && (
                            <span className="gp-sub">{isCoordinator ? 'Awaiting your decision' : 'Awaiting Coordinator'}</span>
                          )}
                          {plan.status === 'DRAFT' && (
                            <span className="gp-sub">{isReturned(plan) ? 'Coordinator note attached' : 'In progress'}</span>
                          )}
                        </td>
                        <td data-label="Action" className="gp-col-action">
                          <button
                            type="button"
                            className="gp-btn gp-btn--block"
                            aria-label={`${plan.status === 'DRAFT' ? 'View draft' : isCoordinator && plan.status === 'SUBMITTED' ? 'Review graduation plan' : 'View graduation plan'} for ${studentName(plan)}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              openPlan(plan, e.currentTarget);
                            }}
                          >
                            {plan.status === 'DRAFT' ? 'View draft' : isCoordinator && plan.status === 'SUBMITTED' ? 'Review plan' : 'View plan'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
            </tbody>
          </table>
        )}

        {totalPages > 1 && (
          <div className="gp-pager">
            <span>Page {page} of {totalPages}</span>
            <div className="gp-pager-buttons">
              <button type="button" className="gp-btn" disabled={page <= 1 || loading} onClick={() => setPage((p) => Math.max(p - 1, 1))}>
                Previous
              </button>
              <button type="button" className="gp-btn" disabled={page >= totalPages || loading} onClick={() => setPage((p) => p + 1)}>
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {selected && (
        <PlanDetailsDrawer
          planId={selected._id}
          preview={selected}
          role={role}
          onClose={closePlan}
          onDecided={(decision, updated) => {
            const who = studentName(updated) || 'the student';
            setNotice(
              decision === 'ACCEPTED'
                ? `Plan accepted. ${who} can now see it.`
                : `Plan rejected. It went back to ${advisorName(updated)} as a private draft.`
            );
            setReloadKey((n) => n + 1);
          }}
        />
      )}
    </div>
  );
}
