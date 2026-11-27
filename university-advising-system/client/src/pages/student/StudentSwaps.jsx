import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { scheduleService } from '../../services/scheduleService';
import { useToast } from '../../context/ToastContext';
import Table from '../../components/common/Table/Table';
import DeadlineNotice from '../../components/common/DeadlineNotice/DeadlineNotice';
import StatusText from '../../components/common/StatusText/StatusText';
import MessageSlot from '../../components/common/Toast/MessageSlot';
import '../../pages/coordinator/coordinatorPages.css';
import '../../pages/administrator/adminOfferings.css';
import '../../components/schedule/scheduleTemplate.css';
import '../../components/common/NotificationsView/notificationsView.css';
import ConfirmDialog from '../../components/common/ConfirmDialog/ConfirmDialog';
import { TrashIcon } from '../../components/common/Icons/Icons';
import './studentSwaps.css';


const errorMessage = (err, fallback) => err?.response?.data?.message || err?.message || fallback;
const unwrap = (res) => res?.data ?? res;

// Same 16px round-stroke icons as the template pages' row actions.
const iconProps = {
  width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 2.25, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
};
// Same "move to another group" icon as the template students page.
const MoveIcon = () => (
  <svg {...iconProps}><path d="M20 8H4" /><path d="M8 4L4 8l4 4" /><path d="M4 16h16" /><path d="M16 12l4 4-4 4" /></svg>
);

// Open is waiting (olive), Completed worked (green), Withdrawn and Expired are red.
const SWAP_STATUS_TONES = { Open: 'pending', Completed: 'active', Withdrawn: 'danger', Expired: 'danger' };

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

  // The tab is kept in the URL (?tab=eligible), so Back from a request's schedule page returns to Eligible Requests.
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') === 'eligible' ? 'eligible' : 'mine';
  const setTab = (key) => setSearchParams(key === 'eligible' ? { tab: 'eligible' } : {}, { replace: true });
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
      showError(errorMessage(err, 'The swap could not be updated. The list was refreshed, so check it and try again.'));
      await load();
      return false;
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    // From Group is the group the student was in when the request was made (stored on the request), for every
    // status, so a completed request reads "Group 1 -> Group 2". The student's group today is on the weekly schedule.
    {
      key: 'requesterGroup',
      title: 'From Group',
      render: (val) => (val ? `Group ${val}` : '—'),
    },
    {
      key: 'desiredGroups',
      title: 'To Group',
      render: (val) => (val || []).map((g) => `Group ${g}`).join(', ') || '—',
    },
    { key: 'createdAt', title: 'Submitted', render: (val) => (val ? new Date(val).toLocaleDateString() : '—') },
    {
      key: 'status',
      title: 'Status',
      render: (val) => (val ? <StatusText tone={SWAP_STATUS_TONES[val] || 'muted'}>{val}</StatusText> : '—'),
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
              className="icon-btn icon-btn--lg is-danger"
              disabled={busy || deadlinePassed}
              title={deadlinePassed ? 'The swap deadline has passed' : 'Withdraw request'}
              aria-label="Withdraw request"
              onClick={() => setToWithdraw(row)}
            >
              {/* Withdraw uses the trash icon everywhere (same as the advisor's withdraw petition). */}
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
            className="icon-btn icon-btn--lg"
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
        <DeadlineNotice>
          The swap deadline has passed. You can still see your requests, but you can no longer
          request, complete or withdraw swaps.
        </DeadlineNotice>
      )}

      <div className="template-list">
        <div className="template-list__toolbar">
          <div className="swap-page__tabs" role="tablist" aria-label="Swap requests">
            {tabs.map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                className={`chip${tab === key ? ' is-active' : ''}`}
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
                className="btn btn--primary swap-page__request"
                disabled={busy || !!requestDisabledReason}
                onClick={() => navigate('/student/swaps/request')}
              >
                Request Swap
              </button>
            </span>
          )}
        </div>

        <MessageSlot inline />

        {tab === 'mine' ? (
          /* Req. 38 / 39: my requests, newest first. */
          <Table
            columns={columns}
            data={myRows}
            keyField="_id"
            className="coordinator-advisors__table template-list__table"
            emptyMessage="You have no swap requests. Choose Request Swap to ask for another group's schedule."
          />
        ) : (
          /* Req. 36 / 37: open requests from other students that want my group. Anonymous. */
          <Table
            columns={eligibleColumns}
            data={eligibleRows}
            keyField="_id"
            onRowClick={(row) => navigate(`/student/swaps/eligible/${row._id}`)}
            rowTitle="View this request's schedule"
            className="coordinator-advisors__table template-list__table"
            emptyMessage="No student is waiting to swap into your group. Requests for your group appear here as they are made."
          />
        )}
      </div>

      {toWithdraw && (
        <ConfirmDialog
          idPrefix="swap-withdraw"
          eyebrow="Schedule Swap"
          title="Withdraw this swap request?"
          description="Other students will no longer be able to complete it."
          tone="danger"
          confirmLabel="Withdraw"
          busy={busy}
          onCancel={() => setToWithdraw(null)}
          onConfirm={async () => {
            const row = toWithdraw;
            setToWithdraw(null);
            await run(() => scheduleService.withdrawSwapRequest(row._id), 'Swap request withdrawn.');
          }}
        />
      )}

      {toComplete && (
        <ConfirmDialog
          idPrefix="swap-complete"
          eyebrow="Schedule Swap"
          title={`Move to Group ${toComplete.requesterGroup}?`}
          description="You will switch schedules with this student."
          tone="primary"
          confirmLabel="Swap"
          busy={busy}
          onCancel={() => setToComplete(null)}
          onConfirm={async () => {
            const row = toComplete;
            setToComplete(null);
            await run(
              () => scheduleService.completeSwapRequest(row._id),
              `Swap completed. You are now in Group ${row.requesterGroup}.`
            );
          }}
        />
      )}
    </div>
  );
}
