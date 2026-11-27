import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { scheduleService } from '../../services/scheduleService';
import { useToast } from '../../context/ToastContext';
import ScheduleGrid, { scheduleCardTitle } from '../../components/schedule/ScheduleGrid';
import ConfirmDialog from '../../components/common/ConfirmDialog/ConfirmDialog';
import DeadlineNotice from '../../components/common/DeadlineNotice/DeadlineNotice';
import Message from '../../components/common/Message/Message';
import '../../pages/administrator/adminStudents.css';
import '../../components/common/ProfileView/AccountProfileView.css';
import '../../components/schedule/adminSchedule.css';
import '../../components/schedule/WeeklySchedule.css';

const unwrap = (res) => res?.data ?? res;

// The same "swap" icon as the swap pages: two arrows in opposite directions.
const SwapIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M20 8H4" />
    <path d="M8 4L4 8l4 4" />
    <path d="M4 16h16" />
    <path d="M16 12l4 4-4 4" />
  </svg>
);

// Req. 36 / 37: one eligible swap request, opened from the Eligible Requests tab. It shows the requester's schedule
// in the weekly schedule card, with the swap icon where the student's download icon sits. The requester stays
// anonymous: the page shows only their group, term and slots.
export default function StudentSwapRequestSchedule() {
  const { requestId } = useParams();
  const { user } = useAuth() || {};
  const studentId = user?.studentId;
  const navigate = useNavigate();
  const { showSuccess, showError } = useToast();

  const [request, setRequest] = useState(null);
  const [deadline, setDeadline] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!studentId) return undefined;
    let alive = true;
    Promise.all([
      scheduleService.getWeeklySchedule(studentId).catch(() => null),
      scheduleService.getEligibleOpenSwaps(),
    ])
      .then(([scheduleRes, swapsRes]) => {
        if (!alive) return;
        setDeadline(unwrap(scheduleRes)?.scheduleSwapDeadline || null);
        const list = unwrap(swapsRes) || [];
        setRequest(list.find((r) => String(r._id) === String(requestId)) || null);
      })
      .catch((err) => {
        if (alive) setError(err?.response?.data?.message || err?.message || 'The swap request could not be loaded.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => { alive = false; };
  }, [studentId, requestId]);

  // Escape closes the confirmation.
  useEffect(() => {
    if (!confirming) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !busy) setConfirming(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [confirming, busy]);

  if (loading) return <div className="admin-schedule__state">Loading schedule…</div>;
  if (error) return <Message variant="error" title="The swap request could not be loaded">{error}</Message>;
  if (!request) {
    return (
      <Message variant="error" title="This swap request is no longer open">
        It was completed, withdrawn or expired, or it no longer matches your courses. Go back to Schedule Swap Requests to
        see the requests you can complete.
      </Message>
    );
  }

  const deadlinePassed = deadline ? new Date() > new Date(deadline) : false;
  const title = scheduleCardTitle({ status: 'Processed', term: request.term, studyGroup: request.requesterGroup });

  const completeSwap = async () => {
    setBusy(true);
    try {
      await scheduleService.completeSwapRequest(request._id);
      showSuccess(`Swap completed. You are now in Group ${request.requesterGroup}.`);
      // Replace, so Back from the swaps page does not return to a request that is now completed.
      navigate('/student/swaps', { replace: true });
    } catch (err) {
      setConfirming(false);
      setBusy(false);
      showError(err?.response?.data?.message || err?.message || 'The swap could not be completed. Try again in a moment.');
    }
  };

  return (
    <div className="admin-schedule weekly-schedule-page weekly-schedule__root acct-page acct-schedule">
      {deadlinePassed && (
        <DeadlineNotice>The swap deadline has passed, so this swap can no longer be completed.</DeadlineNotice>
      )}

      {/* Same classes as the weekly schedule card, so the icon sits at the card's top right like the download icon. */}
      <section className="admin-schedule__calendar-card weekly-schedule-print-target acct-schedule__card">
        <div className="weekly-schedule__card-tools no-print">
          <button
            type="button"
            className="icon-btn"
            disabled={busy || deadlinePassed}
            title={deadlinePassed ? 'The swap deadline has passed' : `Swap into Group ${request.requesterGroup}`}
            aria-label={`Swap into Group ${request.requesterGroup}`}
            onClick={() => setConfirming(true)}
          >
            <SwapIcon />
          </button>
        </div>
        <h3 className="admin-schedule__calendar-title weekly-schedule__h3-1">{title}</h3>
        <ScheduleGrid slots={request.requesterSchedule || []} ariaLabel={`Weekly schedule for ${title}`} />
      </section>

      {confirming && (
        <ConfirmDialog
          idPrefix="swap-complete"
          eyebrow="Schedule Swap"
          title={`Move to Group ${request.requesterGroup}?`}
          description="You will switch schedules with this student."
          tone="primary"
          confirmLabel="Swap"
          busy={busy}
          onCancel={() => setConfirming(false)}
          onConfirm={completeSwap}
        />
      )}
    </div>
  );
}
