import React, { useCallback, useEffect, useMemo, useState } from 'react';
import StatusText from '../common/StatusText/StatusText';
import ExamTimetable from './ExamTimetable';
import PendingScheduleCard from '../schedule/PendingScheduleCard';
import { VotingClosesText, useVotingEnd } from './VotingDeadline';
import { SwapIcon, CheckIcon } from '../common/Icons/Icons';
import { examScheduleService } from '../../services/examScheduleService';
import { useToast } from '../../context/ToastContext';
import { useSessionState } from '../../hooks/useSessionState';
import {
  TYPE_LABELS, STATE_LABELS, STATE_TONES, formatPeriod, slotsOf, examDays,
} from '../../utils/examFormat';
import '../common/ProfileView/AccountProfileView.css';
import '../common/SlotChangeRequests/slotChangeRequestAccount.css';
import '../../pages/administrator/adminOfferings.css';
import './exams.css';

/**
 * Reqs. 175, 178 — a student's published exams in the same grid the staff see, limited to their own registered
 * courses. While voting is on, the student asks to swap two of their exams: the swap icon picks one, then Swap on another
 * completes the pair. Both then show a check mark and their partner, and hovering either offers Withdraw. Only the swaps
 * the server allows are offered. Once voting closes the draft is no longer shown, until the final version is published.
 * (Advisors have AdvisorExams.)
 */
