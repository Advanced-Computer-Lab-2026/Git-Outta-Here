// Requirements 59-64, 69-73: course pages of the advising schedule builder
// Two pages share this component: `view="MANDATORY"` (failed and unattended courses, removed courses)
// and `view="ELIGIBLE"` (the other courses the student may take, Req. 70). Each page has the credit-hours
// card on top and one table. The card ends with the navigation: Mandatory -> Eligible -> Slots (arrows),
// or Create Draft while the student's workflow status is Not Started and there is no draft (Req. 62). Eligible courses are always visible, but they can only be added
// once every mandatory course is resolved (added, or its removal approved). Every change is saved on
// the server straight away. The Mandatory page also has the bachelor-project card (Req. 60) under the
// credit-hours card, for an eligible student.
import React, { useMemo, useState } from 'react';
import Table from '../../common/Table/Table';
import StatusText from '../../common/StatusText/StatusText';
import { TrashIcon } from '../../common/Icons/Icons';
import { useToast } from '../../../context/ToastContext';
import {
  BACHELOR_LIMITS,
  NO_ELECTIVES_MESSAGE,
  BACHELOR_PROJECT_CODE,
  bachelorCounts,
  nextTermName,
  isHumanitiesCourse,
} from './courseRules';
import BachelorProjectCard from './BachelorProjectCard';
import { ConfirmRemovalDialog, RemovalRequestDialog } from './RemovalDialogs';
import { ArrowRightIcon, NewDraftIcon } from './icons';
import CreditHoursCard from './CreditHoursCard';
import { sortByCourseCode } from '../../../utils/courseOrder';

const NO_DRAFT = 'Create the draft first';
const PROCESSED = 'The schedule is processed. Reopen it first.';
const UNRESOLVED = 'Add or remove every mandatory course first';
const PAID = 'Paid with extra hours. Cancel and refund the request to remove it.';

// Course.courseType values (server/models/Course.js).
const COURSE_TYPE_LABELS = { core: 'Core', elective: 'Elective', huma: 'Humanities' };

/**
 * @param {object} builder  useScheduleBuilder()
 * @param {'MANDATORY'|'ELIGIBLE'} view
 * @param {(screen: 'MANDATORY'|'ELIGIBLE'|'SLOTS') => void} onNavigate
 */
