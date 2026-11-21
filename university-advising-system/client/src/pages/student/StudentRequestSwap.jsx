import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { scheduleService } from '../../services/scheduleService';
import { useToast } from '../../context/ToastContext';
import { Notice } from '../../components/administrator/ui';
import SwapScheduleCarousel from '../../components/student/SwapScheduleCarousel';
import '../../pages/coordinator/coordinatorPages.css';
import '../../components/schedule/scheduleTemplate.css';
import './studentSwaps.css';

const unwrap = (res) => res?.data ?? res;

// Same 16px round-stroke icons as the template pages' row actions.
const iconProps = {
  width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 2.25, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
};
const PlusIcon = () => (
  <svg {...iconProps}><line x1="5" y1="12" x2="19" y2="12" /><line x1="12" y1="5" x2="12" y2="19" /></svg>
);
const CheckIcon = () => <svg {...iconProps}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;

// Req. 35 — pick one or more eligible groups (Req. 34) and submit a whole-schedule swap request.
export default function StudentRequestSwap() {
  const { user } = useAuth() || {};
  const studentId = user?.studentId;
  const navigate = useNavigate();
  const { showSuccess, showError } = useToast();

  const [groups, setGroups] = useState([]);
  const [blockedReason, setBlockedReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [index, setIndex] = useState(0);
  const [chosen, setChosen] = useState([]);

  useEffect(() => {
    if (!studentId) return undefined;
    let alive = true;
    Promise.all([
      scheduleService.getWeeklySchedule(studentId).catch(() => null),
      scheduleService.getSwapEligibleGroups(studentId).catch(() => []),
      scheduleService.getMySwapRequests().catch(() => []),
    ]).then(([scheduleRes, groupsRes, mySwapsRes]) => {
      if (!alive) return;
      const deadline = unwrap(scheduleRes)?.scheduleSwapDeadline;
      const mySwaps = unwrap(mySwapsRes) || [];
      if (deadline && new Date() > new Date(deadline)) {
        setBlockedReason('The swap deadline has passed.');
      } else if (mySwaps.some((s) => s.status === 'Open')) {
        setBlockedReason('You already have an open swap request. Withdraw it before making a new one.');
      }
      setGroups(unwrap(groupsRes) || []);
      setLoading(false);
    });
    return () => { alive = false; };
  }, [studentId]);

  if (loading) return <div className="coordinator-advisors"><p>Loading groups…</p></div>;

  const toggle = (group) =>
    setChosen((list) => (list.includes(group) ? list.filter((g) => g !== group) : [...list, group]));

  const submit = async () => {
    if (!chosen.length) return;
    setBusy(true);
    try {
      await scheduleService.createSwapRequest({ desiredGroups: chosen });
      showSuccess('It stays open until another student completes the swap or you withdraw it.', 'Swap request submitted');
      navigate('/student/swaps');
    } catch (err) {
      showError(err?.response?.data?.message || err?.message || 'Could not submit the request.');
      setBusy(false);
    }
  };

  const actions = (
    <div className="swap-request__actions">
      <button type="button" className="btn btn--outline swap-request__cancel" disabled={busy} onClick={() => navigate('/student/swaps')}>
        Cancel
      </button>
      <button
        type="button"
        className="btn swap-request__submit"
        disabled={busy || !!blockedReason || chosen.length === 0}
        onClick={submit}
      >
        {busy ? 'Submitting…' : chosen.length > 1 ? `Submit Request (${chosen.length} groups)` : 'Submit Request'}
      </button>
    </div>
  );

  return (
    <div className="coordinator-advisors swap-page">
      {blockedReason && <Notice variant="warning">{blockedReason}</Notice>}

      {groups.length === 0 ? (
        <section className="swap-carousel swap-carousel__card swap-carousel__card--plain" aria-label="Groups to swap into">
          <Notice variant="warning">No other group in your term has exactly your courses, so there is nothing to swap into.</Notice>
          <div className="swap-carousel__footer">{actions}</div>
        </section>
      ) : (
        <SwapScheduleCarousel
          items={groups}
          index={index}
          onIndexChange={setIndex}
          renderTitle={(g) => `Group ${g.groupNumber}`}
          getSlots={(g) => g.schedule}
          renderAction={(g) => {
            const group = String(g.groupNumber);
            const isChosen = chosen.includes(group);
            return (
              <button
                type="button"
                className={`icon-btn icon-btn--lg swap-request__toggle${isChosen ? ' is-chosen' : ''}`}
                aria-pressed={isChosen}
                aria-label={isChosen ? `Unchoose Group ${group}` : `Choose Group ${group}`}
                data-tip={isChosen ? 'Remove group' : 'Choose group'}
                disabled={busy || !!blockedReason}
                onClick={() => toggle(group)}
              >
                {isChosen ? <CheckIcon /> : <PlusIcon />}
              </button>
            );
          }}
          footer={actions}
        />
      )}
    </div>
  );
}
