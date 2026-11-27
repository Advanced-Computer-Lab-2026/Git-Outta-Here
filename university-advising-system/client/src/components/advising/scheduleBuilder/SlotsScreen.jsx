// Requirements 75-81: Slots page of the advising schedule builder
// A top card with the course dropdown on the left and Save draft beside the review action on the right,
// then two weekly grids laid out like the group-schedule (template) builder: Available slots of the
// selected course and the student's Schedule. Clicking an available slot assigns it, or replaces the
// course's slot of the same component; × on a scheduled slot removes it. Validation issues show in a
// dialog when Send for review is pressed, as short bullets. The student's latest scheduling preferences
// stay on the Available grid itself, not in a card: a green "Prefer" or red "Avoid" under each preferred or
// avoided day and time ("Day off" under an ideal day off), the slots on those days and times tinted green or
// red (avoided wins), and a star beside the group number of a preferred group. The ? beside the grid's title opens a small panel with their
// priority ranking, note, a key to the marks and the last update. Back from this page asks to save the
// draft first when slots changed since the last save.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Dropdown from '../../common/Dropdown/Dropdown';
import { useLocation, useNavigate } from 'react-router-dom';
import TemplateGrid from '../../schedule/TemplateGrid';
import { formatRoom } from '../../../utils/formatUtils';
import { useToast } from '../../../context/ToastContext';
import { useBackGuard } from '../../layout/PageTitleContext';
import { HelpIcon, StarIcon, TrashIcon } from '../../common/Icons/Icons';
import { BACHELOR_PROJECT_CODE, bachelorCounts, bachelorLimitIssues, requiredSlotCounts } from './courseRules';
import preferenceMarks from './preferenceMarks';
import '../../../pages/administrator/adminOfferings.css';
import '../../schedule/adminSchedule.css';
import '../../schedule/scheduleTemplate.css';
import ConfirmDialog from '../../common/ConfirmDialog/ConfirmDialog';
import { sortByCourseCode } from '../../../utils/courseOrder';
import InteractiveLoadingScreen from '../../../components/common/LoadingScreen/InteractiveLoadingScreen';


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
// Ready for Student Review waits on the student. Change Request Pending waits on staff: the student asked
// for a slot change and an advisor or coordinator has to decide it, so that status links to the requests.
const WAITING_STATUSES = ['Ready for Student Review'];

// Req. 79 — one short bullet per problem, built from the issue's fields (the server's sentences are long).
// Missing slots of one course are joined: "CSEN 301: missing 1 lecture slot, 2 lab slots".
export function shortIssues(issues) {
  const slotLines = new Map(); // course code -> { missing: [], extra: [] }
  const lines = [];
  issues.forEach((issue) => {
    switch (issue.type) {
      case 'MISSING_REQUIRED_SLOT':
      case 'TOO_MANY_SLOTS': {
        if (!slotLines.has(issue.courseCode)) {
          slotLines.set(issue.courseCode, { missing: [], extra: [] });
          lines.push({ slots: issue.courseCode });
        }
        const difference = (issue.required ?? 1) - (issue.assigned ?? 0);
        const count = Math.abs(difference);
        slotLines.get(issue.courseCode)[difference > 0 ? 'missing' : 'extra']
          .push(`${count} ${issue.componentType} slot${count > 1 ? 's' : ''}`);
        break;
      }
      case 'TIMETABLE_CLASH':
        lines.push(`${issue.courseCodeA} clashes with ${issue.courseCodeB} on ${issue.day}`);
        break;
      case 'UNMET_PREREQUISITE':
        lines.push(`${issue.courseCode}: needs ${issue.prerequisite} first`);
        break;
      case 'UNPUBLISHED_OFFERING':
        lines.push(`${issue.courseCode}: not offered this term`);
        break;
      case 'CAPACITY_EXCEEDED':
        lines.push(`${issue.courseCode} ${issue.componentType}: group is full`);
        break;
      case 'CREDIT_HOURS_EXCEEDED':
        lines.push(`${issue.selectedCreditHours} credit hours chosen, ${issue.allowedCreditHours} allowed`);
        break;
      case 'PENDING_EXTRA_HOURS':
        lines.push('Extra hours request still pending');
        break;
      case 'EMPTY_SCHEDULE':
        lines.push('No courses in the draft');
        break;
      case 'NO_DRAFT':
        lines.push('No draft yet');
        break;
      default:
        lines.push(issue.message);
    }
  });
  const slotText = (code) => {
    const { missing, extra } = slotLines.get(code);
    return `${code}: ${[
      missing.length && `missing ${missing.join(', ')}`,
      extra.length && `remove ${extra.join(', ')}`,
    ].filter(Boolean).join('; ')}`;
  };
  // The same pair of courses can clash more than once (lecture and tutorial): one bullet each.
  return [...new Set(lines.map((line) => (typeof line === 'string' ? line : slotText(line.slots))))];
}

