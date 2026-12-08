import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import StatusText from '../common/StatusText/StatusText';
import Dropdown from '../common/Dropdown/Dropdown';
import ConfirmDialog from '../common/ConfirmDialog/ConfirmDialog';
import ExamTimetable from './ExamTimetable';
import VoteResultsChart from './VoteResultsChart';
import { VotingClosesText, useVotingEnd } from './VotingDeadline';
import { LightbulbIcon, SwapIcon } from '../common/Icons/Icons';
import { examScheduleService } from '../../services/examScheduleService';
import { useToast } from '../../context/ToastContext';
import { useSessionState } from '../../hooks/useSessionState';
import {
  TYPE_LABELS, STATE_LABELS, STATE_TONES, 
  formatExamDate, formatPeriod, slotsOf, slotTime, examDays, formatVotingClose, readVotingDuration,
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
  const [duration, setDuration] = useState({ hours: '', minutes: '' }); // how long voting stays open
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

  // The course some students share with `code` in this slot, or null when it can go there. `leaving` is a course that
  // is about to give up that slot (in a swap).
  const clashIn = (code, date, slot, leaving) => {
    for (const placed of schedule.placements) {
      if (placed.date !== date || placed.slot !== slot || placed.courseCode === code || placed.courseCode === leaving) continue;
      const pair = (schedule.sharedStudents || []).find((p) => p.courses.includes(code) && p.courses.includes(placed.courseCode));
      if (pair) return { code: placed.courseCode, students: pair.students };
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
  const studentsTitle = (clash) => (clash ? `${clash.students} student${clash.students === 1 ? ' takes' : 's take'} both courses` : undefined);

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
    if (locked) return null;
    const target = slot.kind === mainKind ? slot.key : slot.pairedWith;
    const code = movingMain ? moving : chosen?.courseCode;
    if (!code) return null;
    if (movingMain ? movingMain.date === date && movingMain.slot === target : mainOf(code)) return null;
    // While moving, a slot that already holds an exam offers Swap on it instead.
    if (movingMain && schedule.placements.some((p) => p.date === date && p.slot === slot.key && matchesFilters(p.courseCode))) return null;
    const clash = clashIn(code, date, target);
    const action = movingMain ? 'Move' : 'Add';
    return (
      <button
        type="button"
        className="exams__add"
        disabled={busy || Boolean(clash)}
        title={studentsTitle(clash)}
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
    const clash = clashIn(moving, other.date, other.slot, item.courseCode) || clashIn(item.courseCode, movingMain.date, movingMain.slot, moving);
    return (
      <button
        type="button"
        className="exams__add exams__swap"
        disabled={busy || Boolean(clash)}
        title={studentsTitle(clash)}
        aria-label={`Swap ${moving} with ${item.courseCode}`}
        onClick={() => swapWith(item.courseCode)}
      >
        {clash ? `Clashes with ${clash.code}` : 'Swap'}
      </button>
    );
  };

  const renderPlaced = (item) => {
    const clash = checks.clashes.find((c) => c.date === item.date && c.slot === item.slot && c.courses.includes(item.courseCode));
    return (
      <div
        className={`admin-slot-schedule__card ${item.kind === 'MAKEUP' ? 'is-tutorial' : 'is-lecture'}${clash ? ' exams__clash' : ''}${(movingMain ? moving : chosen?.courseCode) === item.courseCode ? ' exams__chosen' : ''}`}
        title={clash ? `${clash.courses.join(' and ')} clash: ${clash.students} student${clash.students === 1 ? ' takes' : 's take'} both` : undefined}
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
    setDuration({ hours: '', minutes: '' });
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
    checks.clashes.slice(0, 3).forEach((c) => lines.push(`${c.courses.join(' and ')} clash on ${formatExamDate(c.date)}, ${slotTime(type, c.slot)} (${c.students} student${c.students === 1 ? '' : 's'})`));
    const more = checks.clashes.length - 3;
    if (more > 0) lines.push(`${more} more clash${more === 1 ? '' : 'es'}, marked in red on the schedule`);
    setIssues(lines);
  };

  // ── Voting tab ───────────────────────────────────────────────────────────────
  const closedAt = schedule.votingClosesAt ? ` on ${formatVotingClose(schedule.votingClosesAt)}` : '';
  const votingText = {
    OPEN: (
      <>
        Voting is on. Students can ask for the exams of their registered courses to be moved.
        {schedule.votingEndsAt && <> <VotingClosesText endsAt={schedule.votingEndsAt} /></>}
      </>
    ),
    CLOSED: `Voting closed${closedAt}. Move the exams you want to change on the Schedule tab, then publish the final version.`,
  }[voting];

  const length = readVotingDuration(duration.hours, duration.minutes, schedule.deadlines?.final);
  const confirmCopy = {
    start: {
      title: 'Publish the draft and start voting?',
      description: 'Students and advisors can see the schedule and everyone is notified. Voting cannot be closed early or extended, and each student has one vote. Students stop seeing the draft when voting closes.',
      label: 'Publish and Start Voting',
      tone: 'primary',
      action: () => run(() => examScheduleService.publishDraft(id, length.minutes), { title: 'Draft published and voting is on', message: 'Everyone was told that voting has started.' }),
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
      action: () => run(() => examScheduleService.openVoting(id, length.minutes), { title: 'Voting is on', message: 'Everyone was told that voting has started.' }),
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
              <p className="exams__voting-text">{votingText || 'There are no results yet. They appear here once voting is on.'}</p>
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
            await confirmCopy.action();
            setConfirm(null);
          }}
        >
          {asksDuration && (
            <fieldset className="exams__duration">
              <legend>Voting closes after</legend>
              <div className="exams__duration-fields">
                {[['hours', '24'], ['minutes', '30']].map(([key, example]) => (
                  <label key={key}>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={2}
                      placeholder={example}
                      autoFocus={key === 'hours'}
                      value={duration[key]}
                      onChange={(event) => setDuration((prev) => ({ ...prev, [key]: event.target.value.trim() }))}
                    />
                    {key}
                  </label>
                ))}
              </div>
              <p>{length.minutes ? `Closes ${formatVotingClose(Date.now() + length.minutes * 60 * 1000)}` : 'From 2 minutes to 48 hours.'}</p>
            </fieldset>
          )}
        </ConfirmDialog>
      )}

    </section>
  );
}
