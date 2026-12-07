import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import StatusText from '../common/StatusText/StatusText';
import Dropdown from '../common/Dropdown/Dropdown';
import ConfirmDialog from '../common/ConfirmDialog/ConfirmDialog';
import ExamTimetable from './ExamTimetable';
import VoteResultsChart from './VoteResultsChart';
import { LightbulbIcon } from '../common/Icons/Icons';
import { examScheduleService } from '../../services/examScheduleService';
import { useToast } from '../../context/ToastContext';
import { useSessionState } from '../../hooks/useSessionState';
import {
  TYPE_LABELS, STATE_LABELS, STATE_TONES, 
  formatExamDate, formatPeriod, slotsOf, slotTime, examDays,
} from '../../utils/examFormat';
import '../common/ProfileView/AccountProfileView.css';
import '../common/SlotChangeRequests/slotChangeRequestAccount.css';
import '../common/SlotChangeRequests/slotChangeRequests.css';
import '../../pages/administrator/adminOfferings.css';
import '../schedule/scheduleTemplate.css';
import './exams.css';

const TABS = [['schedule', 'Schedule'], ['voting', 'Voting']];
const COURSE_TYPES = [{ value: '', label: 'Core and elective' }, { value: 'core', label: 'Core' }, { value: 'elective', label: 'Elective' }];

/**
 * Reqs. 156-175 — one exam schedule. The Coordinator builds it on one grid (pick a course, hover a slot to add it, × to
 * remove), publishes the draft and the final version, turns voting on and off and sees the results; the
 * Administrator sees the same, read only (`canEdit` is false: no course picker, add actions, switches or icons).
 */
