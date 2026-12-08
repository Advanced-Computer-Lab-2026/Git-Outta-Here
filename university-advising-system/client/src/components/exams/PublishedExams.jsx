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
 * Reqs. 162, 168, 169 — a student's published exams in the same grid the staff see, limited to their own registered
 * courses. While voting is on, a swap icon on an exam asks to move it; it then shows a check mark, and hovering the
 * exam offers Withdraw. A course shared between semesters has no icon. Once voting closes the draft is no longer shown,
 * until the final version is published. (Advisors have AdvisorExams.)
 */
export default function PublishedExams() {
  const { showError } = useToast();
  const [schedules, setSchedules] = useState(null);
  const [error, setError] = useState('');
  const [type, setType] = useSessionState('exams:student:type', 'MIDTERM');
  const [detail, setDetail] = useState(null);
  const [saving, setSaving] = useState(false);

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
  const voted = new Set(current?.myVote || []);
  const votable = new Set(current?.votableCourses || []);
  const open = current?.voting === 'OPEN';
  const awaitingFinal = Boolean(current?.awaitingFinal);
  const mainKind = activeType === 'FINAL' ? 'FINAL' : 'MIDTERM';
  const semesters = new Map((current?.courses || []).map((c) => [c.courseCode, c.semesters || []]));
  const changed = new Set((current?.decisions || []).filter((d) => d.decision === 'CHANGED').map((d) => d.courseCode));

  const toggleVote = async (courseCode) => {
    setSaving(true);
    const next = voted.has(courseCode) ? [...voted].filter((code) => code !== courseCode) : [...voted, courseCode];
    try {
      const saved = await examScheduleService.vote(summary._id, next);
      setDetail((prev) => ({ ...prev, myVote: saved.courses }));
    } catch (err) {
      showError(err.response?.data?.message || 'Your vote could not be saved. Try again in a moment.', 'Vote not saved');
      await loadDetail();
    } finally {
      setSaving(false);
    }
  };

  // One control per course: on the midterm or final, not on its second-chance midterm. After voting there is nothing to
  // mark: the draft is gone, and the final version is settled.
  const canVote = (item) => open && item.kind === mainKind && votable.has(item.courseCode);

  // In the card's header: the swap icon asks to move the exam; once asked, a check mark says so.
  const voteMark = (item) => {
    if (!canVote(item)) return null;
    if (voted.has(item.courseCode)) {
      return <span className="exams__vote-mark" role="img" title="You asked to move this exam" aria-label="You asked to move this exam"><CheckIcon /></span>;
    }
    const label = `Ask to move ${item.courseCode} to another slot`;
    return (
      <button type="button" className="icon-btn" aria-label={label} title={label} disabled={saving} onClick={() => toggleVote(item.courseCode)}>
        <SwapIcon />
      </button>
    );
  };

  // Under an exam the student asked to move, shown on hover.
  const withdrawButton = (item) => (canVote(item) && voted.has(item.courseCode) ? (
    <button
      type="button"
      className="exams__add exams__withdraw"
      aria-label={`Withdraw your vote to move ${item.courseCode}`}
      disabled={saving}
      onClick={() => toggleVote(item.courseCode)}
    >
      Withdraw
    </button>
  ) : null);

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
      <div className={`admin-slot-schedule__card ${item.kind === 'MAKEUP' ? 'is-tutorial' : 'is-lecture'}`}>
        <div className="admin-slot-schedule__card-header">
          <strong className="admin-slot-schedule__card-title">{item.courseCode}</strong>
          {voteMark(item)}
        </div>
        <span className="admin-slot-schedule__meta schedule-slots__slot-name">{item.courseName}</span>
        {of.length > 0 && <span className="admin-slot-schedule__meta">Semester {of.join(', ')}</span>}
        {changed.has(item.courseCode) && <span className="admin-slot-schedule__meta">Changed</span>}
        {withdrawButton(item)}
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

        <div className="acct-panel exams__panel">
          {open && current.votingEndsAt && <p className="exams__voting-text"><VotingClosesText endsAt={current.votingEndsAt} /></p>}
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
