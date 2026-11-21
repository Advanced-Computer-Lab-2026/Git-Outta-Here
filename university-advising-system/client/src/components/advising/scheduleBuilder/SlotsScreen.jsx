// Requirements 75-81: Slots page of the advising schedule builder
// A top card with the course dropdown on the left and Save draft beside the review action on the right,
// then two weekly grids laid out like the group-schedule (template) builder: Available slots of the
// selected course and the student's Schedule. Clicking an available slot assigns it, or replaces the
// course's slot of the same component; × on a scheduled slot removes it. Validation issues are listed
// under the Schedule grid. The student's latest scheduling preferences show as lines on the axes
// of the Available grid (green for preferred days and times, red for avoided ones); a Student
// preferences card before that grid lists their priority order, ideal days off, preferred groups, note
// and last update.
import React, { useEffect, useMemo, useState } from 'react';
import TemplateGrid from '../../schedule/TemplateGrid';
import { formatRoom } from '../../../utils/formatUtils';
import { useToast } from '../../../context/ToastContext';
import { BACHELOR_PROJECT_CODE } from './courseRules';
import preferenceMarks from './preferenceMarks';
import '../../../pages/administrator/adminOfferings.css';
import '../../schedule/adminSchedule.css';
import '../../schedule/scheduleTemplate.css';
import '../../../styles/components/confirm-dialog.css';