// Send for review with issues: blocking ones must be fixed (one action, Back to the schedule); warnings
// alone can be sent anyway. Every bullet is black.
function ReviewIssuesDialog({ blocking, warnings, onCancel, onSend }) {
  const canSend = blocking.length === 0;
  return (
    <ConfirmDialog
      idPrefix="review-issues"
      eyebrow="Advising Schedule"
      title={canSend ? 'Send for review?' : 'Fix before sending'}
      tone="dark"
      cancelLabel={canSend ? 'Cancel' : null}
      confirmLabel={canSend ? 'Send for review' : null}
      showClose={!canSend}
      onCancel={onCancel}
      onConfirm={onSend}
    >
      <ul className="schedule-slots__issues" aria-label="Validation issues">
        {shortIssues(blocking).map((text) => <li key={`b-${text}`} className="schedule-slots__issue">{text}</li>)}
        {shortIssues(warnings).map((text) => <li key={`w-${text}`} className="schedule-slots__issue">{text}</li>)}
      </ul>
    </ConfirmDialog>
  );
}

// Back with slot changes since the last Save draft: two choices, Leave (outlined) or Save (saves, then
// goes back). Escape or a click outside only closes the dialog, so the user stays on the page.
function SaveReminderDialog({ busy, onClose, onLeave, onSave }) {
  return (
    <ConfirmDialog
      idPrefix="save-reminder"
      eyebrow="Advising Schedule"
      title="Save the draft before leaving?"
      description="You changed slots since the last save."
      tone="primary"
      busy={busy}
      cancelLabel="Leave"
      confirmLabel={busy ? 'Saving…' : 'Save'}
      onCancel={onLeave}
      onDismiss={onClose}
      onConfirm={onSave}
    />
  );
}

