// Requirements 59-64, 69-73: course pages of the advising schedule builder
// Two pages share this component: `view="MANDATORY"` (failed and unattended courses, removed courses)
// and `view="ELIGIBLE"` (the other courses the student may take, Req. 70). Each page has the credit-hours
// card on top and one table. The card ends with the navigation: Mandatory -> Eligible -> Slots (arrows),
// or Create Draft while the student's workflow status is Not Started and there is no draft (Req. 62). Eligible courses are always visible, but they can only be added
// once every mandatory course is resolved (added, or its removal approved). Every change is saved on
// the server straight away.
import React, { useMemo, useState } from 'react';
import Table from '../../common/Table/Table';
import { useToast } from '../../../context/ToastContext';
import {
  BACHELOR_LIMITS,
  BACHELOR_PROJECT_CODE,
  bachelorTermOptions,
  isHumanitiesCourse,
} from './courseRules';
import { ConfirmRemovalDialog, RemovalRequestDialog } from './RemovalDialogs';
import { ArrowLeftIcon, ArrowRightIcon, NewDraftIcon } from './icons';

const STATUS_LABELS = {
  PENDING: 'Removal pending',
  REJECTED: 'Removal rejected',
};

const NO_DRAFT = 'Create the draft first';
const PROCESSED = 'The schedule is processed. Reopen it first.';
const UNRESOLVED = 'Add or remove every mandatory course first';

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
  const takeProject = Boolean(bachelorEligibility.eligible && bachelorDecision.takeProject);
  const projectInDraft = draftCodes.has(BACHELOR_PROJECT_CODE);

  // A course keeps the place it had when it was first listed, so adding, removing or putting a course
  // back changes its status but never moves its row. The order lives in the hook (builder.rowOrder), so
  // it also survives a visit to Slots; it is kept for this student only.
  const { rowOrder } = builder;
  const keepOrder = (list) => {
    list.forEach((row) => {
      if (!rowOrder.current.has(row.course.courseCode)) rowOrder.current.set(row.course.courseCode, rowOrder.current.size);
    });
    return [...list].sort((a, b) => rowOrder.current.get(a.course.courseCode) - rowOrder.current.get(b.course.courseCode));
  };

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

  // Req. 60 counters, from the courses in the draft (the project itself is not counted).
  const counts = useMemo(() => {
    const byCode = new Map([...mandatoryRows, ...eligibleRows].map((r) => [r.course.courseCode, r]));
    const inDraft = draftCourses.filter((c) => c.courseCode !== BACHELOR_PROJECT_CODE);
    return {
      total: inDraft.length,
      core: inDraft.filter((c) => byCode.get(c.courseCode)?.isCore && !isHumanitiesCourse(c)).length,
      humanities: inDraft.filter((c) => isHumanitiesCourse(c)).length,
      mandatoryCore: mandatory.listed.filter((c) => !isHumanitiesCourse(c)).length,
    };
  }, [mandatoryRows, eligibleRows, draftCourses, mandatory.listed]);

  // ---------------------------------------------------------------- rules for +
  const addBlockedReason = (row) => {
    if (!draftExists) return NO_DRAFT;
    if (isProcessed) return PROCESSED;
    if (row.group === 'ELIGIBLE' && !mandatoryResolved) return UNRESOLVED;
    if (takeProject) {
      if (counts.total >= BACHELOR_LIMITS.total) return 'At most four courses with the bachelor project';
      if (row.isHumanities && counts.humanities >= BACHELOR_LIMITS.humanities) return 'At most two humanities courses with the bachelor project';
      if (row.isCore && !row.isHumanities && counts.core >= BACHELOR_LIMITS.core) return 'At most two core courses with the bachelor project';
    }
    const hours = Number(row.course.creditHours) || 0;
    if (hours > creditHours.remainingHours) return `Needs ${hours} credit hours; ${creditHours.remainingHours} left`;
    return '';
  };

  const report = (result, success) => {
    if (result.ok) showSuccess(success);
    else showToast('error', result.error);
    return result.ok;
  };

  const handleAdd = async (row) => {
    const { course } = row;
    if (row.group === 'MANDATORY') report(await builder.addMandatoryCourse(course), `${course.courseCode} added.`);
    else if (row.group === 'REMOVED') report(await builder.restoreMandatory(course), `${course.courseCode} is mandatory again and was added.`);
    else report(await builder.addEligibleCourse(course), `${course.courseCode} added.`);
  };

  const handleMinus = async (row) => {
    if (row.group === 'ELIGIBLE') {
      report(await builder.removeCourse(row.course.courseCode), `${row.course.courseCode} removed from the draft.`);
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
    report(await builder.removeMandatoryDirectly(course.courseId), `${course.courseCode} removed.`);
  };

  const handleBachelorToggle = async (checked) => {
    const options = bachelorTermOptions(term);
    const projectTerm = bachelorDecision.projectTerm || options.find((o) => o.split(' ')[0] === String(term).split(' ')[0]) || options[0];
    report(await builder.saveBachelorDecision(checked, projectTerm), checked ? `Bachelor project planned for ${projectTerm}.` : 'Bachelor project removed from the plan.');
  };

  const handleBachelorTerm = async (projectTerm) => {
    report(await builder.saveBachelorDecision(true, projectTerm), `Bachelor project planned for ${projectTerm}.`);
  };

  const handleCreateDraft = async () => {
    report(await builder.createDraft(), `Draft created for ${term}.`);
  };

  const handleAddProject = async () => {
    report(await builder.addBachelorProject(), 'Bachelor project added.');
  };

  // ---------------------------------------------------------------- table
  const statusOf = (row) => {
    if (row.key === 'bachelor') return projectInDraft ? 'Added' : `Planned for ${bachelorDecision.projectTerm}`;
    if (row.group === 'REMOVED') return 'Removed';
    if (draftCodes.has(row.course.courseCode)) return 'Added';
    return STATUS_LABELS[row.course.removal?.status] || '—';
  };

  const projectBlocked = projectInDraft ? '' : !draftExists ? NO_DRAFT : isProcessed ? PROCESSED
    : !mandatoryResolved ? UNRESOLVED
      : bachelorDecision.projectTerm !== term ? `Planned for ${bachelorDecision.projectTerm}, not ${term}` : '';

  const actionsOf = (row) => {
    if (row.key === 'bachelor') {
      if (projectInDraft) return null;
      return (
        <div className="schedule-courses__actions">
          <button
            type="button"
            className="icon-btn icon-btn--lg"
            aria-label={projectBlocked || 'Add the bachelor project'}
            title={projectBlocked || 'Add the bachelor project'}
            disabled={busy || Boolean(projectBlocked)}
            onClick={handleAddProject}
          >
            +
          </button>
        </div>
      );
    }

    const { course } = row;
    const inDraft = draftCodes.has(course.courseCode);
    const pending = course.removal?.status === 'PENDING';
    const blocked = addBlockedReason(row);
    const showPlus = row.group === 'REMOVED' || !inDraft;
    const showMinus = row.group !== 'REMOVED' && (row.group !== 'ELIGIBLE' || inDraft);
    let minusTitle = row.group === 'ELIGIBLE'
      ? `Remove ${course.courseCode} from the draft`
      : isCoordinator ? `Remove ${course.courseCode} from the mandatory courses` : `Request removal of ${course.courseCode}`;
    // An advisor cannot send a second request; a coordinator removing it approves the pending one.
    const blockedByPending = row.group !== 'ELIGIBLE' && pending && !isCoordinator;
    if (blockedByPending) minusTitle = 'A removal request is already pending';
    if (isProcessed) minusTitle = PROCESSED;
    if (!draftExists) minusTitle = NO_DRAFT;
    const minusDisabled = busy || !draftExists || isProcessed || blockedByPending;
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
            −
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

  // Req. 60: the bachelor project is listed with the eligible courses when it is planned.
  const projectRow = takeProject
    ? { key: 'bachelor', group: 'PROJECT', type: 'Bachelor project', course: { courseCode: BACHELOR_PROJECT_CODE, courseName: 'Bachelor Project', creditHours: null } }
    : null;
  const tableRows = view === 'MANDATORY'
    ? mandatoryRows
    : [...eligibleRows, ...(projectRow ? [projectRow] : [])];

  // Next page: Mandatory -> Eligible courses -> Slots. Slots needs a course in an open draft.
  const nextTitle = view === 'MANDATORY' ? 'Next: eligible courses' : 'Next: slots';
  const nextBlocked = view === 'ELIGIBLE' && draftExists && !isProcessed && draftCourses.length === 0 ? 'Add a course first' : '';

  const termOptions = bachelorTermOptions(term);
  const totalHours = creditHours.totalAllowedHours;
  const fill = totalHours > 0 ? Math.min(100, Math.round((creditHours.selectedHours / totalHours) * 100)) : 0;
  const over = creditHours.isOverLimit;

  return (
    <div className="schedule-courses">
      <section className="schedule-courses__card" aria-label="Credit hours">
        <div className={`schedule-courses__meter${over ? ' is-over' : ''}`}>
          {/* One line: the hour figures on the left, the bachelor decision and the page icons on the right. */}
          <div className="schedule-courses__meter-row">
            <dl className="schedule-courses__figures">
              <div className="schedule-courses__figure schedule-courses__figure--main">
                <dt>{over ? 'Over the limit' : 'Remaining'}</dt>
                <dd>{over ? creditHours.selectedHours - totalHours : creditHours.remainingHours}</dd>
              </div>
              <div className="schedule-courses__figure">
                <dt>Selected</dt>
                <dd>{creditHours.selectedHours}</dd>
              </div>
              <div className="schedule-courses__figure">
                <dt>Allowed</dt>
                <dd>{creditHours.allowedHours}</dd>
              </div>
              <div className="schedule-courses__figure">
                <dt>Extra</dt>
                <dd>{creditHours.extraHours}</dd>
              </div>
              {takeProject && (
                <div className="schedule-courses__figure">
                  <dt>Core · Humanities</dt>
                  <dd>{counts.core}/{BACHELOR_LIMITS.core} · {counts.humanities}/{BACHELOR_LIMITS.humanities}</dd>
                </div>
              )}
            </dl>

            <div className="schedule-courses__controls">
              {bachelorEligibility.eligible && (
                <div className="schedule-courses__bachelor">
                  <label className="schedule-courses__bachelor-toggle" htmlFor="schedule-courses-bachelor">
                    <input
                      id="schedule-courses-bachelor"
                      type="checkbox"
                      checked={takeProject}
                      disabled={busy || !draftExists || isProcessed || projectInDraft}
                      title={!draftExists ? NO_DRAFT : projectInDraft ? 'The project is already in the draft' : undefined}
                      onChange={(e) => handleBachelorToggle(e.target.checked)}
                    />
                    Bachelor Project
                  </label>
                  {takeProject && (
                    <select
                      className="schedule-courses__select"
                      aria-label="Bachelor project term"
                      value={bachelorDecision.projectTerm || ''}
                      disabled={busy || isProcessed || projectInDraft}
                      onChange={(e) => handleBachelorTerm(e.target.value)}
                    >
                      {termOptions.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  )}
                </div>
              )}

              <nav className="schedule-courses__nav" aria-label="Builder pages">
                {view === 'ELIGIBLE' && (
                  <button
                    type="button"
                    className="icon-btn icon-btn--outlined"
                    aria-label="Back to mandatory courses"
                    title="Back to mandatory courses"
                    onClick={() => onNavigate('MANDATORY')}
                  >
                    <ArrowLeftIcon />
                  </button>
                )}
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
            </div>
          </div>

          {/* --fill comes from data, so it is passed as a custom property (see styling.md). */}
          <div
            className="schedule-courses__bar"
            role="progressbar"
            aria-label={`${creditHours.selectedHours} of ${totalHours} credit hours selected`}
            aria-valuemin={0}
            aria-valuemax={totalHours}
            aria-valuenow={creditHours.selectedHours}
            style={{ '--fill': `${fill}%` }}
          />
        </div>

        {takeProject && counts.mandatoryCore > BACHELOR_LIMITS.core && (
          <p className="schedule-courses__warning" role="status">
            {counts.mandatoryCore} mandatory core courses are above the limit of {BACHELOR_LIMITS.core} with the bachelor project.
            Remove some of them or drop the project.
          </p>
        )}
      </section>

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