export default function ExamScheduleDetails({ canEdit = false }) {
  const { id } = useParams();
  const { showSuccess, showError } = useToast();
  const [schedule, setSchedule] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savedTab, setTab] = useSessionState(`exams:${id}:tab`, 'schedule');
  const tab = savedTab === 'voting' ? 'voting' : 'schedule';
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState(null);
  const [courseCode, setCourseCode] = useState('');
  const [semester, setSemester] = useSessionState(`exams:${id}:semester`, '');
  const [courseType, setCourseType] = useSessionState(`exams:${id}:courseType`, '');
  const [confirm, setConfirm] = useState(null); // 'draft' | 'final' | 'open' | 'close'
  const [issues, setIssues] = useState([]); // why a version cannot be published yet

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setSchedule(await examScheduleService.get(id));
    } catch (err) {
      setError(err.response?.data?.message || 'The exam schedule could not be loaded. Try again in a moment.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const loadResults = useCallback(async () => {
    try {
      setResults(await examScheduleService.results(id));
    } catch (err) {
      setResults(null);
    }
  }, [id]);

  useEffect(() => { if (tab === 'voting') loadResults(); }, [tab, loadResults, schedule?.voting, schedule?.state]);
  // Runs one action; the answer is the schedule as it is now.
  const run = async (action, success) => {
    setBusy(true);
    try {
      const next = await action();
      setSchedule(next);
      if (success) showSuccess(success.message, success.title);
      return true;
    } catch (err) {
      showError(err.response?.data?.message || 'The change could not be saved. Try again in a moment.', 'Not saved');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const type = schedule?.type;
  const locked = !canEdit || schedule?.locked;
  const days = useMemo(() => (schedule ? examDays(schedule.startDate, schedule.endDate) : []), [schedule]);

  if (loading && !schedule) return <div className="exams__empty">Loading exam schedule…</div>;
  if (error) {
    return (
      <div className="slot-request__state" role="alert">
        <p>{error}</p>
        <button type="button" className="slot-request__btn slot-request__btn--primary" onClick={load}>Try Again</button>
      </div>
    );
  }
  if (!schedule) return null;

  const checks = schedule.checks;
  const mainKind = type === 'FINAL' ? 'FINAL' : 'MIDTERM';
  const courseByCode = new Map(schedule.courses.map((course) => [course.courseCode, course]));

  // ── Schedule tab ────────────────────────────────────────────────────────────
  const matchesFilters = (code) => {
    const course = courseByCode.get(code);
    if (!semester && !courseType) return true;
    if (!course) return false;
    return (!semester || (course.semesters || []).map(String).includes(semester)) && (!courseType || course.courseType === courseType);
  };
  const semesterOptions = [...new Set(schedule.courses.flatMap((course) => course.semesters || []))].sort((a, b) => a - b);
  const courseOptions = schedule.courses
    .filter((course) => matchesFilters(course.courseCode))
    .map((course) => ({ value: course.courseCode, label: `${course.courseCode} · ${course.courseName}${course.placed ? ' (added)' : ''}` }));
  const chosen = courseOptions.some((option) => option.value === courseCode) ? courseByCode.get(courseCode) : null;
  const mainOf = (code) => schedule.placements.find((p) => p.courseCode === code && p.kind === mainKind) || null;

  const semesterText = (code) => {
    const list = courseByCode.get(code)?.semesters || [];
    return list.length ? `Semester ${list.join(', ')}` : '';
  };

  // The course some students share with the chosen one in this slot, or null when it can be added there.
  const clashIn = (date, slot) => {
    for (const placed of schedule.placements) {
      if (placed.date !== date || placed.slot !== slot) continue;
      const pair = (schedule.sharedStudents || []).find((p) => p.courses.includes(chosen.courseCode) && p.courses.includes(placed.courseCode));
      if (pair) return { code: placed.courseCode, students: pair.students };
    }
    return null;
  };

  const place = (date, slot) => run(() => examScheduleService.place(id, { courseCode: chosen.courseCode, date, slot }));
  const remove = (code) => run(() => examScheduleService.clear(id, code));

  // Fills every course that has no exam yet; the Coordinator then changes what they like.
  const unplaced = schedule.courses.filter((course) => !course.placed).length;
  const suggest = async () => {
    setBusy(true);
    try {
      const next = await examScheduleService.suggest(id);
      setSchedule(next);
      const left = next.courses.filter((course) => !course.placed).map((course) => course.courseCode);
      if (left.length) showError(`No slot without a clash for ${left.join(', ')}. Add ${left.length === 1 ? 'it' : 'them'} by hand.`, 'Some courses were not added');
    } catch (err) {
      showError(err.response?.data?.message || 'A schedule could not be suggested. Try again in a moment.', 'Not saved');
    } finally {
      setBusy(false);
    }
  };

  // Hovering a slot offers the chosen course, until it is in the schedule (remove it first to add it somewhere else).
  // A second-chance slot offers it too: it places the paired final, which brings the second-chance midterm with it.
  const renderAdd = (date, slot) => {
    if (locked || !chosen || mainOf(chosen.courseCode)) return null;
    const target = slot.kind === mainKind ? slot.key : slot.pairedWith;
    const clash = clashIn(date, target);
    return (
      <button
        type="button"
        className="exams__add"
        disabled={busy || Boolean(clash)}
        title={clash ? `${clash.students} student${clash.students === 1 ? ' takes' : 's take'} both courses` : undefined}
        aria-label={`Add ${chosen.courseCode}, ${formatExamDate(date)}, ${slotTime(type, slot.key)}`}
        onClick={() => place(date, target)}
      >
        {clash ? `Clashes with ${clash.code}` : `+ Add ${chosen.courseCode}`}
      </button>
    );
  };

  const renderPlaced = (item) => {
    const clash = checks.clashes.find((c) => c.date === item.date && c.slot === item.slot && c.courses.includes(item.courseCode));
    return (
      <div
        className={`admin-slot-schedule__card ${item.kind === 'MAKEUP' ? 'is-tutorial' : 'is-lecture'}${clash ? ' exams__clash' : ''}${chosen?.courseCode === item.courseCode ? ' exams__chosen' : ''}`}
        title={clash ? `${clash.courses.join(' and ')} clash: ${clash.students} student${clash.students === 1 ? ' takes' : 's take'} both` : undefined}
      >
        <div className="admin-slot-schedule__card-header">
          <strong className="admin-slot-schedule__card-title">{item.courseCode}</strong>
          {!locked && (
            <button
              type="button"
              className="admin-slot-schedule__card-delete"
              title="Remove exam"
              aria-label={`Remove the exam of ${item.courseCode}`}
              disabled={busy}
              onClick={() => remove(item.courseCode)}
            >
              ×
            </button>
          )}
        </div>
        <span className="admin-slot-schedule__meta schedule-slots__slot-name">{item.courseName}</span>
        {semesterText(item.courseCode) && <span className="admin-slot-schedule__meta">{semesterText(item.courseCode)}</span>}
        {clash && <span className="admin-slot-schedule__meta exams__clash-note">Clash</span>}
      </div>
    );
  };

  // ── Publishing ──────────────────────────────────────────────────────────────
  const stage = schedule.state === 'WORKING' ? 'draft' : 'final';
  // The switch stays on (and locked) from the draft version until voting has been used and closed; then it is off again,
  // ready to publish the final version, after which it is gone.
  const draftOn = stage === 'final' && schedule.voting !== 'CLOSED';
  const publishTitle = draftOn ? 'The draft version is published. Turn voting on, then off, to publish the final version'
    : stage === 'draft' ? 'Publish draft' : 'Publish final';
  // Turning the switch on asks to confirm, or says what is still missing.
  const publish = () => {
    if (checks.ok) {
      setConfirm(stage);
      return;
    }
    // The dialog never scrolls, so long lists are cut short: the rest is on the page (the Course list, the red exams).
    const some = (codes) => (codes.length > 12 ? `${codes.slice(0, 12).join(', ')} and ${codes.length - 12} more` : codes.join(', '));
    const lines = [];
    if (checks.missing.length) lines.push(`${checks.missing.length} course${checks.missing.length === 1 ? ' has' : 's have'} no exam yet: ${some(checks.missing)}`);
    if (checks.unknown.length) lines.push(`Not part of this term's exam courses, remove: ${some(checks.unknown)}`);
    checks.clashes.slice(0, 3).forEach((c) => lines.push(`${c.courses.join(' and ')} clash on ${formatExamDate(c.date)}, ${slotTime(type, c.slot)} (${c.students} student${c.students === 1 ? '' : 's'})`));
    const more = checks.clashes.length - 3;
    if (more > 0) lines.push(`${more} more clash${more === 1 ? '' : 'es'}, marked in red on the schedule`);
    setIssues(lines);
  };

  // ── Voting tab ───────────────────────────────────────────────────────────────
  const voting = schedule.voting;
  const switchDisabled = !canEdit || busy || schedule.locked || (voting === 'NOT_STARTED' && schedule.state === 'WORKING') || voting === 'CLOSED';
  const switchTitle = !canEdit ? 'Only the Coordinator turns voting on and off'
    : schedule.locked ? 'The final version is published'
      : voting === 'CLOSED' ? 'Voting was used once and is closed for good'
        : (voting === 'NOT_STARTED' && schedule.state === 'WORKING') ? 'Publish the draft version first'
          : voting === 'OPEN' ? 'Turn voting off' : 'Turn voting on';
  const votingText = {
    OPEN: 'Voting is on. Students can ask for the exams of their registered courses to be moved. Turn it off to see the final results.',
    CLOSED: 'Voting is closed for good. Move the exams you want to change on the Schedule tab, then publish the final version.',
  }[voting];

  const confirmCopy = {
    draft: {
      title: 'Publish the draft version?',
      description: 'Students and advisors can see the schedule from now on. Voting is a separate step, and the draft version is published once.',
      label: 'Publish Draft',
      tone: 'primary',
      action: () => run(() => examScheduleService.publishDraft(id), { title: 'Draft version published', message: `Students and advisors can now see the ${TYPE_LABELS[type]} exam schedule.` }),
    },
    final: {
      title: 'Publish the final version?',
      description: 'Students and advisors see the final schedule and everyone is notified. After this the schedule cannot change.',
      label: 'Publish Final',
      tone: 'primary',
      action: () => run(() => examScheduleService.publishFinal(id), { title: 'Final version published', message: 'Everyone was told that the final exam schedule is published.' }),
    },
    open: {
      title: 'Turn voting on?',
      description: 'Every student, advisor, coordinator and administrator is notified. Voting can be turned on once only, and each student has one vote.',
      label: 'Turn On',
      tone: 'primary',
      action: () => run(() => examScheduleService.openVoting(id), { title: 'Voting is on', message: 'Everyone was told that voting has started.' }),
    },
    close: {
      title: 'Turn voting off?',
      description: 'Voting closes for good and everyone is notified. It cannot be turned on again.',
      label: 'Turn Off',
      tone: 'danger',
      action: () => run(() => examScheduleService.closeVoting(id), { title: 'Voting is off', message: 'Everyone was told that voting has ended.' }),
    },
  }[confirm];

  return (
    <section className="acct-page exams">
      <article className="acct-card">
        <div className="exams__head">
          <div>
            <h3 className="exams__title">{TYPE_LABELS[type]} · {schedule.termName}</h3>
            <p className="exams__meta">{formatPeriod(schedule)}</p>
          </div>
          {!canEdit && schedule.state !== 'WORKING' && <StatusText tone={STATE_TONES[schedule.state]}>{STATE_LABELS[schedule.state]}</StatusText>}
          {canEdit && schedule.state !== 'FINAL_PUBLISHED' && (
            <button
              type="button"
              role="switch"
              aria-checked={draftOn}
              aria-label={stage === 'draft' ? 'Publish draft' : 'Publish final'}
              className={`switch exams__publish${draftOn ? ' is-on' : ''}`}
              disabled={busy || draftOn}
              title={publishTitle}
              onClick={publish}
            >
              <span className="switch__knob" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="acct-tabs" role="tablist" aria-label="Exam schedule sections">
          {TABS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              id={`exam-tab-${key}`}
              aria-selected={tab === key}
              aria-controls="exam-tabpanel"
              tabIndex={tab === key ? 0 : -1}
              className={`acct-tab${tab === key ? ' is-active' : ''}`}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div id="exam-tabpanel" role="tabpanel" aria-labelledby={`exam-tab-${tab}`} className="acct-panel exams__panel">
          {tab === 'schedule' && (
            <>
              <section className="slot-requests__filters filter-bar" aria-label="Course filters">
                {!locked && (
                  <div className="filter-bar__field filter-bar__field--grow exams__course-field">
                    <label htmlFor="exam-course">Course</label>
                    <Dropdown
                      id="exam-course"
                      ariaLabel="Course"
                      placeholder="Select course"
                      noun="courses"
                      searchable
                      clearable
                      options={courseOptions}
                      value={chosen ? courseCode : ''}
                      onChange={setCourseCode}
                    />
                  </div>
                )}
                <div className="filter-bar__field filter-bar__field--grow">
                  <label htmlFor="exam-semester">Semester</label>
                  <Dropdown
                    id="exam-semester"
                    ariaLabel="Semester"
                    noun="semesters"
                    options={[{ value: '', label: 'All semesters' }, ...semesterOptions.map((n) => ({ value: String(n), label: `Semester ${n}` }))]}
                    value={semester}
                    onChange={setSemester}
                  />
                </div>
                <div className="filter-bar__field filter-bar__field--grow">
                  <label htmlFor="exam-course-type">Course type</label>
                  <Dropdown id="exam-course-type" ariaLabel="Course type" options={COURSE_TYPES} value={courseType} onChange={setCourseType} />
                </div>
                {!locked && (
                  <div className="filter-bar__actions">
                    <button
                      type="button"
                      className="icon-btn icon-btn--lg icon-btn--outlined"
                      disabled={busy || unplaced === 0}
                      title={unplaced === 0 ? 'Every course already has its exam' : 'Suggest schedule: add every course that has no exam yet'}
                      aria-label="Suggest schedule: add every course that has no exam yet"
                      onClick={suggest}
                    >
                      <LightbulbIcon />
                    </button>
                  </div>
                )}
              </section>

              <div className={locked ? undefined : 'template-builder__grid'}>
                <ExamTimetable
                  type={type}
                  slots={slotsOf(type)}
                  days={days}
                  items={schedule.placements.filter((p) => matchesFilters(p.courseCode))}
                  renderItem={renderPlaced}
                  renderAdd={renderAdd}
                  ariaLabel={`${TYPE_LABELS[type]} schedule`}
                />
              </div>
            </>
          )}

          {tab === 'voting' && (
            <>
              <div className="exams__voting">
                <p className="exams__voting-text">{votingText || 'There are no results yet. They appear here once voting is on.'}</p>
                {canEdit && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={voting === 'OPEN'}
                    aria-label="Voting"
                    className={`switch${voting === 'OPEN' ? ' is-on' : ''}`}
                    disabled={switchDisabled}
                    title={switchTitle}
                    onClick={() => setConfirm(voting === 'OPEN' ? 'close' : 'open')}
                  >
                    <span className="switch__knob" aria-hidden="true" />
                  </button>
                )}
              </div>
              {voting !== 'NOT_STARTED' && (
                (results?.rows.length
                  ? <VoteResultsChart rows={results.rows} />
                  : <p className="exams__empty">{results ? 'No course can be voted on in this schedule.' : 'Loading results…'}</p>)
              )}
            </>
          )}

        </div>
      </article>

      {issues.length > 0 && (
        <ConfirmDialog
          idPrefix="exam-publish-issues"
          title="Fix before publishing"
          tone="dark"
          cancelLabel={null}
          confirmLabel={null}
          showClose
          onCancel={() => setIssues([])}
        >
          <ul className="template-builder__issues" aria-label="What is missing">
            {issues.map((line) => <li key={line} className="template-builder__issue">{line}</li>)}
          </ul>
        </ConfirmDialog>
      )}

      {/* Publish, turn voting on or off */}
      {confirmCopy && (
        <ConfirmDialog
          idPrefix="exam-confirm"
          title={confirmCopy.title}
          description={confirmCopy.description}
          tone={confirmCopy.tone}
          confirmLabel={confirmCopy.label}
          busy={busy}
          onCancel={() => setConfirm(null)}
          onConfirm={async () => {
            await confirmCopy.action();
            setConfirm(null);
          }}
        />
      )}

    </section>
  );
}