// "21 Nov 2026, 14:32"
const formatUpdated = (value) => {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}, ${d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`;
};

const typeOf = (slot) => String(slot.componentType || slot.type || 'lecture').toLowerCase();
const typeLabel = (slot) => {
  const t = typeOf(slot);
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const overlaps = (a, b) => a.day === b.day && a.startTime < b.endTime && b.startTime < a.endTime;

// Statuses in which the student has the schedule (Req. 80): nothing to send until they answer.
const WAITING_STATUSES = ['Ready for Student Review', 'Change Request Pending'];

function ProcessDialog({ studentName, onCancel, onConfirm }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);
  return (
    <div className="confirm-dialog__backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
      <section className="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="process-title" aria-describedby="process-desc">
        <h2 id="process-title">Process {studentName}&apos;s schedule?</h2>
        <p id="process-desc">The schedule becomes final. The student can view and download it, and can no longer ask for slot changes.</p>
        <div className="confirm-dialog__actions">
          <button type="button" className="confirm-dialog__cancel" onClick={onCancel}>Cancel</button>
          <button type="button" className="confirm-dialog__submit confirm-dialog__submit--dark" onClick={onConfirm}>Process</button>
        </div>
      </section>
    </div>
  );
}

export default function SlotsScreen({ builder }) {
  const {
    student, draft, savedDraft, saving, draftCourses, busy, slotsByCourse, preferences,
    loadCourseSlots, assignSlot, changeSlot, removeSlot, validate, saveDraft, markReady, processSchedule,
  } = builder;
  const { showToast, showSuccess } = useToast();

  const courses = useMemo(
    () => draftCourses.filter((c) => c.courseCode !== BACHELOR_PROJECT_CODE),
    [draftCourses]
  );
  const [selected, setSelected] = useState(courses[0]?.courseCode || '');
  const [slotErrors, setSlotErrors] = useState({});
  const [issues, setIssues] = useState({ blocking: [], warnings: [], checked: false });
  const [processing, setProcessing] = useState(false);

  const status = student?.workflowStatus || 'Draft';
  const marks = useMemo(() => preferenceMarks(preferences), [preferences]);
  const lineTitle = { preferred: 'Preferred by the student', avoided: 'The student prefers to avoid this' };
  const gridMarks = marks ? {
    dayMark: (day) => {
      const mark = marks.day(day);
      return mark ? { className: `schedule-slots__day--${mark}`, title: lineTitle[mark] } : undefined;
    },
    columnMark: (row) => {
      const mark = marks.time(row.start);
      return mark ? { className: `schedule-slots__col--${mark}`, title: lineTitle[mark] } : undefined;
    },
  } : {};
  const studentName = student?.fullName || student?.studentId || 'the student';
  const scheduled = useMemo(() => (draft?.slots || []).filter((s) => s.courseCode !== BACHELOR_PROJECT_CODE && s.day && s.day !== 'N/A'), [draft]);

  useEffect(() => {
    if (!selected && courses[0]) setSelected(courses[0].courseCode);
  }, [courses, selected]);

  // Load every chosen course's slots (needed for the review checks and slot ids), each once; a course whose seats
  // changed is dropped from the cache by the hook and loads again.
  useEffect(() => {
    courses.forEach(({ courseCode }) => {
      if (slotsByCourse[courseCode] || slotErrors[courseCode]) return;
      loadCourseSlots(courseCode).catch((err) => {
        setSlotErrors((prev) => ({ ...prev, [courseCode]: err?.response?.data?.message || 'Could not load the slots.' }));
      });
    });
  }, [courses, slotsByCourse, slotErrors, loadCourseSlots]);

  // Validation (Req. 79) of the saved draft: it waits until every queued change has reached the server
  // (otherwise it would check a draft that does not have them yet) and runs again whenever the saved draft
  // changes.
  const savedKey = JSON.stringify([
    (savedDraft?.courses || []).map((c) => c.courseCode),
    (savedDraft?.slots || []).map((s) => `${s.courseCode}|${s.componentType}|${s.groupNumber}`),
    savedDraft?.updatedAt,
  ]);
  useEffect(() => {
    if (saving) return undefined;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const result = await validate();
      if (cancelled || !result.ok) return;
      setIssues({ blocking: result.data?.blockingIssues || [], warnings: result.data?.warnings || [], checked: true });
    }, 150);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [savedKey, saving, validate]);

  // A scheduled slot saved without its slotId gets it from the course's slot list (same component and
  // group), so it can be changed or removed.
  const withId = (slot) => {
    if (slot.slotId) return slot;
    const match = (slotsByCourse[slot.courseCode]?.allSlots || []).find(
      (s) => s.type === typeOf(slot) && String(s.groupNumber) === String(slot.groupNumber)
    );
    return match ? { ...slot, slotId: match.slotId } : slot;
  };

  const report = (result, success) => {
    if (result.ok) { if (success) showSuccess(success); } else showToast('error', result.error);
  };

  // ---------------------------------------------------------------- available grid
  const payload = slotsByCourse[selected];
  const available = useMemo(
    () => (payload?.allSlots || []).map((s) => ({ ...s, componentType: s.type, courseCode: selected })),
    [payload, selected]
  );

  const stateOf = (slot) => {
    const id = String(slot.slotId);
    const isThis = (s) => (s.slotId ? String(s.slotId) === id
      : s.courseCode === slot.courseCode && typeOf(s) === typeOf(slot) && String(s.groupNumber) === String(slot.groupNumber));
    if (scheduled.some(isThis)) return { kind: 'assigned', title: 'In the schedule' };
    const sameComponent = scheduled.find((s) => s.courseCode === slot.courseCode && typeOf(s) === typeOf(slot));
    const clash = scheduled.find((s) => s !== sameComponent && overlaps(s, slot));
    if (clash) return { kind: 'blocked', title: `Clashes with ${clash.courseCode} ${typeLabel(clash).toLowerCase()}` };
    if (!slot.isAvailable) return { kind: 'blocked', title: 'No seats left' };
    if (sameComponent) return { kind: 'replace', title: `Switch to ${typeLabel(slot).toLowerCase()} group ${slot.groupNumber}`, old: sameComponent };
    return { kind: 'add', title: `Add ${typeLabel(slot).toLowerCase()} group ${slot.groupNumber}` };
  };

  const pick = async (slot) => {
    const state = stateOf(slot);
    if (state.kind === 'add') report(await assignSlot(slot.courseCode, slot));
    else if (state.kind === 'replace') report(await changeSlot(withId(state.old), slot, slot.courseCode));
  };

  const renderAvailable = (slot) => {
    const state = stateOf(slot);
    const actionable = state.kind === 'add' || state.kind === 'replace';
    return (
      <div
        className={`admin-slot-schedule__card is-${typeOf(slot)} template-builder__slot${state.kind === 'assigned' ? ' is-selected' : ''}${state.kind === 'blocked' ? ' schedule-slots__slot--blocked' : ''}`}
        role="button"
        tabIndex={actionable ? 0 : -1}
        aria-disabled={!actionable}
        title={state.title}
        onClick={() => actionable && pick(slot)}
        onKeyDown={(e) => {
          if (actionable && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            pick(slot);
          }
        }}
      >
        <div className="admin-slot-schedule__card-header">
          <strong className="admin-slot-schedule__card-title">{slot.courseCode}</strong>
        </div>
        <span className="admin-slot-schedule__meta">{typeLabel(slot)} · Group {slot.groupNumber}</span>
        <span className="admin-slot-schedule__meta">{formatRoom(slot.room) || 'TBD'}</span>
        <span className="admin-slot-schedule__meta">{slot.remainingCapacity} seats left</span>
      </div>
    );
  };

  const renderScheduled = (slot) => (
    <div className={`admin-slot-schedule__card is-${typeOf(slot)}`}>
      <div className="admin-slot-schedule__card-header">
        <strong className="admin-slot-schedule__card-title">{slot.courseCode}</strong>
        <button
          type="button"
          className="admin-slot-schedule__card-delete"
          title="Remove slot"
          aria-label={`Remove ${slot.courseCode} ${typeLabel(slot)} group ${slot.groupNumber}`}
          onClick={async () => report(await removeSlot(withId(slot)))}
        >
          ×
        </button>
      </div>
      <span className="admin-slot-schedule__meta">{typeLabel(slot)} · Group {slot.groupNumber}</span>
      <span className="admin-slot-schedule__meta">{formatRoom(slot.room) || 'TBD'}</span>
    </div>
  );

  // ---------------------------------------------------------------- review action (Reqs. 80, 81)
  const blockedReason = !issues.checked || saving ? 'Checking the schedule…'
    : issues.blocking.length ? `${issues.blocking.length} issue${issues.blocking.length === 1 ? '' : 's'} to fix first` : '';
  const sendForReview = async () => report(await markReady(), 'Sent to the student for review.');
  const confirmProcess = async () => {
    setProcessing(false);
    report(await processSchedule(), 'Schedule processed.');
  };

  const [savingDraft, setSavingDraft] = useState(false);
  const onSaveDraft = async () => {
    setSavingDraft(true);
    report(await saveDraft(), 'Draft saved.');
    setSavingDraft(false);
  };

  let action;
  if (WAITING_STATUSES.includes(status)) {
    action = <span className="schedule-slots__waiting">Waiting for the student</span>;
  } else if (status === 'Ready to Process') {
    action = (
      <button type="button" className="btn btn--primary btn--sm" onClick={() => setProcessing(true)} disabled={busy}>
        Process
      </button>
    );
  } else {
    action = (
      <>
        <button
          type="button"
          className="btn btn--outline btn--sm"
          onClick={onSaveDraft}
          disabled={busy || savingDraft}
          title="Save the schedule as a draft; the student does not see it yet"
        >
          {savingDraft ? 'Saving…' : 'Save draft'}
        </button>
        <button
          type="button"
          className="btn btn--primary btn--sm"
          onClick={sendForReview}
          disabled={busy || Boolean(blockedReason)}
          title={blockedReason || 'Give the student the schedule to review'}
        >
          Send for review
        </button>
      </>
    );
  }

  return (
    <div className="schedule-courses">
      <section className="schedule-courses__card schedule-slots__bar" aria-label="Course and review">
        <label className="schedule-slots__course">
          <span>Course</span>
          <select
            className="schedule-courses__select"
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
            disabled={courses.length === 0}
          >
            {courses.length === 0 && <option value="">No courses yet</option>}
            {courses.map(({ courseCode }) => <option key={courseCode} value={courseCode}>{courseCode}</option>)}
          </select>
        </label>
        <div className="schedule-slots__actions">{action}</div>
      </section>

      {preferences && (
        <section className="admin-schedule__calendar-card schedule-slots__prefs-card" aria-label="Student preferences">
          <div className="schedule-slots__prefs-head">
            <h3 className="admin-schedule__calendar-title">Student preferences</h3>
            {marks?.updatedAt && <span className="schedule-slots__updated">Last updated {formatUpdated(marks.updatedAt)}</span>}
          </div>
          {!marks && <p className="schedule-slots__note">The student has not submitted scheduling preferences. Build the schedule by the academic rules.</p>}
          {marks && (
            <dl className="schedule-slots__preferences">
              <dt>Priorities</dt>
              <dd>
                {marks.priorities.length ? (
                  <ol className="schedule-slots__priorities">
                    {marks.priorities.map((p, i) => (
                      <li key={p}><span className="schedule-slots__rank">{i + 1}</span>{p}</li>
                    ))}
                  </ol>
                ) : 'No order given'}
              </dd>
              <dt>Ideal days off</dt>
              <dd>{marks.daysOff.length ? marks.daysOff.join(', ') : 'None'}</dd>
              <dt>Preferred groups</dt>
              <dd>{marks.groups.length ? marks.groups.join(', ') : 'No preference'}</dd>
              {marks.note && (<><dt>Note</dt><dd>{marks.note}</dd></>)}
              <dt>Lines</dt>
              <dd className="schedule-slots__legend">
                <span className="schedule-slots__key is-preferred" aria-hidden="true" />Preferred day or time
                <span className="schedule-slots__key is-avoided" aria-hidden="true" />Avoid
              </dd>
            </dl>
          )}
        </section>
      )}

      <section className="admin-schedule__calendar-card template-builder__grid" aria-label="Available slots">
        <h3 className="admin-schedule__calendar-title">Available slots{selected ? ` · ${selected}` : ''}</h3>
        {!selected && <p className="schedule-slots__note">Add a course on the course pages first.</p>}
        {selected && slotErrors[selected] && <p className="schedule-slots__note">{slotErrors[selected]}</p>}
        {selected && !slotErrors[selected] && !payload && <p className="schedule-slots__note">Loading slots…</p>}
        {selected && payload && <TemplateGrid slots={available} renderSlot={renderAvailable} ariaLabel={`Available slots of ${selected}`} {...gridMarks} />}
      </section>

      <section className="admin-schedule__calendar-card template-builder__grid" aria-label="Schedule">
        <h3 className="admin-schedule__calendar-title">Schedule</h3>
        <TemplateGrid slots={scheduled} renderSlot={renderScheduled} ariaLabel="Student schedule" />
        {(issues.blocking.length > 0 || issues.warnings.length > 0) && (
          <ul className="schedule-slots__issues" aria-label="Validation issues">
            {issues.blocking.map((issue, i) => (
              <li key={`b-${i}`} className="schedule-slots__issue">{issue.message}</li>
            ))}
            {issues.warnings.map((issue, i) => (
              <li key={`w-${i}`} className="schedule-slots__issue is-warning">{issue.message}</li>
            ))}
          </ul>
        )}
      </section>

      {processing && (
        <ProcessDialog studentName={studentName} onCancel={() => setProcessing(false)} onConfirm={confirmProcess} />
      )}
    </div>
  );
}
