import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import Table from '../common/Table/Table';
import StatusText from '../common/StatusText/StatusText';
import Dropdown from '../common/Dropdown/Dropdown';
import Filter from '../common/Filter/Filter';
import ConfirmDialog from '../common/ConfirmDialog/ConfirmDialog';
import ExamTimetable from './ExamTimetable';
import { PenIcon, SwapIcon, TrashIcon } from '../common/Icons/Icons';
import { examScheduleService } from '../../services/examScheduleService';
import { useToast } from '../../context/ToastContext';
import { useSessionState } from '../../hooks/useSessionState';
import {
  TYPE_LABELS, STATE_LABELS, STATE_TONES, VOTING_LABELS, VOTING_TONES, DECISION_LABELS, DECISION_TONES, ACTION_LABELS,
  formatExamDate, formatPeriod, formatDateTime, slotsOf, slotTime, slotOf, examsOfCourse, byCode,
} from '../../utils/examFormat';
import '../common/ProfileView/AccountProfileView.css';
import '../common/SlotChangeRequests/slotChangeRequestAccount.css';
import '../common/SlotChangeRequests/slotChangeRequests.css';
import './exams.css';

const TABS = [['courses', 'Courses'], ['timetable', 'Timetable'], ['voting', 'Voting'], ['history', 'History']];

const HISTORY_ACTIONS = [{ value: '', label: 'All' }, ...Object.entries(ACTION_LABELS).map(([value, label]) => ({ value, label }))];