export default function PublishedExams() {
  const { showError } = useToast();
  const [schedules, setSchedules] = useState(null);
  const [error, setError] = useState('');
  const [type, setType] = useSessionState('exams:student:type', 'MIDTERM');
  const [detail, setDetail] = useState(null);
  const [saving, setSaving] = useState(false);
  const [picked, setPicked] = useState(''); // the course whose exam is waiting for a partner to swap with

  const load = useCallback(async () => {
    setError('');
    try {
      setSchedules(await examScheduleService.list());
    } catch (err) {
      setError(err.response?.data?.message || 'The exam schedule could not be loaded. Try again in a moment.');
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const types = useMemo(() => (schedules || []).map((s) => s.type), [schedules]);
  const activeType = types.includes(type) ? type : (types[0] || '');
  const summary = (schedules || []).find((s) => s.type === activeType) || null;

  const loadDetail = useCallback(async () => {
    if (!summary) { setDetail(null); return; }
    try {
      setDetail(await examScheduleService.get(summary._id));
    } catch (err) {
      setDetail(null);
      showError(err.response?.data?.message || 'The exam schedule could not be loaded. Try again in a moment.', 'Could not load');
    }
  }, [summary?._id, summary?.voting, summary?.state]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadDetail(); }, [loadDetail]);

  // Another schedule, or the end of voting, forgets a half-made swap.
  useEffect(() => { setPicked(''); }, [summary?._id, summary?.voting]);
  useEffect(() => {
    if (!picked) return undefined;
    const onKeyDown = (event) => { if (event.key === 'Escape') setPicked(''); };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [picked]);

  // At the voting deadline the draft goes away without a reload of the page.
  useVotingEnd(detail?.votingEndsAt, () => { load(); loadDetail(); });

  if (error) {
    return (
      <div className="slot-request__state" role="alert">
        <p>{error}</p>
        <button type="button" className="slot-request__btn slot-request__btn--primary" onClick={load}>Try Again</button>
      </div>
    );
  }
  if (!schedules) return <div className="exams__empty">Loading exam schedule…</div>;
  if (!schedules.length) {
    return (
      <section className="acct-page">
        <PendingScheduleCard label="Exam schedule" title="No exam schedule yet" text="It appears here as soon as the Coordinator publishes it." />
      </section>
    );
  }

  // The answer of the other tab is not shown while this one loads.
  const current = detail && detail._id === summary._id ? detail : null;
  const swaps = current?.mySwaps || [];
  const partnerOf = new Map(swaps.flatMap(({ courseA, courseB }) => [[courseA, courseB], [courseB, courseA]]));
  const allowed = current?.allowedSwaps || [];
  const votable = new Set(allowed.flat());
  const canSwap = (a, b) => allowed.some((pair) => pair.includes(a) && pair.includes(b));
  const open = current?.voting === 'OPEN';
  const awaitingFinal = Boolean(current?.awaitingFinal);
  const mainKind = activeType === 'FINAL' ? 'FINAL' : 'MIDTERM';
  const semesters = new Map((current?.courses || []).map((c) => [c.courseCode, c.semesters || []]));
  const changed = new Set((current?.decisions || []).filter((d) => d.decision === 'CHANGED').map((d) => d.courseCode));

  const saveSwaps = async (next) => {
    setSaving(true);
    try {
      const saved = await examScheduleService.vote(summary._id, next);
      setDetail((prev) => ({ ...prev, mySwaps: saved.swaps }));
      setPicked('');
    } catch (err) {
      showError(err.response?.data?.message || 'Your vote could not be saved. Try again in a moment.', 'Vote not saved');
      setPicked('');
      await loadDetail();
    } finally {
      setSaving(false);
    }
  };
  const swapWith = (courseCode) => saveSwaps([...swaps, { courseA: picked, courseB: courseCode }]);
  const withdraw = (courseCode) => saveSwaps(swaps.filter((swap) => swap.courseA !== courseCode && swap.courseB !== courseCode));

  // One control per course: on the midterm or final, not on its second-chance midterm. After voting there is nothing to
  // mark: the draft is gone, and the final version is settled.
  const canVote = (item) => open && item.kind === mainKind && (votable.has(item.courseCode) || partnerOf.has(item.courseCode));

  // In the card's header: the swap icon picks the exam (press again to cancel); once in a swap, a check mark says so.
  const voteMark = (item) => {
    if (!canVote(item)) return null;
    const partner = partnerOf.get(item.courseCode);
    if (partner) {
      const asked = `You asked to swap this exam with ${partner}`;
      return <span className="exams__vote-mark" role="img" title={asked} aria-label={asked}><CheckIcon /></span>;
    }
    const isPicked = picked === item.courseCode;
    const label = isPicked ? 'Cancel the swap' : `Swap ${item.courseCode} with another exam`;
    return (
      <button type="button" className="icon-btn" aria-label={label} title={label} aria-pressed={isPicked} disabled={saving} onClick={() => setPicked(isPicked ? '' : item.courseCode)}>
        <SwapIcon />
      </button>
    );
  };

  // Under an exam, shown on hover: Withdraw for an exam already in a swap, or Swap to complete the one being made.
  const voteAction = (item) => {
    if (!canVote(item)) return null;
    if (partnerOf.has(item.courseCode)) {
      return (
        <button
          type="button"
          className="exams__add exams__withdraw exams__add--clear"
          aria-label={`Withdraw your swap of ${item.courseCode} and ${partnerOf.get(item.courseCode)}`}
          disabled={saving}
          onClick={() => withdraw(item.courseCode)}
        >
          Withdraw
        </button>
      );
    }
    if (!picked || picked === item.courseCode) return null;
    const possible = canSwap(picked, item.courseCode);
    return (
      <button
        type="button"
        className="exams__add exams__swap exams__add--clear"
        aria-label={`Swap ${picked} with ${item.courseCode}`}
        title={possible ? undefined : 'Some students would have two exams on one day'}
        disabled={saving || !possible}
        onClick={() => swapWith(item.courseCode)}
      >
        {possible ? 'Swap' : 'Cannot swap'}
      </button>
    );
  };

  // Tabs only when there is a choice: with one schedule they would repeat the title.
  const several = schedules.length > 1;
  const closedTitle = 'Voting has closed';
  const closedText = `The official ${TYPE_LABELS[activeType]} schedule appears here once it is published.`;
  if (awaitingFinal && !several) {
    return (
      <section className="acct-page exams">
        <PendingScheduleCard label="Exam schedule" title={closedTitle} text={closedText} />
      </section>
    );
  }

  const renderExam = (item) => {
    const of = semesters.get(item.courseCode) || [];
    return (
      <div className={`admin-slot-schedule__card ${item.kind === 'MAKEUP' ? 'is-tutorial' : 'is-lecture'}${picked === item.courseCode && item.kind === mainKind ? ' exams__chosen' : ''}`}>
        <div className="admin-slot-schedule__card-header">
          <strong className="admin-slot-schedule__card-title">{item.courseCode}</strong>
          {voteMark(item)}
        </div>
        <span className="admin-slot-schedule__meta schedule-slots__slot-name">{item.courseName}</span>
        {of.length > 0 && <span className="admin-slot-schedule__meta">Semester {of.join(', ')}</span>}
        {changed.has(item.courseCode) && <span className="admin-slot-schedule__meta">Changed</span>}
        {canVote(item) && partnerOf.has(item.courseCode) && <span className="admin-slot-schedule__meta">Swap with {partnerOf.get(item.courseCode)}</span>}
        {voteAction(item)}
      </div>
    );
  };

  return (
    <section className="acct-page exams">
      <article className="acct-card">
        {!awaitingFinal && (
          <div className="exams__head">
            <div>
              <h3 className="exams__title">{TYPE_LABELS[activeType]} · {summary.termName}</h3>
              <p className="exams__meta">{formatPeriod(summary)}</p>
            </div>
            <StatusText tone={STATE_TONES[summary.state]}>{STATE_LABELS[summary.state]}</StatusText>
          </div>
        )}

        {several && (
          <div className="acct-tabs" role="tablist" aria-label="Exam schedules">
            {schedules.map((s) => (
              <button
                key={s.type}
                type="button"
                role="tab"
                aria-selected={activeType === s.type}
                tabIndex={activeType === s.type ? 0 : -1}
                className={`acct-tab${activeType === s.type ? ' is-active' : ''}`}
                onClick={() => setType(s.type)}
              >
                {TYPE_LABELS[s.type]}
              </button>
            ))}
          </div>
        )}

        <div className="acct-panel exams__panel exams__panel--student">
          {open && (
            <div className="exams__voting-notes">
              {current.votingEndsAt && <p className="exams__voting-text"><VotingClosesText endsAt={current.votingEndsAt} /></p>}
              {picked ? (
                <p className="exams__voting-text" role="status">
                  Swapping {picked}. Choose <strong>Swap</strong> on the exam to trade places with.{' '}
                  <button type="button" className="exams__cancel-move" onClick={() => setPicked('')}>Cancel</button>
                </p>
              ) : current.placements.length > 0 && (
                <p className="exams__voting-text">
                  {allowed.length || swaps.length
                    ? 'Press the swap icon on an exam, then Swap on the exam you want it to trade places with.'
                    : 'None of your exams can be swapped in this vote.'}
                </p>
              )}
            </div>
          )}
          {!current ? <p className="exams__empty">Loading…</p> : awaitingFinal ? (
            <div>
              <h3 className="admin-schedule__calendar-title">{closedTitle}</h3>
              <p className="pending-schedule-card__text">{closedText}</p>
            </div>
          ) : !current.placements.length ? (
            <p className="exams__empty">None of your registered courses has an exam in this schedule.</p>
          ) : (
            <ExamTimetable
              type={activeType}
              slots={slotsOf(activeType)}
              days={examDays(summary.startDate, summary.endDate)}
              items={current.placements}
              renderItem={renderExam}
              ariaLabel={`Your ${TYPE_LABELS[activeType]} schedule`}
            />
          )}
        </div>
      </article>
    </section>
  );
}
