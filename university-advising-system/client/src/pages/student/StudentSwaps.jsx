import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { scheduleService } from '../../services/scheduleService';
import { useToast } from '../../context/ToastContext';
import Table from '../../components/common/Table/Table';
import { Notice } from '../../components/administrator/ui';
import '../../components/common/StudentFilters/StudentsPageStyles.css';
import '../../pages/coordinator/coordinatorPages.css';
import '../../pages/administrator/adminOfferings.css';
import '../../components/schedule/scheduleTemplate.css';
import '../../components/common/NotificationsView/notificationsView.css';
import './studentSwaps.css';


const errorMessage = (err, fallback) => err?.response?.data?.message || err?.message || fallback;
const unwrap = (res) => res?.data ?? res;

// Same 16px round-stroke icons as the template pages' row actions.
const iconProps = {
  width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 2.25, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
};
// Same trash icon as the template students page's remove action.
const TrashIcon = () => (
  <svg {...iconProps}>
    <path d="M3 6h18" />
    <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
    <path d="M10 11v6" />
    <path d="M14 11v6" />
  </svg>
);
// Same "move to another group" icon as the template students page.
const MoveIcon = () => (
  <svg {...iconProps}><path d="M20 8H4" /><path d="M8 4L4 8l4 4" /><path d="M4 16h16" /><path d="M16 12l4 4-4 4" /></svg>
);

const byGroupNumber = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true });
const groupsLabel = (groups) => [...(groups || [])].sort(byGroupNumber).map((g) => `Group ${g}`).join(', ') || '—';