function ProcessDialog({ studentName, onCancel, onConfirm }) {
  return (
    <ConfirmDialog
      idPrefix="process"
      eyebrow="Advising Schedule"
      title={`Process ${studentName}'s schedule?`}
      description="The schedule becomes final. The student can view and download it, and can no longer ask for slot changes."
      tone="dark"
      confirmLabel="Process"
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}

export default function SlotsScreen({ builder }) {
  const {
    student, draft, savedDraft, saving, draftCourses, busy, slotsByCourse, preferences,
    mandatory, eligibleCourses, bachelorEligibility, bachelorDecision,
    loadCourseSlots, assignSlot, removeSlot, clearSlots, validate, saveDraft, markReady, processSchedule,
    userRole,
  } = builder;
  const navigate = useNavigate();
  const location = useLocation();
  const { showToast, showSuccess } = useToast();

  const courses = useMemo(
    () => sortByCourseCode(draftCourses.filter((c) => c.courseCode !== BACHELOR_PROJECT_CODE)),
    [draftCourses]
  );
  // Course code -> name, for the name line on the slot cards (as in the weekly schedule).
  const courseNames = useMemo(
    () => new Map(courses.map((c) => [c.courseCode, c.courseName || c.course?.courseName || ''])),
    [courses]
  );
  const [selected, setSelected] = useState(courses[0]?.courseCode || '');
  const [slotErrors, setSlotErrors] = useState({});
  // `key` names the saved draft these issues belong to, so an older check is never used for a changed draft.
  const [serverIssues, setIssues] = useState({ blocking: [], warnings: [], key: null });
  const [checkFailure, setCheckFailure] = useState(null); // { key, error } of the last check that failed
  const [checkAttempt, setCheckAttempt] = useState(0);
  // Send for review pressed before the check of the current draft answered: it carries on when it does.
  const [reviewAsked, setReviewAsked] = useState(false);
  // Req. 60: with the bachelor project planned, the course limits (four courses, two core, two
  // humanities) are checked here in the browser and join the server's blocking issues.
  const bachelorIssues = useMemo(
    () => (bachelorEligibility?.eligible && bachelorDecision?.takeProject && bachelorDecision?.projectTerm === builder.term
      ? bachelorLimitIssues(bachelorCounts({ draftCourses, mandatory, eligibleCourses }))
      : []),
    [bachelorEligibility, bachelorDecision, builder.term, draftCourses, mandatory, eligibleCourses]
  );
  const issues = useMemo(
    () => ({ ...serverIssues, blocking: [...bachelorIssues, ...serverIssues.blocking] }),
    [serverIssues, bachelorIssues]
  );
  const [processing, setProcessing] = useState(false);
  const [clearing, setClearing] = useState(false);
  // The ? panel with the student's ranking and note; a click outside it or Escape closes it.
  const [prefsOpen, setPrefsOpen] = useState(false);
  const prefsRef = useRef(null);
  useEffect(() => {
    if (!prefsOpen) return undefined;
    const onDown = (e) => { if (prefsRef.current && !prefsRef.current.contains(e.target)) setPrefsOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setPrefsOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [prefsOpen]);

  const status = student?.workflowStatus || 'Draft';
  const marks = useMemo(() => preferenceMarks(preferences), [preferences]);
  const markTitle = { preferred: 'Preferred by the student', avoided: 'The student prefers to avoid this' };
  const markNote = { preferred: 'Prefer', avoided: 'Avoid' };
  const gridMarks = marks ? {
    dayMark: (day) => {
      const mark = marks.day(day);
      return mark ? { className: `schedule-slots__mark--${mark}`, title: markTitle[mark] } : undefined;
    },
    columnMark: (row) => {
      const mark = marks.time(row.start);
      return mark ? { className: `schedule-slots__mark--${mark}`, title: markTitle[mark], note: markNote[mark] } : undefined;
    },
    // An ideal day off reads "Day off"; other avoided days "Avoid" and preferred days "Prefer".
    dayNote: (day) => {
      if (marks.daysOff.includes(day)) return 'Day off';
      const mark = marks.day(day);
      return mark ? markNote[mark] : null;
    },
  } : {};
  // A slot is avoided when its day or its time is avoided, preferred when either is preferred (avoided wins).
  const markOf = (day, startTime) => {
    if (!marks) return null;
    const marksOf = [marks.day(day), marks.time(startTime)];
    if (marksOf.includes('avoided')) return 'avoided';
    return marksOf.includes('preferred') ? 'preferred' : null;
  };
  const slotMark = (slot) => markOf(slot.day, slot.startTime);
  // The whole cell of a slot on a preferred or avoided day or time is tinted, not just the card inside it.
  const cellClass = (day, row) => {
    const mark = markOf(day, row.start);
    return mark ? `schedule-slots__cell--${mark}` : '';
  };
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
      if (cancelled) return;
      if (!result.ok) {
        setCheckFailure({ key: savedKey, error: result.error });
        return;
      }
      setCheckFailure(null);
      setIssues({ blocking: result.data?.blockingIssues || [], warnings: result.data?.warnings || [], key: savedKey });
    }, 150);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [savedKey, saving, validate, checkAttempt]);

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

  // Slot changes since the last Save draft; Back asks to save them first. A change counts from the click,
  // not from the server's answer: the grid shows it at once, so Back pressed while it is still on its way
  // must ask too.
  const [unsaved, setUnsaved] = useState(false);
  const [leaveBack, setLeaveBack] = useState(null);
  // Counts slot changes, so a save that finishes after a newer change does not mark that change saved.
  const changeCount = useRef(0);
  const changeSlots = async (change) => {
    setReviewAsked(false); // a slot changed after Send for review was pressed: it has to be pressed again
    changeCount.current += 1;
    setUnsaved(true);
    report(await change());
  };
  // Runs a save-like action (Save draft, Send for review) and clears the reminder only when no slot
  // changed while it ran.
  const clearsUnsaved = async (action) => {
    const before = changeCount.current;
    const result = await action();
    if (result.ok && changeCount.current === before) setUnsaved(false);
    return result;
  };
  const guardBack = useCallback((proceed) => {
    if (!unsaved) return false;
    setLeaveBack(() => proceed);
    return true;
  }, [unsaved]);
  useBackGuard(guardBack);

  // ---------------------------------------------------------------- available grid
  // A slot change drops the course's cached slots so the seats reload; the last loaded slots stay on the
  // grid meanwhile, so the page keeps its height and does not jump up.
  const lastPayloads = useRef({});
  Object.keys(slotsByCourse).forEach((code) => { if (slotsByCourse[code]) lastPayloads.current[code] = slotsByCourse[code]; });
  const payload = slotsByCourse[selected] || lastPayloads.current[selected];
  const available = useMemo(
    () => (payload?.allSlots || []).map((s) => ({ ...s, componentType: s.type, courseCode: selected })),
    [payload, selected]
  );

  // Every 2 credit hours of a component is one slot, so a component can hold several slots (a 4-hour lecture: two).
  // Once it has them all, another group of it is disabled until one is removed.
  const stateOf = (slot) => {
    const id = String(slot.slotId);
    const isThis = (s) => (s.slotId ? String(s.slotId) === id
      : s.courseCode === slot.courseCode && typeOf(s) === typeOf(slot) && String(s.groupNumber) === String(slot.groupNumber));
    const inSchedule = scheduled.find(isThis);
    if (inSchedule) return { kind: 'assigned', title: 'In the schedule. Click to remove it', entry: inSchedule };
    const clash = scheduled.find((s) => overlaps(s, slot));
    if (clash) return { kind: 'blocked', title: `Clashes with ${clash.courseCode} ${typeLabel(clash).toLowerCase()}` };
    if (!slot.isAvailable) return { kind: 'blocked', title: 'No seats left' };
    const needed = requiredSlotCounts(payload?.course)[typeOf(slot)];
    const taken = scheduled.filter((s) => s.courseCode === slot.courseCode && typeOf(s) === typeOf(slot)).length;
    if (needed > 0 && taken >= needed) {
      return { kind: 'blocked', title: `${typeLabel(slot)} is complete (${taken} of ${needed}). Remove a ${typeLabel(slot).toLowerCase()} slot first` };
    }
    return { kind: 'add', title: `Add ${typeLabel(slot).toLowerCase()} group ${slot.groupNumber}` };
  };

  const pick = async (slot) => {
    const state = stateOf(slot);
    if (state.kind === 'add') await changeSlots(() => assignSlot(slot.courseCode, slot));
    else if (state.kind === 'assigned') await changeSlots(() => removeSlot(withId(state.entry)));
  };

  const renderAvailable = (slot) => {
    const state = stateOf(slot);
    const actionable = state.kind === 'add' || state.kind === 'assigned';
    return (
      <div
        className={`admin-slot-schedule__card is-${typeOf(slot)} template-builder__slot${state.kind === 'assigned' ? ' is-selected' : ''}${state.kind === 'blocked' ? ' schedule-slots__slot--blocked' : ''}`}
        role="button"
        tabIndex={actionable ? 0 : -1}
        aria-disabled={!actionable}
        title={[state.title, slotMark(slot) && markTitle[slotMark(slot)]].filter(Boolean).join('. ')}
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
        {courseNames.get(slot.courseCode) && <span className="admin-slot-schedule__meta schedule-slots__slot-name">{courseNames.get(slot.courseCode)}</span>}
        <span className="admin-slot-schedule__meta">
          {typeLabel(slot)} · Group {slot.groupNumber}
          {marks?.preferredGroup(slot.groupNumber) && (
            <span className="schedule-slots__star" role="img" title="Preferred group" aria-label="Preferred group"><StarIcon /></span>
          )}
        </span>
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
          onClick={() => changeSlots(() => removeSlot(withId(slot)))}
        >
          ×
        </button>
      </div>
      {(slot.courseName || courseNames.get(slot.courseCode)) && (
        <span className="admin-slot-schedule__meta schedule-slots__slot-name">{slot.courseName || courseNames.get(slot.courseCode)}</span>
      )}
      <span className="admin-slot-schedule__meta">{typeLabel(slot)} · Group {slot.groupNumber}</span>
      <span className="admin-slot-schedule__meta">{formatRoom(slot.room) || 'TBD'}</span>
    </div>
  );

  // ---------------------------------------------------------------- review action (Reqs. 80, 81)
  // Send for review is pressable from the start and while issues exist; pressing it shows them in a dialog. If
  // the draft is still being saved or checked, the button reads "Checking…" and carries on by itself.
  const checked = !saving && serverIssues.key === savedKey;
  const [showIssues, setShowIssues] = useState(false);
  const send = async () => {
    report(await clearsUnsaved(markReady), 'Sent to the student for review.');
  };
  const review = () => {
    if (issues.blocking.length || issues.warnings.length) setShowIssues(true);
    else send();
  };
  const sendForReview = () => {
    if (checked) {
      review();
      return;
    }
    if (checkFailure?.key === savedKey) { // the last check failed: check again
      setCheckFailure(null);
      setCheckAttempt((n) => n + 1);
    }
    setReviewAsked(true);
  };
  useEffect(() => {
    if (!reviewAsked) return;
    if (checked) {
      setReviewAsked(false);
      review();
    } else if (!saving && checkFailure?.key === savedKey) {
      setReviewAsked(false);
      showToast('error', checkFailure.error);
    }
  }, [reviewAsked, checked, saving, checkFailure, savedKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // Clear all: every slot made so far leaves the schedule at once, in one call, and each seat is released.
  const confirmClear = async () => {
    setClearing(false);
    setReviewAsked(false);
    changeCount.current += 1;
    setUnsaved(true);
    report(await clearSlots(courses.map((c) => c.courseCode)), 'Schedule cleared.');
  };
  const confirmProcess = async () => {
    setProcessing(false);
    report(await processSchedule(), 'Schedule processed.');
  };

  const [savingDraft, setSavingDraft] = useState(false);
  const onSaveDraft = async () => {
    setSavingDraft(true);
    const result = await clearsUnsaved(saveDraft);
    report(result, 'Draft saved.');
    setSavingDraft(false);
    return result;
  };
  const saveAndLeave = async () => {
    const result = await onSaveDraft();
    if (!result.ok) return;
    const proceed = leaveBack;
    setLeaveBack(null);
    proceed();
  };
  const leaveWithoutSaving = () => {
    const proceed = leaveBack;
    setLeaveBack(null);
    proceed();
  };

  let action;
  if (WAITING_STATUSES.includes(status)) {
    action = <span className="schedule-slots__waiting">Waiting for the student</span>;
  } else if (status === 'Change Request Pending') {
    const requestsPath = userRole === 'COORDINATOR'
      ? '/coordinator/requests/slot-changes'
      : '/advisor/requests/slot-changes';
    action = (
      <button type="button" className="btn btn--primary btn--sm" onClick={() => navigate(requestsPath, { state: { from: `${location.pathname}${location.search}` } })}>
        Review slot change request
      </button>
    );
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
          className="btn btn--primary btn--sm schedule-slots__review"
          onClick={sendForReview}
          disabled={busy || reviewAsked}
          title="Give the student the schedule to review"
        >
          {reviewAsked ? 'Checking…' : 'Send for review'}
        </button>
      </>
    );
  }

  return (
    <div className="schedule-courses">
      <section className="schedule-courses__card schedule-slots__bar" aria-label="Course and review">
        <div className="schedule-slots__course">
          <span>Course</span>
          <Dropdown
            ariaLabel="Course"
            options={courses.map((c) => {
              const name = c.courseName || c.course?.courseName;
              // "CSEN 701 · Name": the code and name only, without the per-component hours.
              return { value: c.courseCode, label: name ? `${c.courseCode} · ${name}` : c.courseCode };
            })}
            value={selected}
            placeholder="No courses yet"
            noun="courses"
            onChange={setSelected}
            disabled={courses.length === 0}
          />
          </div>
        <div className="schedule-slots__actions">{action}</div>
      </section>

      <section className="admin-schedule__calendar-card template-builder__grid" aria-label="Available slots">
        <div className="schedule-slots__grid-head">
          <h3 className="admin-schedule__calendar-title">Available slots</h3>
          {preferences && (
            <div className="schedule-slots__prefs" ref={prefsRef}>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setPrefsOpen((open) => !open)}
                title="Student preferences"
                aria-label="Student preferences"
                aria-expanded={prefsOpen}
                aria-controls="student-preferences-panel"
              >
                <HelpIcon />
              </button>
              {prefsOpen && (
                <div id="student-preferences-panel" className="schedule-slots__prefs-panel" role="dialog" aria-label="Student preferences">
                  {!marks ? (
                    <p className="schedule-slots__prefs-empty">The student has not submitted scheduling preferences.</p>
                  ) : (
                    <>
                      <h4 className="schedule-slots__prefs-label">Ranking</h4>
                      {marks.priorities.length ? (
                        <ol className="schedule-slots__priorities">
                          {marks.priorities.map((p, i) => (
                            <li key={p}><span className="schedule-slots__rank">{i + 1}.</span>{p}</li>
                          ))}
                        </ol>
                      ) : <p className="schedule-slots__prefs-text">No order given</p>}
                      <h4 className="schedule-slots__prefs-label">Note</h4>
                      <p className="schedule-slots__prefs-text">{marks.note || 'No note'}</p>
                      <h4 className="schedule-slots__prefs-label">Key</h4>
                      <ul className="schedule-slots__legend">
                        <li><span className="schedule-slots__tag is-preferred" aria-hidden="true">Prefer</span>Preferred day or time</li>
                        <li><span className="schedule-slots__tag is-avoided" aria-hidden="true">Avoid</span>Avoided day or time</li>
                        <li><span className="schedule-slots__star" aria-hidden="true"><StarIcon /></span>Preferred group</li>
                        <li><span className="admin-schedule__day-note" aria-hidden="true">Day off</span>Ideal day off</li>
                      </ul>
                      {marks.updatedAt && <p className="schedule-slots__updated">Last updated {formatUpdated(marks.updatedAt)}</p>}
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
        {!selected && <p className="schedule-slots__note">Add a course on the course pages first.</p>}
        {selected && slotErrors[selected] && <p className="schedule-slots__note">{slotErrors[selected]}</p>}
        {/* {selected && !slotErrors[selected] && !payload && <p className="schedule-slots__note">Loading slots…</p>} */}
        {selected && !slotErrors[selected] && !payload && <InteractiveLoadingScreen/>}
        {selected && payload && <TemplateGrid slots={available} renderSlot={renderAvailable} ariaLabel={`Available slots of ${selected}`} cellClass={cellClass} {...gridMarks} />}

      </section>

      <section className="admin-schedule__calendar-card template-builder__grid" aria-label="Schedule">
        <div className="schedule-slots__grid-head">
          <h3 className="admin-schedule__calendar-title">Schedule</h3>
          {scheduled.length > 0 && !WAITING_STATUSES.includes(status) && status !== 'Ready to Process' && (
            <button
              type="button"
              className="icon-btn is-danger"
              title="Clear all slots"
              aria-label="Clear all slots"
              disabled={busy}
              onClick={() => setClearing(true)}
            >
              <TrashIcon />
            </button>
          )}
        </div>
        <TemplateGrid slots={scheduled} renderSlot={renderScheduled} ariaLabel="Student schedule" />
      </section>

      {showIssues && (
        <ReviewIssuesDialog
          blocking={issues.blocking}
          warnings={issues.warnings}
          onCancel={() => setShowIssues(false)}
          onSend={() => { setShowIssues(false); send(); }}
        />
      )}
      {leaveBack && (
        <SaveReminderDialog
          busy={savingDraft}
          onClose={() => setLeaveBack(null)}
          onLeave={leaveWithoutSaving}
          onSave={saveAndLeave}
        />
      )}
      {clearing && (
        <ConfirmDialog
          idPrefix="clear-schedule"
          eyebrow="Advising Schedule"
          title={`Clear ${studentName}'s schedule?`}
          description="Every slot is removed from the schedule and its seat is released. The courses stay in the draft."
          tone="danger"
          confirmLabel="Clear all"
          onCancel={() => setClearing(false)}
          onConfirm={confirmClear}
        />
      )}
      {processing && (
        <ProcessDialog studentName={studentName} onCancel={() => setProcessing(false)} onConfirm={confirmProcess} />
      )}
    </div>
  );
}