export default function CoursesScreen({ builder, view, onNavigate }) {
  const {
    isCoordinator,
    term,
    busy,
    student,
    draftCourses,
    creditHours,
    mandatory,
    mandatoryResolved,
    eligibleCourses,
    bachelorEligibility,
    bachelorDecision,
    isProcessed,
    draftExists,
    needsDraft,
  } = builder;
  const { showToast, showSuccess } = useToast();
  const [removing, setRemoving] = useState(null); // course whose removal dialog is open

  const studentName = student?.fullName || student?.user?.fullName || student?.studentId || 'the student';
  const draftCodes = useMemo(() => new Set(draftCourses.map((c) => c.courseCode)), [draftCourses]);
  // Courses the student paid for (or deferred) as extra hours: the server adds them to the draft, they use
  // the extra hours, and they leave the draft only through the extra-hours cancel and refund.
  const paidCodes = useMemo(
    () => new Set(draftCourses.filter((c) => c.fromExtraHours).map((c) => c.courseCode)),
    [draftCourses]
  );
  const paidHours = useMemo(
    () => draftCourses.filter((c) => c.fromExtraHours).reduce((sum, c) => sum + (Number(c.creditHours) || 0), 0),
    [draftCourses]
  );
  // Req. 60: the project counts for this term only when it is planned for this term.
  const takeProject = Boolean(bachelorEligibility.eligible && bachelorDecision.takeProject && bachelorDecision.projectTerm === term);

  // Courses are ordered by course code: the letters alphabetically, then the number. A course's row depends only on its
  // code, so adding, removing or putting a course back changes its status but never moves its row.
  const keepOrder = (list) => sortByCourseCode(list, (row) => row.course.courseCode);

  // ---------------------------------------------------------------- rows of both pages
  // Humanities courses are courses like any other: a failed or unattended one is mandatory. The
  // humanities flag only matters for the bachelor-project limit (Req. 60).
  const { mandatoryRows, eligibleRows } = useMemo(() => {
    const seen = new Set();
    const make = (key, group, course, type, isCore) => {
      if (seen.has(course.courseCode)) return null;
      seen.add(course.courseCode);
      return { key: `${key}-${course.courseCode}`, group, course, type, isCore, isHumanities: isHumanitiesCourse(course) };
    };
    // Failed or Unattended, also for a draft course marked mandatory that is not a listed candidate
    // (the server sends the codes of every failed course).
    const failedCodes = new Set(mandatory.failedCodes || []);
    const mandatoryType = (c) => (c.kind === 'FAILED' || failedCodes.has(c.courseCode) || /failed/i.test(c.reason || '') ? 'Failed' : 'Unattended');

    const mRows = [
      ...mandatory.listed.map((c) => make('m', 'MANDATORY', c, mandatoryType(c), true)),
      // Courses the draft itself marks mandatory count as mandatory even when they are not failed or
      // unattended: the server only lets them leave through a removal.
      ...draftCourses
        .filter((c) => c.isMandatory && c.courseCode !== BACHELOR_PROJECT_CODE)
        .map((c) => make('dm', 'MANDATORY', { ...c, courseId: c.courseId || c.course?._id || c.course }, mandatoryType(c), true)),
      ...mandatory.removed.map((c) => make('r', 'REMOVED', c, mandatoryType(c), true)),
    ].filter(Boolean);

    const eRows = [
      ...eligibleCourses.map((c) => make('e', 'ELIGIBLE', c, COURSE_TYPE_LABELS[c.courseType] || '—', c.courseType === 'core')),
      // Other courses already in the draft (for example added before the rebuild).
      ...draftCourses
        .filter((c) => c.courseCode !== BACHELOR_PROJECT_CODE)
        .map((c) => make('d', 'ELIGIBLE', c, '—', false)),
    ].filter(Boolean);

    return { mandatoryRows: keepOrder(mRows), eligibleRows: keepOrder(eRows) };
  }, [mandatory, eligibleCourses, draftCourses]);

  // Req. 60 counters, used to block + at the limits (the over-limit cases show as validation issues on Slots).
  const counts = useMemo(
    () => bachelorCounts({ draftCourses, mandatory, eligibleCourses }),
    [draftCourses, mandatory, eligibleCourses]
  );

  // ---------------------------------------------------------------- rules for +
  const addBlockedReason = (row) => {
    if (!draftExists) return NO_DRAFT;
    if (isProcessed) return PROCESSED;
    if (row.group === 'ELIGIBLE' && !mandatoryResolved) return UNRESOLVED;
    if (takeProject) {
      if (!row.isCore && !row.isHumanities && row.course.courseType === 'elective') return NO_ELECTIVES_MESSAGE;
      if (counts.total >= BACHELOR_LIMITS.total) return 'At most four courses with the bachelor project';
      if (row.isHumanities && counts.humanities >= BACHELOR_LIMITS.humanities) return 'At most two humanities courses with the bachelor project';
      if (row.isCore && !row.isHumanities && counts.core >= BACHELOR_LIMITS.core) return 'At most two core courses with the bachelor project';
    }
    const hours = Number(row.course.creditHours) || 0;
    // Req. 60: a coordinator's course with the project goes on the automatic extra-hours request; an
    // advisor first requests the extra hours on the Extra Hours page.
    if (creditHours.bachelorPlanned && isCoordinator) return '';
    if (hours > creditHours.remainingHours) {
      return creditHours.bachelorPlanned
        ? `Needs ${hours} credit hours; ${creditHours.remainingHours} left. Request extra hours for it first.`
        : `Needs ${hours} credit hours; ${creditHours.remainingHours} left`;
    }
    // The extra hours are only for the paid courses, so any other course fits in the normal allowance.
    if (!creditHours.bachelorPlanned) {
      const normalLeft = Math.max(0, creditHours.allowedHours - (creditHours.selectedHours - paidHours));
      if (hours > normalLeft) {
        return `Needs ${hours} credit hours; ${normalLeft} left in the normal allowance. The extra hours are only for the courses paid for with them.`;
      }
    }
    return '';
  };

  const report = (result, success) => {
    // Adding and removing courses has no success message: the icon, the status and the counters change at once, so it
    // is already clear. A message is only given for the steps that show no change by themselves (success is set).
    if (result.ok) { if (success) showSuccess(success); } else showToast('error', result.error);
    return result.ok;
  };

  const handleAdd = async (row) => {
    const { course } = row;
    if (row.group === 'MANDATORY') report(await builder.addMandatoryCourse(course));
    else if (row.group === 'REMOVED') report(await builder.restoreMandatory(course));
    else report(await builder.addEligibleCourse(course));
  };

  const handleMinus = async (row) => {
    if (row.group === 'ELIGIBLE') {
      report(await builder.removeCourse(row.course.courseCode));
      return;
    }
    setRemoving(row.course);
  };

  // The dialogs close at once: the row changes straight away and the server answers in the background.
  const submitRemovalRequest = async (reason) => {
    const course = removing;
    setRemoving(null);
    report(await builder.requestRemoval(course.courseId, reason), `Removal of ${course.courseCode} sent to the coordinator.`);
  };

  const confirmDirectRemoval = async () => {
    const course = removing;
    setRemoving(null);
    report(await builder.removeMandatoryDirectly(course.courseId));
  };

  // Req. 60: on takes the project in the active term, off leaves it for the next term; the server adds or
  // removes BACH801.
  const handleBachelorToggle = async (checked) => {
    report(
      await builder.saveBachelorDecision(checked, term),
      checked ? `Bachelor project selected for ${term}.` : `Bachelor project selected for ${nextTermName(term) || 'the next term'}.`
    );
  };

  const handleCreateDraft = async () => {
    report(await builder.createDraft(), `Draft created for ${term}.`);
  };

  // ---------------------------------------------------------------- table
  // Added is green, Removed is red, and a course that is neither shows a dash.
  const needsPrerequisite = (row) => (row.course.unmetPrerequisites || []).length > 0;
  const statusOf = (row) => {
    if (row.group === 'REMOVED') return <StatusText tone="danger">Removed</StatusText>;
    if (draftCodes.has(row.course.courseCode)) return <StatusText tone="active">Added</StatusText>;
    // A course whose prerequisite is not completed cannot be taken yet (it cannot share the term with its prerequisite).
    if (needsPrerequisite(row)) return <StatusText tone="muted">Needs {row.course.unmetPrerequisites.join(', ')}</StatusText>;
    return '—';
  };

  const actionsOf = (row) => {
    const { course } = row;
    const inDraft = draftCodes.has(course.courseCode);
    const pending = course.removal?.status === 'PENDING';
    const blocked = addBlockedReason(row);
    const showPlus = (row.group === 'REMOVED' || !inDraft) && !(needsPrerequisite(row) && !inDraft);
    const showMinus = row.group !== 'REMOVED' && (row.group !== 'ELIGIBLE' || inDraft);
    let minusTitle = row.group === 'ELIGIBLE'
      ? `Remove ${course.courseCode} from the draft`
      : isCoordinator ? `Remove ${course.courseCode} from the mandatory courses` : `Request removal of ${course.courseCode}`;
    // An advisor cannot send a second request; a coordinator removing it approves the pending one.
    const blockedByPending = row.group !== 'ELIGIBLE' && pending && !isCoordinator;
    if (blockedByPending) minusTitle = 'A removal request is already pending';
    const isPaid = paidCodes.has(course.courseCode);
    if (isPaid) minusTitle = PAID;
    if (isProcessed) minusTitle = PROCESSED;
    if (!draftExists) minusTitle = NO_DRAFT;
    const minusDisabled = busy || !draftExists || isProcessed || blockedByPending || isPaid;
    const plusTitle = blocked || (row.group === 'REMOVED' ? `Make ${course.courseCode} mandatory again and add it` : `Add ${course.courseCode}`);

    return (
      <div className="schedule-courses__actions">
        {showPlus && (
          <button
            type="button"
            className="icon-btn icon-btn--lg"
            aria-label={plusTitle}
            title={plusTitle}
            disabled={busy || Boolean(blocked)}
            onClick={() => handleAdd(row)}
          >
            +
          </button>
        )}
        {showMinus && (
          <button
            type="button"
            className="icon-btn icon-btn--lg is-danger"
            aria-label={minusTitle}
            title={minusTitle}
            disabled={minusDisabled}
            onClick={() => handleMinus(row)}
          >
            <TrashIcon />
          </button>
        )}
      </div>
    );
  };

  const columns = [
    {
      key: 'course',
      title: 'Course',
      nowrap: true,
      render: (_, row) => <strong className="schedule-courses__course">{row.course.courseCode}</strong>,
    },
    { key: 'hours', title: 'Credit Hours', render: (_, row) => row.course.creditHours ?? '—' },
    { key: 'type', title: 'Type', minWidth: 110, render: (_, row) => row.type },
    { key: 'status', title: 'Status', minWidth: 110, render: (_, row) => statusOf(row) },
    { key: 'actions', title: 'Actions', nowrap: true, render: (_, row) => actionsOf(row) },
  ];

  const tableRows = view === 'MANDATORY' ? mandatoryRows : eligibleRows;

  // Next page: Mandatory -> Eligible courses -> Slots. Slots needs a course in an open draft.
  const nextTitle = view === 'MANDATORY' ? 'Next: eligible courses' : 'Next: slots';
  const nextBlocked = view === 'ELIGIBLE' && draftExists && !isProcessed && draftCourses.length === 0 ? 'Add a course first' : '';

  return (
    <div className="schedule-courses">
      {/* The credit-hours and bachelor cards are related, so they sit 8px apart (16px elsewhere). */}
      <div className="schedule-courses__top">
        <CreditHoursCard
          creditHours={creditHours}
          controls={(
            <nav className="schedule-courses__nav" aria-label="Builder pages">
              {needsDraft ? (
                <button
                  type="button"
                  className="icon-btn icon-btn--outlined"
                  aria-label="Create draft"
                  title={busy ? 'Creating the draft…' : `Create the draft for ${term || 'the active term'}`}
                  onClick={handleCreateDraft}
                  disabled={busy}
                >
                  <NewDraftIcon />
                </button>
              ) : (
                <button
                  type="button"
                  className="icon-btn icon-btn--outlined"
                  aria-label={nextTitle}
                  title={nextBlocked || nextTitle}
                  disabled={Boolean(nextBlocked)}
                  onClick={() => onNavigate(view === 'MANDATORY' ? 'ELIGIBLE' : 'SLOTS')}
                >
                  <ArrowRightIcon />
                </button>
              )}
            </nav>
          )}
        />

        {/* Req. 60: the bachelor decision is made first, on the Mandatory page, because it limits every course after it. */}
        {view === 'MANDATORY' && bachelorEligibility.eligible && (
          <BachelorProjectCard
            isCoordinator={isCoordinator}
            term={term}
            allowedHours={creditHours.allowedHours}
            busy={busy}
            draftExists={draftExists}
            isProcessed={isProcessed}
            takeProject={takeProject}
            onToggle={handleBachelorToggle}
          />
        )}
      </div>

      <h2 className="schedule-courses__title">{view === 'MANDATORY' ? 'Mandatory courses' : 'Eligible courses'}</h2>

      <Table
        columns={columns}
        data={tableRows}
        keyField="key"
        className="admin-students__table"
        rowClassName={(row) => (row.group === 'REMOVED' ? 'schedule-courses__row--removed' : '')}
        emptyMessage={view === 'MANDATORY' ? 'No mandatory courses.' : 'No eligible courses this term.'}
      />

      {removing && (isCoordinator ? (
        <ConfirmRemovalDialog
          course={removing}
          studentName={studentName}
          onCancel={() => setRemoving(null)}
          onConfirm={confirmDirectRemoval}
        />
      ) : (
        <RemovalRequestDialog
          course={removing}
          studentName={studentName}
          onCancel={() => setRemoving(null)}
          onSubmit={submitRemovalRequest}
        />
      ))}
    </div>
  );
}