export default function StudentSwaps() {
  const { user } = useAuth() || {};
  const studentId = user?.studentId;
  const { showSuccess, showError } = useToast();
  const navigate = useNavigate();

  const [eligibleGroups, setEligibleGroups] = useState([]);
  const [eligibleSwaps, setEligibleSwaps] = useState([]);
  const [mySwaps, setMySwaps] = useState([]);
  const [deadline, setDeadline] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [tab, setTab] = useState('mine');
  const [toWithdraw, setToWithdraw] = useState(null);
  const [toComplete, setToComplete] = useState(null);

  const load = useCallback(async () => {
    if (!studentId) return;
    const [scheduleRes, groupsRes, swapsRes, mySwapsRes] = await Promise.all([
      scheduleService.getWeeklySchedule(studentId).catch(() => null),
      scheduleService.getSwapEligibleGroups(studentId).catch(() => []),
      scheduleService.getEligibleOpenSwaps().catch(() => []),
      scheduleService.getMySwapRequests().catch(() => []),
    ]);
    const schedule = unwrap(scheduleRes);
    setDeadline(schedule?.scheduleSwapDeadline || null);
    setEligibleGroups(unwrap(groupsRes) || []);
    setEligibleSwaps(unwrap(swapsRes) || []);
    setMySwaps(unwrap(mySwapsRes) || []);
    setLoading(false);
  }, [studentId]);

  useEffect(() => { load(); }, [load]);

  // Escape closes whichever popup is open.
  const popupOpen = toWithdraw !== null || toComplete !== null;
  useEffect(() => {
    if (!popupOpen) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape' || busy) return;
      setToWithdraw(null);
      setToComplete(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [popupOpen, busy]);

  if (loading) return <div className="coordinator-advisors"><p>Loading swaps…</p></div>;

  const deadlinePassed = deadline ? new Date() > new Date(deadline) : false;
  const hasOpenRequest = mySwaps.some((s) => s.status === 'Open');

  const requestDisabledReason = deadlinePassed
    ? 'The swap deadline has passed'
    : hasOpenRequest
      ? 'You already have an open request. Withdraw it to make a new one.'
      : eligibleGroups.length === 0
        ? 'No group has exactly your courses'
        : '';

  const run = async (action, success) => {
    setBusy(true);
    try {
      await action();
      showSuccess(success);
      await load();
      return true;
    } catch (err) {
      showError(errorMessage(err, 'Something went wrong.'));
      await load();
      return false;
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    { key: 'requesterGroup', title: 'Current Group', render: (val) => (val ? `Group ${val}` : '—') },
    {
      key: 'desiredGroups',
      title: 'Desired Groups',
      render: (val) => (val || []).map((g) => `Group ${g}`).join(', ') || '—',
    },
    { key: 'createdAt', title: 'Submitted', render: (val) => (val ? new Date(val).toLocaleDateString() : '—') },
    {
      key: 'status',
      title: 'Status',
      render: (val) => val || '—',
    },
    {
      key: 'actions',
      title: 'Actions',
      nowrap: true,
      render: (_, row) => (
        <div className="template-list__actions">
          {row.status === 'Open' && (
            <button
              type="button"
              className="coordinator-advisor__action coordinator-advisor__action--icon coordinator-advisor__action--remove"
              disabled={busy || deadlinePassed}
              title={deadlinePassed ? 'The swap deadline has passed' : 'Withdraw request'}
              aria-label="Withdraw request"
              onClick={() => setToWithdraw(row)}
            >
              <TrashIcon />
            </button>
          )}
        </div>
      ),
    },
  ];

  // Open request always first, then the rest newest first.
  const myRows = [...mySwaps].sort(
    (a, b) => (b.status === 'Open') - (a.status === 'Open') || new Date(b.createdAt) - new Date(a.createdAt)
  );
  // One row per open request, oldest first (first come, first served).
  const eligibleRows = [...eligibleSwaps].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

  const eligibleColumns = [
    { key: 'requesterGroup', title: 'Group', render: (val) => `Group ${val}` },
    { key: 'desiredGroups', title: 'Desired Groups', render: (val) => groupsLabel(val) },
    { key: 'createdAt', title: 'Submitted', render: (val) => (val ? new Date(val).toLocaleDateString() : '—') },
    {
      key: 'actions',
      title: 'Actions',
      nowrap: true,
      render: (_, row) => (
        <div className="template-list__actions">
          <button
            type="button"
            className="coordinator-advisor__action coordinator-advisor__action--icon"
            disabled={busy || deadlinePassed}
            title={deadlinePassed ? 'The swap deadline has passed' : `Swap into Group ${row.requesterGroup}`}
            aria-label={`Swap into Group ${row.requesterGroup}`}
            onClick={() => setToComplete(row)}
          >
            <MoveIcon />
          </button>
        </div>
      ),
    },
  ];

  const tabs = [
    ['mine', 'My Requests'],
    ['eligible', `Eligible Requests${eligibleRows.length ? ` (${eligibleRows.length})` : ''}`],
  ];

  return (
    <div className="coordinator-advisors swap-page">
      {deadlinePassed && (
        <Notice variant="warning">
          The swap deadline has passed. You can still see your requests, but you can no longer
          request, complete or withdraw swaps.
        </Notice>
      )}

      <div className="template-list">
        <div className="template-list__toolbar">
          <div className="notifications-page__filters" role="tablist" aria-label="Swap requests">
            {tabs.map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                className={`notifications-page__filter${tab === key ? ' is-active' : ''}`}
                onClick={() => setTab(key)}
              >
                {label}
              </button>
            ))}
          </div>
          {tab === 'mine' && (
            <span className="template-students__move-wrap template-list__create-wrap" title={requestDisabledReason}>
              <button
                type="button"
                className="template-list__create swap-page__request"
                disabled={busy || !!requestDisabledReason}
                onClick={() => navigate('/student/swaps/request')}
              >
                Request Swap
              </button>
            </span>
          )}
        </div>

        {tab === 'mine' ? (
          /* Req. 38 / 39: my requests, newest first. */
          <Table
            columns={columns}
            data={myRows}
            keyField="_id"
            className="coordinator-advisors__table template-list__table sf-table"
            emptyMessage="You haven't made any swap requests."
          />
        ) : (
          /* Req. 36 / 37: open requests from other students that want my group. Anonymous. */
          <Table
            columns={eligibleColumns}
            data={eligibleRows}
            keyField="_id"
            className="coordinator-advisors__table template-list__table sf-table"
            emptyMessage="No students currently want to swap into your group."
          />
        )}
      </div>

      {toWithdraw && (
        <div
          className="admin-offering-confirm__backdrop"
          onMouseDown={(e) => e.target === e.currentTarget && !busy && setToWithdraw(null)}
        >
          <section className="admin-offering-confirm" role="alertdialog" aria-modal="true" aria-labelledby="swap-withdraw-title">
            <div className="admin-offering-confirm__icon" aria-hidden="true">!</div>
            <h2 id="swap-withdraw-title">Withdraw this swap request?</h2>
            <p>Other students will no longer be able to complete it.</p>
            <div className="admin-offering-confirm__actions">
              <button type="button" className="admin-offerings__secondary" disabled={busy} onClick={() => setToWithdraw(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="admin-offerings__danger"
                disabled={busy}
                onClick={async () => {
                  const row = toWithdraw;
                  setToWithdraw(null);
                  await run(() => scheduleService.withdrawSwapRequest(row._id), 'Swap request withdrawn.');
                }}
              >
                Withdraw
              </button>
            </div>
          </section>
        </div>
      )}

      {toComplete && (
        <div
          className="admin-offering-confirm__backdrop"
          onMouseDown={(e) => e.target === e.currentTarget && !busy && setToComplete(null)}
        >
          <section className="admin-offering-confirm" role="alertdialog" aria-modal="true" aria-labelledby="swap-complete-title">
            <h2 id="swap-complete-title">Move to Group {toComplete.requesterGroup}?</h2>
            <p>You will switch schedules with this student.</p>
            <div className="admin-offering-confirm__actions">
              <button type="button" className="admin-offerings__secondary" disabled={busy} onClick={() => setToComplete(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="template-list__create"
                disabled={busy}
                onClick={async () => {
                  const row = toComplete;
                  setToComplete(null);
                  await run(
                    () => scheduleService.completeSwapRequest(row._id),
                    `Swap completed. You are now in Group ${row.requesterGroup}.`
                  );
                }}
              >
                Swap
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