/** The dates of the period the Coordinator can place an exam on: every day from the first to the last, never a Friday. */
function examDays(startDate, endDate) {
  const days = [];
  const day = new Date(`${startDate}T00:00:00Z`);
  const last = new Date(`${endDate}T00:00:00Z`);
  while (day <= last) {
    if (day.getUTCDay() !== 5) days.push(day.toISOString().slice(0, 10));
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return days;
}

const placeText = (type, placement) => (placement ? `${formatExamDate(placement.date)}, ${slotTime(type, placement.slot)}` : '');

/**
 * Reqs. 156-175 — one exam schedule. The Coordinator builds it (place, move, swap, clear), publishes the draft and the
 * final version, turns voting on and off and decides on the results; the Administrator sees exactly the same, read only
 * (`canEdit` is false: no icons, no buttons, no switch).
 */
export default function ExamScheduleDetails({ canEdit = false }) {
  const { id } = useParams();
  const { showSuccess, showError } = useToast();
  const [schedule, setSchedule] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useSessionState(`exams:${id}:tab`, 'courses');
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState(null);
  const [history, setHistory] = useState(null);
  const [historyAction, setHistoryAction] = useSessionState(`exams:${id}:action`, '');
  const [historySearch, setHistorySearch] = useSessionState(`exams:${id}:search`, '');
  const [placing, setPlacing] = useState(null); // { course, date, slot }
  const [swapping, setSwapping] = useState(null); // { course, other }
  const [clearing, setClearing] = useState(null);
  const [confirm, setConfirm] = useState(null); // 'draft' | 'final' | 'open' | 'close'
  const [deciding, setDeciding] = useState(null); // { row, decision, note }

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

  const loadHistory = useCallback(async () => {
    try {
      setHistory(await examScheduleService.history({ schedule: id, action: historyAction || undefined, q: historySearch.trim() || undefined }));
    } catch (err) {
      setHistory([]);
    }
  }, [id, historyAction, historySearch]);

  useEffect(() => { if (tab === 'voting') loadResults(); }, [tab, loadResults, schedule?.voting, schedule?.state, schedule?.decisions]);
  useEffect(() => {
    if (tab !== 'history') return undefined;
    const timer = window.setTimeout(loadHistory, 250);
    return () => window.clearTimeout(timer);
  }, [tab, loadHistory, schedule?.state, schedule?.voting, schedule?.placements]);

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
  const placedRows = useMemo(
    () => (schedule ? schedule.courses.filter((c) => c.placed).sort((a, b) => byCode(a.courseCode, b.courseCode)) : []),
    [schedule]
  );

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
  const draftBlocked = !checks.ok;

  // ── Courses tab ─────────────────────────────────────────────────────────────
  const courseColumns = [
    { key: 'courseCode', title: 'Course Code', nowrap: true, width: '13%' },
    { key: 'courseName', title: 'Course Name', width: type === 'FINAL' ? '24%' : '30%' },
    { key: 'date', title: type === 'FINAL' ? 'Final Date' : 'Midterm Date', nowrap: true, width: '17%' },
    { key: 'time', title: type === 'FINAL' ? 'Final Time' : 'Midterm Time', nowrap: true, width: '14%' },
    ...(type === 'FINAL' ? [{ key: 'makeup', title: 'Second-Chance Midterm', nowrap: true, width: '16%' }] : []),
    ...(locked ? [] : [{
      key: 'actions',
      title: 'Actions',
      nowrap: true,
      width: '14%',
      render: (_, row) => (
        <div className="template-list__actions">
          <button
            type="button"
            className="icon-btn icon-btn--lg"
            title={row.placed ? 'Move the exam' : 'Place the exam'}
            aria-label={`${row.placed ? 'Move' : 'Place'} the exam of ${row.courseCode}`}
            disabled={busy}
            onClick={() => setPlacing({ course: row, date: row.main?.date || '', slot: row.main?.slot || '' })}
          >
            {row.placed ? <PenIcon /> : '+'}
          </button>
          {row.placed && (
            <button
              type="button"
              className="icon-btn icon-btn--lg"
              title="Swap with another course"
              aria-label={`Swap the exam of ${row.courseCode} with another course`}
              disabled={busy || placedRows.length < 2}
              onClick={() => setSwapping({ course: row, other: '' })}
            >
              <SwapIcon />
            </button>
          )}
          {row.placed && (
            <button
              type="button"
              className="icon-btn icon-btn--lg is-danger"
              title="Clear the exam"
              aria-label={`Clear the exam of ${row.courseCode}`}
              disabled={busy}
              onClick={() => setClearing(row)}
            >
              <TrashIcon />
            </button>
          )}
        </div>
      ),
    }]),
  ];
  const courseRows = schedule.courses.map((course) => {
    const { main, makeup } = examsOfCourse(type, schedule.placements, course.courseCode);
    return {
      ...course,
      main,
      date: main ? formatExamDate(main.date) : '—',
      time: main ? slotTime(type, main.slot) : '—',
      makeup: makeup ? slotTime(type, makeup.slot) : '—',
    };
  });

  const checksBox = !schedule.locked && (
    <div className={`exams__checks${checks.ok ? ' is-ok' : ''}`} role="status">
      {checks.ok ? (
        <p>Every course has its exam and no student has two exams in the same slot.</p>
      ) : (
        <>
          <p>Publishing is blocked until these are fixed:</p>
          <ul>
            {checks.missing.length > 0 && <li>{checks.missing.length} course{checks.missing.length === 1 ? ' has' : 's have'} no exam yet ({checks.missing.slice(0, 6).join(', ')}{checks.missing.length > 6 ? ', …' : ''}).</li>}
            {checks.unknown.length > 0 && <li>{checks.unknown.join(', ')} {checks.unknown.length === 1 ? 'is' : 'are'} no longer offered in the term: clear {checks.unknown.length === 1 ? 'its' : 'their'} exam.</li>}
            {checks.clashes.map((clash) => (
              <li key={`${clash.date}-${clash.slot}-${clash.courses.join()}`}>
                {clash.courses.join(' and ')} share {formatExamDate(clash.date)}, {slotTime(type, clash.slot)}: {clash.students} student{clash.students === 1 ? ' is' : 's are'} registered in both.
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );

  // ── Voting tab ───────────────────────────────────────────────────────────────
  const voting = schedule.voting;
  const switchDisabled = !canEdit || busy || schedule.locked || (voting === 'NOT_STARTED' && schedule.state === 'WORKING') || voting === 'CLOSED';
  const switchTitle = !canEdit ? 'Only the Coordinator turns voting on and off'
    : schedule.locked ? 'The final version is published'
      : voting === 'CLOSED' ? 'Voting was used once and is closed for good'
        : (voting === 'NOT_STARTED' && schedule.state === 'WORKING') ? 'Publish the draft version first'
          : voting === 'OPEN' ? 'Turn voting off' : 'Turn voting on';
  const votingText = {
    NOT_STARTED: 'Voting is off. Turn it on to let students ask for exams to be moved to another slot. Everyone is notified, and voting can be turned on once only.',
    OPEN: 'Voting is on. Students can ask for the exams of their registered courses to be moved. Turn it off to see the final results and decide.',
    CLOSED: 'Voting is closed for good. Decide which exams to keep and which to change, then publish the final version.',
  }[voting];

  const resultColumns = [
    { key: 'courseCode', title: 'Course Code', nowrap: true, width: '12%' },
    { key: 'courseName', title: 'Course Name', width: '24%' },
    { key: 'when', title: 'Exam', nowrap: true, width: '22%' },
    { key: 'registered', title: 'Registered', nowrap: true, width: '9%' },
    { key: 'requests', title: 'Move Requests', nowrap: true, width: '10%' },
    { key: 'percent', title: 'Share', nowrap: true, width: '8%', render: (value) => `${value}%` },
    { key: 'decision', title: 'Decision', nowrap: true, width: '10%', render: (value) => <StatusText tone={DECISION_TONES[value]}>{DECISION_LABELS[value]}</StatusText> },
    ...(canEdit && !schedule.locked && voting === 'CLOSED' ? [{
      key: 'actions',
      title: 'Actions',
      nowrap: true,
      render: (_, row) => (row.requests > 0 ? (
        <div className="template-list__actions">
          <button
            type="button"
            className="icon-btn icon-btn--lg"
            title="Keep or change this exam"
            aria-label={`Decide on the exam of ${row.courseCode}`}
            disabled={busy}
            onClick={() => setDeciding({ row, decision: row.decision === 'PENDING' ? '' : row.decision, note: row.note || '' })}
          >
            <PenIcon />
          </button>
        </div>
      ) : null),
    }] : []),
  ];
  const resultRows = results
    ? [...results.rows]
      .sort((a, b) => b.requests - a.requests || byCode(a.courseCode, b.courseCode))
      .map((row) => ({ ...row, when: row.date ? `${formatExamDate(row.date)}, ${slotTime(type, row.slot)}` : '—' }))
    : [];

  // ── History tab ──────────────────────────────────────────────────────────────
  const historyColumns = [
    { key: 'createdAt', title: 'Date', nowrap: true, width: '19%', render: (value) => formatDateTime(value) },
    { key: 'action', title: 'Action', nowrap: true, width: '19%', render: (value) => ACTION_LABELS[value] || value },
    { key: 'courseCode', title: 'Course', nowrap: true, width: '11%', render: (value) => value || '—' },
    {
      key: 'change',
      title: 'Change',
      render: (_, entry) => {
        const before = entry.before?.date ? `${formatExamDate(entry.before.date)}, ${slotTime(type, entry.before.slot)}` : '';
        const after = entry.after?.date ? `${formatExamDate(entry.after.date)}, ${slotTime(type, entry.after.slot)}` : '';
        const text = before && after ? `${before} → ${after}` : (after || before);
        const parts = [text, entry.version ? `Version ${entry.version}` : '', entry.note].filter(Boolean);
        return parts.length ? parts.join(' · ') : '—';
      },
    },
    { key: 'actor', title: 'By', width: '22%', render: (_, entry) => `${entry.actor?.fullName || '—'}${entry.actor?.role ? ` (${entry.actor.role.charAt(0)}${entry.actor.role.slice(1).toLowerCase()})` : ''}` },
  ];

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

  const placeSlots = slotsOf(type).filter((slot) => slot.kind === (type === 'FINAL' ? 'FINAL' : 'MIDTERM'));
  const slotLabel = (slot) => {
    if (type !== 'FINAL') return `${slot.start} – ${slot.end}`;
    const makeup = slotOf(type, slot.pairedWith || (slot.key === 'F2' ? 'F1' : 'F4'));
    return `${slot.start} – ${slot.end} (second-chance midterm ${makeup.start} – ${makeup.end})`;
  };

  return (
    <section className="acct-page exams">
      <article className="acct-card">
        <div className="exams__head">
          <div>
            <h3 className="exams__title">{TYPE_LABELS[type]} · {schedule.termName}</h3>
            <p className="exams__meta">
              Exam period {formatPeriod(schedule)}
              {schedule.deadlines.draft ? ` · Draft version by ${formatDateTime(schedule.deadlines.draft).split(',').slice(0, 2).join(',')}` : ''}
              {schedule.deadlines.final ? ` · Final version by ${formatDateTime(schedule.deadlines.final).split(',').slice(0, 2).join(',')}` : ''}
            </p>
          </div>
          <div className="exams__head-side">
            <StatusText tone={STATE_TONES[schedule.state]}>{STATE_LABELS[schedule.state]}</StatusText>
            {canEdit && schedule.state === 'WORKING' && (
              <button
                type="button"
                className="slot-request__btn slot-request__btn--primary"
                disabled={busy || draftBlocked}
                title={draftBlocked ? 'Fix the checks first' : undefined}
                onClick={() => setConfirm('draft')}
              >
                Publish Draft
              </button>
            )}
            {canEdit && schedule.state === 'DRAFT_PUBLISHED' && (
              <button
                type="button"
                className="slot-request__btn slot-request__btn--primary"
                disabled={busy || draftBlocked || voting === 'OPEN'}
                title={voting === 'OPEN' ? 'Turn voting off first' : (draftBlocked ? 'Fix the checks first' : undefined)}
                onClick={() => setConfirm('final')}
              >
                Publish Final
              </button>
            )}
          </div>
        </div>

        {checksBox}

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
          {tab === 'courses' && (
            <Table
              columns={courseColumns}
              data={courseRows}
              keyField="courseCode"
              minWidth={860}
              emptyMessage="This term has no published course offerings, so there is nothing to schedule."
            />
          )}

          {tab === 'timetable' && (
            <ExamTimetable type={type} placements={schedule.placements} days={days} ariaLabel={`${TYPE_LABELS[type]} timetable`} />
          )}

          {tab === 'voting' && (
            <>
              <div className="exams__voting">
                <p className="exams__voting-text">{votingText}</p>
                <div className="exams__voting-control">
                  <StatusText tone={VOTING_TONES[voting]}>{VOTING_LABELS[voting]}</StatusText>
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
              </div>
              {results && voting !== 'NOT_STARTED' && (
                <p className="exams__summary">{results.voters} of {results.registeredStudents} registered students have voted.</p>
              )}
              {voting === 'NOT_STARTED' ? (
                <p className="exams__empty">There are no results yet. They appear here once voting is on.</p>
              ) : (
                <Table columns={resultColumns} data={resultRows} keyField="courseCode" minWidth={960} emptyMessage="No results yet." />
              )}
            </>
          )}

          {tab === 'history' && (
            <>
              <section className="slot-requests__filters filter-bar" aria-label="History filters">
                <div className="filter-bar__field filter-bar__field--grow">
                  <label htmlFor="exam-history-search">Search</label>
                  <input
                    id="exam-history-search"
                    type="search"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Course code or staff name"
                    autoComplete="off"
                  />
                </div>
                <Filter className="filter-bar__field filter-bar__field--fixed exams__event" label="Event" options={HISTORY_ACTIONS} selected={historyAction} onChange={setHistoryAction} />
              </section>
              <Table
                columns={historyColumns}
                data={(history || []).map((entry) => ({ ...entry, change: '' }))}
                keyField="_id"
                minWidth={860}
                emptyMessage={history ? 'No changes have been recorded yet.' : 'Loading history…'}
              />
            </>
          )}
        </div>
      </article>

      {/* Place or move one exam */}
      {placing && (
        <ConfirmDialog
          idPrefix="place-exam"
          title={`${placing.course.placed ? 'Move' : 'Place'} the exam of ${placing.course.courseCode}`}
          description={type === 'FINAL' ? 'A final is placed at 11:00 or 14:30, and its second-chance midterm goes with it on the same day.' : 'A midterm is 2 hours. Exam days are Saturday to Thursday.'}
          tone="primary"
          confirmLabel={placing.course.placed ? 'Move' : 'Place'}
          confirmDisabled={!placing.date || !placing.slot || busy}
          showClose
          busy={busy}
          onCancel={() => setPlacing(null)}
          onConfirm={async () => {
            if (await run(() => examScheduleService.place(id, { courseCode: placing.course.courseCode, date: placing.date, slot: placing.slot }))) setPlacing(null);
          }}
        >
          <div className="confirm-dialog__group">
            <span className="confirm-dialog__label">Date</span>
            <Dropdown ariaLabel="Exam date" placeholder="Choose a date" options={days.map((day) => ({ value: day, label: formatExamDate(day) }))} value={placing.date} noun="exam days" onChange={(date) => setPlacing((prev) => ({ ...prev, date }))} />
          </div>
          <div className="confirm-dialog__group">
            <span className="confirm-dialog__label">Time slot</span>
            <Dropdown ariaLabel="Time slot" placeholder="Choose a time slot" options={placeSlots.map((slot) => ({ value: slot.key, label: slotLabel(slot) }))} value={placing.slot} onChange={(slot) => setPlacing((prev) => ({ ...prev, slot }))} />
          </div>
        </ConfirmDialog>
      )}

      {/* Swap two exams */}
      {swapping && (
        <ConfirmDialog
          idPrefix="swap-exam"
          title={`Swap the exam of ${swapping.course.courseCode}`}
          description="The two courses exchange their dates and time slots."
          tone="primary"
          confirmLabel="Swap"
          confirmDisabled={!swapping.other || busy}
          showClose
          busy={busy}
          onCancel={() => setSwapping(null)}
          onConfirm={async () => {
            if (await run(() => examScheduleService.swap(id, { courseA: swapping.course.courseCode, courseB: swapping.other }))) setSwapping(null);
          }}
        >
          <div className="confirm-dialog__group">
            <span className="confirm-dialog__label">Swap with</span>
            <Dropdown
              ariaLabel="Swap with"
              placeholder="Choose a course"
              noun="courses"
              options={placedRows
                .filter((c) => c.courseCode !== swapping.course.courseCode)
                .map((c) => ({ value: c.courseCode, label: `${c.courseCode} · ${placeText(type, examsOfCourse(type, schedule.placements, c.courseCode).main)}` }))}
              value={swapping.other}
              onChange={(other) => setSwapping((prev) => ({ ...prev, other }))}
            />
          </div>
        </ConfirmDialog>
      )}

      {/* Clear an exam */}
      {clearing && (
        <ConfirmDialog
          idPrefix="clear-exam"
          title={`Clear the exam of ${clearing.courseCode}?`}
          description="The course goes back to having no exam in this schedule."
          tone="danger"
          confirmLabel="Clear"
          busy={busy}
          onCancel={() => setClearing(null)}
          onConfirm={async () => {
            const row = clearing;
            setClearing(null);
            await run(() => examScheduleService.clear(id, row.courseCode));
          }}
        />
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

      {/* Keep or change an exam after voting */}
      {deciding && (
        <ConfirmDialog
          idPrefix="decide-exam"
          title={`Decide on the exam of ${deciding.row.courseCode}`}
          description={`${deciding.row.requests} of ${deciding.row.registered} registered students asked for it to be moved. To change it, first move or swap the exam on the Courses tab, then record the change here.`}
          tone="primary"
          confirmLabel="Save Decision"
          confirmDisabled={!deciding.decision || busy}
          showClose
          busy={busy}
          onCancel={() => setDeciding(null)}
          onConfirm={async () => {
            const target = deciding;
            const ok = await run(() => examScheduleService.decide(id, target.row.courseCode, { decision: target.decision, note: target.note }));
            if (ok) setDeciding(null);
          }}
        >
          <div className="confirm-dialog__group" role="radiogroup" aria-label="Decision">
            {[['KEPT', 'Keep the exam where it is'], ['CHANGED', 'Change the exam (it has been moved)']].map(([value, label]) => (
              <label key={value} className={`confirm-dialog__option${deciding.decision === value ? ' is-selected' : ''}`}>
                <input type="radio" name="exam-decision" checked={deciding.decision === value} onChange={() => setDeciding((prev) => ({ ...prev, decision: value }))} />
                <span><strong>{label}</strong></span>
              </label>
            ))}
          </div>
          <div className="confirm-dialog__group">
            <label className="confirm-dialog__label" htmlFor="exam-decision-note">Note (optional)</label>
            <textarea id="exam-decision-note" className="exams__dialog-note" value={deciding.note} maxLength={500} onChange={(e) => setDeciding((prev) => ({ ...prev, note: e.target.value }))} />
          </div>
        </ConfirmDialog>
      )}
    </section>
  );
}
