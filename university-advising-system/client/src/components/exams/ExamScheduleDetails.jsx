import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import StatusText from '../common/StatusText/StatusText';
import Dropdown from '../common/Dropdown/Dropdown';
import ConfirmDialog from '../common/ConfirmDialog/ConfirmDialog';
import ExamTimetable from './ExamTimetable';
import VoteResultsTable from './VoteResultsTable';
import { VotingClosesText, useVotingEnd } from './VotingDeadline';
import DatePicker from '../common/DatePicker/DatePicker';
import TimePicker from '../common/TimePicker/TimePicker';
import { LightbulbIcon, PenIcon, SwapIcon } from '../common/Icons/Icons';
import { examScheduleService } from '../../services/examScheduleService';
import { useToast } from '../../context/ToastContext';
import { useSessionState } from '../../hooks/useSessionState';
import {
  TYPE_LABELS, STATE_LABELS, STATE_TONES, 
  formatExamDate, formatPeriod, slotsOf, slotTime, examDays, formatVotingClose, readVotingClose, localDate, shortPeriodWarning,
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
 * Reqs. 166-182 — one exam schedule. The Coordinator builds it on one grid (pick a course, hover a slot to add it, × to
 * remove, the swap icon to move it or exchange it with another), publishes the draft and starts voting until a deadline,
 * publishes the final version and sees the results; the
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
  const [moving, setMoving] = useState(''); // the course whose exam is being moved or swapped
  const [semester, setSemester] = useSessionState(`exams:${id}:semester`, '');
  const [courseType, setCourseType] = useSessionState(`exams:${id}:courseType`, '');
  const [confirm, setConfirm] = useState(null); // 'start' | 'open' | 'final'
  const [closing, setClosing] = useState({ date: '', time: '' }); // when voting closes
  const [issues, setIssues] = useState([]); // why a version cannot be published yet
  const [period, setPeriod] = useState(null); // { startDate, endDate } while the exam period is being changed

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

  // Read again after every change: a swap changes what each requested pair can still do.
  useEffect(() => { if (tab === 'voting') loadResults(); }, [tab, loadResults, schedule]);
  useVotingEnd(schedule?.votingEndsAt, load);
  useEffect(() => {
    if (!moving) return undefined;
    const onKeyDown = (event) => { if (event.key === 'Escape') setMoving(''); };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [moving]);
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

  // The exam on this day that `code` cannot share it with, or null when the day is free for it. `leaving` is a course
  // that is about to give up that day (in a swap).
  const clashOn = (code, date, leaving) => {
    for (const placed of schedule.placements) {
      if (placed.date !== date || placed.courseCode === code || placed.courseCode === leaving) continue;
      const pair = (schedule.conflictPairs || []).find((p) => p.courses.includes(code) && p.courses.includes(placed.courseCode));
      if (pair) return { ...pair, code: placed.courseCode };
    }
    return null;
  };

  const place = (date, slot) => run(() => examScheduleService.place(id, { courseCode: chosen.courseCode, date, slot }));
  const remove = (code) => run(() => examScheduleService.clear(id, code));

  // Moving and swapping: the swap icon picks an exam, then a slot takes it or another exam trades places with it.
  const movingMain = !locked && moving ? mainOf(moving) : null;
  const moveTo = async (date, slot) => {
    if (await run(() => examScheduleService.place(id, { courseCode: moving, date, slot }))) setMoving('');
  };
  const swapWith = async (code) => {
    if (await run(() => examScheduleService.swap(id, moving, code))) setMoving('');
  };
  const clashReason = (clash) => (clash.students
    ? `${clash.students} student${clash.students === 1 ? ' takes' : 's take'} both courses`
    : 'both are core courses of the same semester and major');
  const clashTitle = (clash) => (clash ? `One exam a day: ${clashReason(clash)}` : undefined);

  // Fills every course that has no exam yet; the Coordinator then changes what they like.
  const unplaced = schedule.courses.filter((course) => !course.placed).length;
  const suggest = async () => {
    setBusy(true);
    try {
      const next = await examScheduleService.suggest(id);
      setSchedule(next);
      const left = next.courses.filter((course) => !course.placed).map((course) => course.courseCode);
      if (left.length) showError(`No day without a clash for ${left.join(', ')}. Move other exams to free a day, then try again.`, 'Some courses were not added');
    } catch (err) {
      showError(err.response?.data?.message || 'A schedule could not be suggested. Try again in a moment.', 'Not saved');
    } finally {
      setBusy(false);
    }
  };

  // Hovering a slot offers the chosen course, until it is in the schedule (remove it first to add it somewhere else).
  // A second-chance slot offers it too: it places the paired final, which brings the second-chance midterm with it.
  const renderAdd = (date, slot) => {
    if (locked) return null;
    const target = slot.kind === mainKind ? slot.key : slot.pairedWith;
    const code = movingMain ? moving : chosen?.courseCode;
    if (!code) return null;
    if (movingMain ? movingMain.date === date && movingMain.slot === target : mainOf(code)) return null;
    // While moving, a slot that already holds an exam offers Swap on it instead.
    if (movingMain && schedule.placements.some((p) => p.date === date && p.slot === slot.key && matchesFilters(p.courseCode))) return null;
    const clash = clashOn(code, date);
    const action = movingMain ? 'Move' : 'Add';
    return (
      <button
        type="button"
        className="exams__add"
        disabled={busy || Boolean(clash)}
        title={clashTitle(clash)}
        aria-label={`${action} ${code}, ${formatExamDate(date)}, ${slotTime(type, slot.key)}`}
        onClick={() => (movingMain ? moveTo(date, target) : place(date, target))}
      >
        {clash ? `Clashes with ${clash.code}` : movingMain ? 'Move here' : `+ Add ${code}`}
      </button>
    );
  };

  // Under every other exam while one is being moved, shown on hover like Move here: trade places with it, unless that
  // would cause a clash for either course.
  const renderSwap = (item) => {
    const other = mainOf(item.courseCode);
    if (!movingMain || item.courseCode === moving || !other) return null;
    if (other.date === movingMain.date && other.slot === movingMain.slot) return null;
    const clash = clashOn(moving, other.date, item.courseCode) || clashOn(item.courseCode, movingMain.date, moving);
    return (
      <button
        type="button"
        className="exams__add exams__swap"
        disabled={busy || Boolean(clash)}
        title={clashTitle(clash)}
        aria-label={`Swap ${moving} with ${item.courseCode}`}
        onClick={() => swapWith(item.courseCode)}
      >
        {clash ? `Clashes with ${clash.code}` : 'Swap'}
      </button>
    );
  };

  const renderPlaced = (item) => {
    const clash = checks.clashes.find((c) => c.date === item.date && c.courses.includes(item.courseCode));
    return (
      <div
        className={`admin-slot-schedule__card ${item.kind === 'MAKEUP' ? 'is-tutorial' : 'is-lecture'}${clash ? ' exams__clash' : ''}${(movingMain ? moving : chosen?.courseCode) === item.courseCode ? ' exams__chosen' : ''}`}
        title={clash ? `${clash.courses.join(' and ')} are on the same day: ${clashReason(clash)}` : undefined}
      >
        <div className="admin-slot-schedule__card-header">
          <strong className="admin-slot-schedule__card-title">{item.courseCode}</strong>
          {!locked && (
            <span className="exams__card-tools">
              <button
                type="button"
                className={`admin-slot-schedule__card-delete${moving === item.courseCode ? ' exams__moving' : ''}`}
                title={moving === item.courseCode ? 'Cancel moving' : 'Move or swap exam'}
                aria-label={`Move or swap the exam of ${item.courseCode}`}
                aria-pressed={moving === item.courseCode}
                disabled={busy}
                onClick={() => setMoving(moving === item.courseCode ? '' : item.courseCode)}
              >
                <SwapIcon size={14} />
              </button>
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
            </span>
          )}
        </div>
        <span className="admin-slot-schedule__meta schedule-slots__slot-name">{item.courseName}</span>
        {semesterText(item.courseCode) && <span className="admin-slot-schedule__meta">{semesterText(item.courseCode)}</span>}
        {clash && <span className="admin-slot-schedule__meta exams__clash-note">Clash</span>}
        {renderSwap(item)}
      </div>
    );
  };

  // ── Publishing and voting ────────────────────────────────────────────────────
  // One switch in the head does each step: publish the draft and start voting, then publish the final version. It is on
  // and locked while voting is open, and gone once the final version is out. `ask` is the dialog it opens.
  const voting = schedule.voting;
  const step = voting === 'OPEN' ? { label: 'Voting open', hint: 'Voting closes by itself at its deadline' }
    : schedule.state === 'WORKING' ? { label: 'Publish draft and voting', ask: 'start' }
      : voting === 'NOT_STARTED' ? { label: 'Start voting', ask: 'open' } // a draft published without voting
        : { label: 'Publish final', ask: 'final' };
  const asksDuration = confirm === 'start' || confirm === 'open';
  // Turning the switch on asks to confirm, or says what is still missing.
  const turnOn = () => {
    setClosing({ date: '', time: '' });
    // Starting voting on a draft that is already out publishes nothing, so there is nothing to check.
    if (step.ask === 'open' || checks.ok) {
      setConfirm(step.ask);
      return;
    }
  // The dialog never scrolls, so long lists are cut short: the rest is on the page (the Course list, the red exams).
    const some = (codes) => (codes.length > 12 ? `${codes.slice(0, 12).join(', ')} and ${codes.length - 12} more` : codes.join(', '));
    const lines = [];
    if (checks.missing.length) lines.push(`${checks.missing.length} course${checks.missing.length === 1 ? ' has' : 's have'} no exam yet: ${some(checks.missing)}`);
    if (checks.unknown.length) lines.push(`Not part of this term's exam courses, remove: ${some(checks.unknown)}`);
    checks.clashes.slice(0, 3).forEach((c) => lines.push(`${c.courses.join(' and ')} are both on ${formatExamDate(c.date)}: ${clashReason(c)}`));
    const more = checks.clashes.length - 3;
    if (more > 0) lines.push(`${more} more clash${more === 1 ? '' : 'es'}, marked in red on the schedule`);
    setIssues(lines);
  };

  // ── Exam period ──────────────────────────────────────────────────────────────
  // The dialog says why a period cannot be saved, and warns (without blocking) when it has too few days for the core
  // courses. The server checks the same limits.
  const periodDialog = (() => {
    if (!period) return null;
    const { startDate, endDate } = period;
    const dayCount = endDate >= startDate ? examDays(startDate, endDate).length : 0;
    const outside = [...new Set([...schedule.placements, ...(schedule.draftPlacements || [])]
      .filter((p) => p.date < startDate || p.date > endDate)
      .map((p) => p.courseCode))];
    let problem = '';
    if (endDate < startDate) problem = 'The last exam date must be on or after the first.';
    else if ([startDate, endDate].some((date) => new Date(`${date}T00:00:00Z`).getUTCDay() === 5)) problem = 'Exam dates fall Saturday to Thursday, never on a Friday.';
    else if (outside.length) {
      const some = outside.length > 6 ? `${outside.slice(0, 6).join(', ')} and ${outside.length - 6} more` : outside.join(', ');
      problem = `${some} ${outside.length === 1 ? 'has an exam' : 'have exams'} on days you are removing. Move ${outside.length === 1 ? 'it' : 'them'} first.`;
    }
    return {
      dayCount,
      problem,
      warning: problem ? '' : shortPeriodWarning(dayCount, schedule.minimumDays),
      unchanged: startDate === schedule.startDate && endDate === schedule.endDate,
      min: schedule.termStart ? String(schedule.termStart).slice(0, 10) : undefined,
      max: schedule.termEnd ? String(schedule.termEnd).slice(0, 10) : undefined,
    };
  })();
  const savePeriod = async () => {
    if (await run(() => examScheduleService.updatePeriod(id, period))) setPeriod(null);
  };

  // ── Voting tab ───────────────────────────────────────────────────────────────
  const closedAt = schedule.votingClosesAt ? ` on ${formatVotingClose(schedule.votingClosesAt)}` : '';
  const votingText = {
    OPEN: (
      <>
        Voting is on. Students can ask to swap the exams of their registered courses.
        {schedule.votingEndsAt && <><br /><VotingClosesText endsAt={schedule.votingEndsAt} /></>}
      </>
    ),
    CLOSED: `Voting closed${closedAt}.${canEdit && !schedule.locked ? ' Apply the swaps you want below or move exams on the Schedule tab, then publish the final version.' : ''}`,
  }[voting];

  const readClosing = () => readVotingClose(closing.date, closing.time, schedule.deadlines?.final);
  const length = readClosing();
  const confirmCopy = {
    start: {
      title: 'Publish the draft and start voting?',
      description: 'Students and advisors can see the schedule and everyone is notified. Voting cannot be closed early or extended, and each student has one vote. Students stop seeing the draft when voting closes.',
      label: 'Publish and Start Voting',
      tone: 'primary',
      action: (minutes) => run(() => examScheduleService.publishDraft(id, minutes), { title: 'Draft published and voting is on', message: 'Everyone was told that voting has started.' }),
    },
    final: {
      title: 'Publish the final version?',
      description: 'Students and advisors see the final schedule and everyone is notified. After this the schedule cannot change.',
      label: 'Publish Final',
      tone: 'primary',
      action: () => run(() => examScheduleService.publishFinal(id), { title: 'Final version published', message: 'Everyone was told that the final exam schedule is published.' }),
    },
    open: {
      title: 'Start voting?',
      description: 'Everyone is notified. Voting can be turned on once only and cannot be closed early or extended. Each student has one vote.',
      label: 'Start Voting',
      tone: 'primary',
      action: (minutes) => run(() => examScheduleService.openVoting(id, minutes), { title: 'Voting is on', message: 'Everyone was told that voting has started.' }),
    },
  }[confirm];

  return (
    <section className="acct-page exams">
      <article className="acct-card">
        <div className="exams__head">
          <div>
            <h3 className="exams__title">{TYPE_LABELS[type]} · {schedule.termName}</h3>
            <div className="exams__period">
              <p className="exams__meta">{formatPeriod(schedule)}</p>
              {canEdit && !schedule.locked && (
                <button
                  type="button"
                  className="icon-btn"
                  title={voting === 'OPEN' ? 'The period cannot change while voting is open' : 'Edit exam period'}
                  aria-label="Edit exam period"
                  disabled={busy || voting === 'OPEN'}
                  onClick={() => setPeriod({ startDate: schedule.startDate, endDate: schedule.endDate })}
                >
                  <PenIcon />
                </button>
              )}
            </div>
          </div>
          {(canEdit ? schedule.state === 'FINAL_PUBLISHED' : schedule.state !== 'WORKING') && <StatusText tone={STATE_TONES[schedule.state]}>{STATE_LABELS[schedule.state]}</StatusText>}
          {canEdit && schedule.state !== 'FINAL_PUBLISHED' && (
            <div className="exams__publish">
              <span id="exam-step">{step.label}</span>
              <button
                type="button"
                role="switch"
                aria-checked={voting === 'OPEN'}
                aria-labelledby="exam-step"
                className={`switch${voting === 'OPEN' ? ' is-on' : ''}`}
                disabled={busy || !step.ask}
                title={step.hint}
                onClick={turnOn}
              >
                <span className="switch__knob" aria-hidden="true" />
              </button>
            </div>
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

              {movingMain && (
                <p className="exams__voting-text" role="status">
                  Moving {moving}. Choose <strong>Move here</strong> in an empty slot, or <strong>Swap</strong> on another exam.{' '}
                  <button type="button" className="exams__cancel-move" onClick={() => setMoving('')}>Cancel</button>
                </p>
              )}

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
              {(voting === 'NOT_STARTED' || !results) && <p className="exams__voting-text">{votingText || 'There are no results yet. They appear here once voting is on.'}</p>}
              {voting !== 'NOT_STARTED' && (
                (results ? (
                  <VoteResultsTable
                    intro={<p className="exams__voting-text">{votingText}</p>}
                    type={type}
                    rows={results.rows}
                    voting={voting}
                    canApply={!locked && voting === 'CLOSED'}
                    busy={busy}
                    onSwap={(courseA, courseB) => run(() => examScheduleService.swap(id, courseA, courseB))}
                  />
                ) : <p className="exams__empty">Loading results…</p>)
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

      {periodDialog && (
        <ConfirmDialog
          idPrefix="exam-period"
          title="Edit exam period"
          tone="primary"
          confirmLabel={busy ? 'Saving…' : 'Save'}
          confirmDisabled={busy || periodDialog.unchanged || Boolean(periodDialog.problem)}
          showClose
          busy={busy}
          error={periodDialog.problem}
          onCancel={() => setPeriod(null)}
          onConfirm={savePeriod}
        >
          <div className="exams__dates">
            {[['startDate', 'First exam date', periodDialog.min], ['endDate', 'Last exam date', period.startDate]].map(([key, label, min]) => (
              <div className="confirm-dialog__group" key={key}>
                <span className="confirm-dialog__label">{label}</span>
                <DatePicker closeOnClick ariaLabel={label} value={period[key]} min={min} max={periodDialog.max} clearable={false} onChange={(value) => setPeriod((prev) => ({ ...prev, [key]: value }))} />
              </div>
            ))}
          </div>
          <p className="exams__period-note">{periodDialog.dayCount} exam day{periodDialog.dayCount === 1 ? '' : 's'}</p>
          {periodDialog.warning && <p className="exams__period-note exams__period-note--warning" role="status">{periodDialog.warning}</p>}
        </ConfirmDialog>
      )}

      {/* Publish the draft and start voting, or publish the final version */}
      {confirmCopy && (
        <ConfirmDialog
          idPrefix="exam-confirm"
          title={confirmCopy.title}
          description={confirmCopy.description}
          tone={confirmCopy.tone}
          confirmLabel={confirmCopy.label}
          busy={busy}
          confirmDisabled={asksDuration && !length.minutes}
          error={asksDuration ? length.error : ''}
          onCancel={() => setConfirm(null)}
          onConfirm={async () => {
            // Read again at the click: the dialog may have been open for a while.
            const { minutes } = asksDuration ? readClosing() : {};
            if (asksDuration && !minutes) {
              setClosing((prev) => ({ ...prev }));
              return;
            }
            await confirmCopy.action(minutes);
            setConfirm(null);
          }}
        >
          {asksDuration && (
            <fieldset className="exams__duration">
              <legend>Voting closes</legend>
              <div className="exams__dates">
                <DatePicker ariaLabel="Voting closing date" value={closing.date} min={localDate(Date.now())} max={localDate(Date.now() + 48 * 60 * 60 * 1000)} clearable={false} onChange={(date) => setClosing((prev) => ({ ...prev, date }))} />
                <TimePicker ariaLabel="Voting closing time" value={closing.time} clearable={false} onChange={(time) => setClosing((prev) => ({ ...prev, time }))} />
              </div>
              <p>From 2 minutes to 48 hours from now.</p>
            </fieldset>
          )}
        </ConfirmDialog>
      )}

    </section>
  );
}
