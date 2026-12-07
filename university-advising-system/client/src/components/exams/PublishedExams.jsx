import React, { useCallback, useEffect, useMemo, useState } from 'react';
import StatusText from '../common/StatusText/StatusText';
import ExamTimetable from './ExamTimetable';
import { SwapIcon, CheckIcon } from '../common/Icons/Icons';
import { examScheduleService } from '../../services/examScheduleService';
import { useToast } from '../../context/ToastContext';
import { useSessionState } from '../../hooks/useSessionState';
import {
  TYPE_LABELS, STATE_LABELS, STATE_TONES, KIND_LABELS, formatPeriod, slotsOf, examDays,
} from '../../utils/examFormat';
import '../common/ProfileView/AccountProfileView.css';
import '../common/SlotChangeRequests/slotChangeRequestAccount.css';
import '../../pages/administrator/adminOfferings.css';
import './exams.css';

/**
 * Reqs. 162, 168, 169 — a student's published exams in the same grid the staff see, limited to their own registered
 * courses. While voting is on, a swap icon on an exam asks to move it; it then shows a check mark, and pressing that
 * withdraws the vote. A course shared between semesters has no icon, and the final version shows no vote marks. (Advisors have AdvisorExams.)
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
        <article className="acct-card"><div className="acct-panel"><p className="exams__empty">No exam schedule has been published yet. It appears here as soon as the Coordinator publishes it.</p></div></article>
      </section>
    );
  }

  // The answer of the other tab is not shown while this one loads.
  const current = detail && detail._id === summary._id ? detail : null;
  const voted = new Set(current?.myVote || []);
  const votable = new Set(current?.votableCourses || []);
  const open = current?.voting === 'OPEN';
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

  // One control per course: on the midterm or final, not on its second-chance midterm.
  const voteControl = (item) => {
    if (item.kind !== mainKind || !votable.has(item.courseCode)) return null;
    const chosen = voted.has(item.courseCode);
    if (!open) {
      // Once the final version is out the schedule is settled: no vote marks, as the Coordinator loses the x.
      return chosen && summary.state !== 'FINAL_PUBLISHED' ? (
        <span className="exams__vote-mark" title="You asked to move this exam" aria-label="You asked to move this exam"><CheckIcon /></span>
      ) : null;
    }
    const label = chosen ? `Withdraw your vote to move ${item.courseCode}` : `Ask to move ${item.courseCode} to another slot`;
    return (
      <button
        type="button"
        className={`icon-btn${chosen ? ' exams__vote-btn--on' : ''}`}
        aria-pressed={chosen}
        aria-label={label}
        title={label}
        disabled={saving}
        onClick={() => toggleVote(item.courseCode)}
      >
        {chosen ? <CheckIcon /> : <SwapIcon />}
      </button>
    );
  };

  const renderExam = (item) => {
    const of = semesters.get(item.courseCode) || [];
    return (
      <div className={`admin-slot-schedule__card ${item.kind === 'MAKEUP' ? 'is-tutorial' : 'is-lecture'}`}>
        <div className="admin-slot-schedule__card-header">
          <strong className="admin-slot-schedule__card-title">{item.courseCode}</strong>
          {voteControl(item)}
        </div>
        <span className="admin-slot-schedule__meta schedule-slots__slot-name">{item.courseName}</span>
        {of.length > 0 && <span className="admin-slot-schedule__meta">Semester {of.join(', ')}</span>}
        {item.kind === 'MAKEUP' && <span className="admin-slot-schedule__meta">{KIND_LABELS.MAKEUP}</span>}
        {changed.has(item.courseCode) && <span className="admin-slot-schedule__meta">Changed</span>}
      </div>
    );
  };

  return (
    <section className="acct-page exams">
      <article className="acct-card">
        <div className="exams__head">
          <div>
            <h3 className="exams__title">{TYPE_LABELS[activeType]} · {summary.termName}</h3>
            <p className="exams__meta">{formatPeriod(summary)}</p>
          </div>
          <StatusText tone={STATE_TONES[summary.state]}>{STATE_LABELS[summary.state]}</StatusText>
        </div>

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

        <div className="acct-panel exams__panel">
          {!current ? <p className="exams__empty">Loading…</p> : !current.placements.length ? (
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
