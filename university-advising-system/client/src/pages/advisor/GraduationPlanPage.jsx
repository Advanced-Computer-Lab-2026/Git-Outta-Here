import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { advisorService } from '../../services/advisorService';
import { graduationService } from '../../services/graduationService';
import Table from '../../components/common/Table/Table';
import StatusText from '../../components/common/StatusText/StatusText';
import ConfirmDialog from '../../components/common/ConfirmDialog/ConfirmDialog';
import { PlusIcon, TrashIcon } from '../../components/common/Icons/Icons';
import { useToast } from '../../context/ToastContext';
import { usePageTitleSuffix } from '../../components/layout/PageTitleContext';
import { displayStatus, formatDateTime, isReturned, pluralize } from '../../utils/graduationFormat';
import '../../components/common/ProfileView/AccountProfileView.css';
import '../../components/common/SlotChangeRequests/slotChangeRequestAccount.css';
import './GraduationPlansPage.css';

// One graduation plan of an advisor, on its own page (Reqs 103-107): /advisor/graduation-plans/new?student=<id> to
// create one, /advisor/graduation-plans/<planId> to edit a draft or read a plan that was already submitted.
// One account card with the student and the plan status, and two tabs: Plan details and Roadmap. The roadmap is the
// builder: the terms of the plan, the courses mapped to the selected term and the bank of remaining courses.

const TABS = [['roadmap', 'Roadmap'], ['details', 'Plan details']];
const TONES = { waiting: 'pending', accepted: 'active', rejected: 'danger', draft: 'muted' };
const DEFAULT_TERMS = ['Winter 2026', 'Spring 2026', 'Summer 2026', 'Winter 2027', 'Spring 2027', 'Summer 2027'];

const seasonOf = (termName) => {
  const lower = String(termName || '').toLowerCase();
  if (lower.includes('spring')) return 'SPRING';
  if (lower.includes('summer')) return 'SUMMER';
  return 'WINTER';
};

const asList = (value) => (Array.isArray(value) ? value : value?.data || []);

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return parts.length === 1
    ? parts[0].charAt(0).toUpperCase()
    : `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

// A field of the shared 3-column account grid. `wide` spans the whole row.
function Field({ label, value, wide = false }) {
  return (
    <div className={`acct-field${wide ? ' slot-request__wide' : ''}`}>
      <dt className="acct-label">{label}</dt>
      <dd className="acct-value">{value === undefined || value === null || value === '' ? '—' : value}</dd>
    </div>
  );
}

// Credit allowance of a term: 28 hours, 24 from the eighth semester, a quarter less on probation.
const creditAllowance = (student) => {
  if (!student) return 28;
  let allowance = student.currentSemester >= 8 ? 24 : 28;
  if ((student.academicStanding || 'GOOD_ACADEMIC_STANDING') === 'PROBATION') allowance = Math.ceil(allowance * 0.75);
  return allowance;
};

export default function AdvisorGraduationPlanPage() {
  const { planId } = useParams();
  const [searchParams] = useSearchParams();
  const studentParam = searchParams.get('student');
  const navigate = useNavigate();
  const { showSuccess, showError } = useToast();

  const [students, setStudents] = useState([]);
  const [plan, setPlan] = useState(null);
  const [courses, setCourses] = useState([]);
  const [academicTerms, setAcademicTerms] = useState([]);
  const [approvedExitExams, setApprovedExitExams] = useState([]);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [tab, setTab] = useState('roadmap');
  const [plannedTerms, setPlannedTerms] = useState([]);
  const [activeTermIndex, setActiveTermIndex] = useState(0);
  const [courseSearch, setCourseSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(null); // 'submit' | 'delete'

  const availableTermNames = useMemo(
    () => (academicTerms.length > 0 ? academicTerms.map((t) => t.name) : DEFAULT_TERMS),
    [academicTerms]
  );

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [studentList, courseList, termList, exitList, planData] = await Promise.all([
        advisorService.getAdvisorStudents(),
        advisorService.getCourses(),
        advisorService.getAcademicTerms(),
        advisorService.getExitExamRequests(),
        planId ? graduationService.getPlanById(planId) : Promise.resolve(null),
      ]);
      const termNames = asList(termList).length > 0 ? asList(termList).map((t) => t.name) : DEFAULT_TERMS;
      setStudents(asList(studentList));
      setCourses(asList(courseList));
      setAcademicTerms(asList(termList));
      setApprovedExitExams(asList(exitList).filter((e) => e.status === 'APPROVED'));
      setPlan(planData);

      if (planData?.plannedTerms?.length > 0) {
        setPlannedTerms(
          planData.plannedTerms.map((t) => ({
            termName: t.termName || termNames[0],
            termSeason: t.termSeason || 'WINTER',
            academicYear: t.academicYear || '2025-2026',
            courses: (t.courses || []).map((c) => ({
              courseId: c.course?._id || c.course || c.courseId,
              courseCode: c.courseCode,
              courseName: c.course?.courseName,
              creditHours: c.creditHours || 4,
            })),
          }))
        );
      } else {
        setPlannedTerms([{ termName: termNames[0], termSeason: seasonOf(termNames[0]), academicYear: '2025-2026', courses: [] }]);
      }
      setActiveTermIndex(0);
    } catch (err) {
      setLoadError(
        err?.response?.status && err.response.status < 500
          ? err.response?.data?.message || 'This plan could not be opened.'
          : "Couldn't load the plan. Check your connection and try again."
      );
    } finally {
      setLoading(false);
    }
  }, [planId]);

  useEffect(() => {
    setTab('roadmap');
    load();
  }, [load]);

  const studentId = plan ? String(plan.student?._id || plan.student) : studentParam;
  const student = students.find((s) => String(s._id) === String(studentId)) || plan?.student || null;
  const name = student?.user?.fullName || student?.fullName || 'Student';
  usePageTitleSuffix(student ? name : '');

  // The student's completed courses decide which prerequisites are already met.
  useEffect(() => {
    if (!studentId) return undefined;
    let current = true;
    advisorService
      .getStudentTranscript(studentId)
      .then((res) => { if (current) setRecords(asList(res)); })
      .catch(() => { if (current) setRecords([]); });
    return () => { current = false; };
  }, [studentId]);

  const isReadOnly = Boolean(plan && plan.status !== 'DRAFT');
  const limit = creditAllowance(student);
  const activeTerm = plannedTerms[activeTermIndex] || plannedTerms[0];
  const activeCredits = (activeTerm?.courses || []).reduce((sum, c) => sum + (c.creditHours || 4), 0);

  const passedCodes = new Set(
    records
      .filter((r) => (r.status === 'COMPLETED' || r.grade) && !['F', 'FF'].includes(r.grade?.toUpperCase()))
      .map((r) => r.courseCode || (typeof r.course === 'object' ? r.course?.courseCode : null))
      .filter(Boolean)
  );
  const plannedCodes = new Set(plannedTerms.flatMap((t) => t.courses.map((c) => c.courseCode)).filter(Boolean));
  const exitCourseIds = new Set(
    approvedExitExams
      .filter((e) => String(e.student?._id || e.student) === String(studentId))
      .map((e) => String(e.course?._id || e.course))
  );
  const searchTerm = courseSearch.toLowerCase();
  const bank = courses.filter((c) => {
    if (!c.courseCode || passedCodes.has(c.courseCode) || plannedCodes.has(c.courseCode)) return false;
    if (exitCourseIds.has(String(c._id))) return false; // an approved exit exam covers it
    if (student && c.major && c.major !== 'BOTH' && c.major !== student.major) return false;
    return c.courseCode.toLowerCase().includes(searchTerm) || c.courseName?.toLowerCase().includes(searchTerm);
  });

  const updateTerm = (index, change) =>
    setPlannedTerms((terms) => terms.map((t, i) => (i === index ? { ...t, ...change } : t)));

  const addTerm = () => {
    const used = new Set(plannedTerms.map((t) => t.termName));
    const next = availableTermNames.find((t) => !used.has(t));
    if (!next) {
      showError('All available academic terms have already been added to this plan.', 'Limit reached');
      return;
    }
    setPlannedTerms([...plannedTerms, { termName: next, termSeason: seasonOf(next), academicYear: '2025-2026', courses: [] }]);
    setActiveTermIndex(plannedTerms.length);
  };

  const removeTerm = () => {
    if (plannedTerms.length === 1) {
      showError('A graduation plan must have at least one planned term.', 'Cannot remove term');
      return;
    }
    setPlannedTerms(plannedTerms.filter((_, i) => i !== activeTermIndex));
    setActiveTermIndex(Math.max(0, activeTermIndex - 1));
  };

  const changeTermName = (value) => {
    if (plannedTerms.some((t, i) => i !== activeTermIndex && t.termName === value)) {
      showError('This term is already part of the plan.', 'Duplicate term');
      return;
    }
    updateTerm(activeTermIndex, { termName: value, termSeason: seasonOf(value) });
  };

  const addCourse = (course) => {
    const season = (activeTerm.termSeason || '').toUpperCase();
    const allowed = (course.offeringSeason || []).map((s) => s.toUpperCase());
    if (allowed.length > 0 && !allowed.includes(season)) {
      showError(`${course.courseCode} cannot be assigned to a ${season} term. Allowed seasons: ${course.offeringSeason.join(', ')}.`, 'Offering season');
      return;
    }
    for (const prereq of course.prerequisites || []) {
      const earlier = plannedTerms.slice(0, activeTermIndex).some((t) => t.courses.some((c) => c.courseCode === prereq));
      if (!passedCodes.has(prereq) && !earlier) {
        showError(`Prerequisite "${prereq}" for ${course.courseCode} must be completed in prior terms or scheduled in an earlier term of the plan.`, 'Prerequisite');
        return;
      }
    }
    const credits = course.creditHours || 4;
    if (activeCredits + credits > limit) {
      showError(`Adding ${course.courseCode} exceeds this student's allowance of ${limit} hours for the term.`, 'Credit limit exceeded');
      return;
    }
    updateTerm(activeTermIndex, {
      courses: [...activeTerm.courses, { courseId: course._id, courseCode: course.courseCode, courseName: course.courseName, creditHours: credits }],
    });
  };

  const removeCourse = (courseId) =>
    updateTerm(activeTermIndex, { courses: activeTerm.courses.filter((c) => c.courseId !== courseId) });

  const payload = () => ({
    studentId,
    plannedTerms: plannedTerms.map((t) => ({
      termName: t.termName,
      termSeason: t.termSeason,
      academicYear: t.academicYear,
      courses: t.courses.map((c) => ({ courseId: c.courseId })),
    })),
  });

  const hasCourses = plannedTerms.some((t) => t.courses.length > 0);
  const failed = (err, title, fallback) => showError(err.response?.data?.message || err.message || fallback, title);

  const saveDraft = async () => {
    if (!hasCourses) {
      showError('Map at least one course to a term before saving the plan.', 'Nothing to save');
      return;
    }
    setSaving(true);
    try {
      if (plan) await advisorService.updateGraduationPlan(plan._id, payload());
      else await advisorService.createGraduationPlan(payload());
      showSuccess(`The graduation plan draft of ${name} was saved.`, 'Draft saved');
      navigate('/advisor/graduation-plans');
    } catch (err) {
      failed(err, 'Save failed', 'The draft could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const askToSubmit = () => {
    if (!hasCourses) {
      showError('Map the courses of the plan before submitting it.', 'Nothing to submit');
      return;
    }
    setConfirm('submit');
  };

  const submitPlan = async () => {
    setSaving(true);
    try {
      let id = plan?._id;
      if (id) {
        await advisorService.updateGraduationPlan(id, payload());
      } else {
        const created = await advisorService.createGraduationPlan(payload());
        id = created?.data?._id || created?._id;
      }
      if (id) await advisorService.submitGraduationPlan(id);
      setConfirm(null);
      showSuccess(`The graduation plan of ${name} was sent to the coordinator.`, 'Plan submitted');
      navigate('/advisor/graduation-plans?tab=plans');
    } catch (err) {
      setConfirm(null);
      failed(err, 'Submission blocked', 'The plan could not be submitted.');
    } finally {
      setSaving(false);
    }
  };

  const deletePlan = async () => {
    setSaving(true);
    try {
      await advisorService.deleteGraduationPlan(plan._id);
      setConfirm(null);
      showSuccess(`The draft plan of ${name} was deleted.`, 'Plan deleted');
      navigate('/advisor/graduation-plans');
    } catch (err) {
      setConfirm(null);
      failed(err, 'Delete failed', 'The plan could not be deleted.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <section className="acct-page">
        <div className="acct-skeleton slot-request__skeleton" aria-busy="true" />
      </section>
    );
  }

  if (loadError || !student) {
    return (
      <section className="acct-page">
        <div className="slot-request__state" role="alert">
          <p>{loadError || 'This student or plan could not be found.'}</p>
          <button type="button" className="slot-request__btn slot-request__btn--primary" onClick={load}>Try Again</button>
        </div>
      </section>
    );
  }

  const shown = plan ? displayStatus(plan) : { label: 'New plan', tone: 'draft' };
  const termCredits = (term) => term.courses.reduce((sum, c) => sum + (c.creditHours || 4), 0);

  const mappedColumns = [
    { key: 'courseCode', title: 'Course', nowrap: true },
    { key: 'courseName', title: 'Name', render: (value) => value || '—' },
    { key: 'creditHours', title: 'Credit Hours', nowrap: true, render: (value) => `${value || 4} hrs` },
    ...(isReadOnly
      ? []
      : [{
          key: 'actions',
          title: 'Actions',
          nowrap: true,
          render: (_, row) => (
            <div className="grad-plans__row-actions">
              <button type="button" className="icon-btn is-danger" title="Remove course" aria-label={`Remove ${row.courseCode} from ${activeTerm.termName}`} onClick={() => removeCourse(row.courseId)}>
                <TrashIcon />
              </button>
            </div>
          ),
        }]),
  ];

  const bankColumns = [
    { key: 'courseCode', title: 'Course', nowrap: true },
    { key: 'courseName', title: 'Name' },
    { key: 'creditHours', title: 'Credit Hours', nowrap: true, render: (value) => `${value || 4} hrs` },
    { key: 'offeringSeason', title: 'Seasons', nowrap: true, render: (value) => (value || []).join(', ') || 'Any' },
    {
      key: 'actions',
      title: 'Actions',
      nowrap: true,
      render: (_, course) => (
        <div className="grad-plans__row-actions">
          <button type="button" className="icon-btn" title={`Add to ${activeTerm.termName}`} aria-label={`Add ${course.courseCode} to ${activeTerm.termName}`} onClick={() => addCourse(course)}>
            <PlusIcon />
          </button>
        </div>
      ),
    },
  ];

  return (
    <section className="acct-page">
      <article className="acct-card">
        <div className="acct-identity acct-identity--in-card">
          <div className="acct-identity__avatar" aria-hidden="true">{getInitials(name)}</div>
          <div className="acct-identity__copy slot-request__identity-copy">
            <div className="slot-request__name-row">
              <h3 className="acct-identity__name">{name}</h3>
              <div className="grad-plan__status-actions">
                <StatusText tone={TONES[shown.tone] || 'muted'}>{shown.label}</StatusText>
                {!isReadOnly && (
                  <>
                    {plan && (
                      <button type="button" className="btn btn--danger" disabled={saving} onClick={() => setConfirm('delete')}>
                        Delete Draft
                      </button>
                    )}
                    <button type="button" className="btn btn--outline" disabled={saving} onClick={saveDraft}>Save Draft</button>
                    <button type="button" className="btn btn--primary" disabled={saving} onClick={askToSubmit}>Submit Plan</button>
                  </>
                )}
              </div>
            </div>
            <p className="acct-identity__meta">{student.user?.email || student.gucEmail || student.studentId || '—'}</p>
          </div>
        </div>

        {isReadOnly && (
          <p className="grad-plan__note">This plan was {shown.label.toLowerCase()} and can no longer be edited.</p>
        )}

        <div className="acct-tabs" role="tablist" aria-label="Plan sections">
          {TABS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              id={`grad-plan-tab-${key}`}
              aria-selected={tab === key}
              aria-controls="grad-plan-tabpanel"
              tabIndex={tab === key ? 0 : -1}
              className={`acct-tab${tab === key ? ' is-active' : ''}`}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div id="grad-plan-tabpanel" role="tabpanel" aria-labelledby={`grad-plan-tab-${tab}`} className="acct-panel">
          {tab === 'details' && (
            <dl className="acct-grid">
              <Field label="Student ID" value={student.studentId} />
              <Field label="Major" value={student.major} />
              <Field label="Current semester" value={student.currentSemester ? `Semester ${student.currentSemester}` : null} />
              <Field label="Credit allowance per term" value={`${limit} hrs`} />
              <Field label="Terms in plan" value={pluralize(plannedTerms.length, 'term')} />
              <Field label="Remaining credits" value={plan ? `${plan.totalRemainingCredits ?? 0} hrs` : null} />
              {plan?.submittedAt && <Field label="Submitted at" value={formatDateTime(plan.submittedAt)} />}
              {plan?.decidedAt && <Field label="Decided at" value={formatDateTime(plan.decidedAt)} />}
              {plan?.coordinatorResponse && (
                <>
                  <div className="slot-request__rule" role="separator" />
                  <Field label={isReturned(plan) ? 'Coordinator note (plan returned)' : 'Coordinator note'} value={plan.coordinatorResponse} wide />
                </>
              )}
            </dl>
          )}

          {tab === 'roadmap' && (
            <>
              <div className="grad-plan__section">
                <div className="grad-plan__terms" role="group" aria-label="Terms of the plan">
                  {plannedTerms.map((term, index) => (
                    <button
                      key={term.termName}
                      type="button"
                      className={`chip${index === activeTermIndex ? ' is-active' : ''}`}
                      aria-pressed={index === activeTermIndex}
                      onClick={() => setActiveTermIndex(index)}
                    >
                      {term.termName} ({term.courses.length})
                    </button>
                  ))}
                  {!isReadOnly && (
                    <button type="button" className="icon-btn icon-btn--outlined" title="Add term" aria-label="Add a term to the plan" onClick={addTerm}>
                      <PlusIcon />
                    </button>
                  )}
                </div>
              </div>

              <div className="grad-plan__section">
                <div className="grad-plan__term-bar">
                  <div className="grad-plan__field grad-plan__term-select">
                    <label htmlFor="grad-plan-term">Term</label>
                    <select
                      id="grad-plan-term"
                      className="grad-plan__control"
                      value={activeTerm.termName}
                      disabled={isReadOnly}
                      onChange={(e) => changeTermName(e.target.value)}
                    >
                      {availableTermNames.map((n) => (
                        <option key={n} value={n}>{n}</option>
                      ))}
                    </select>
                  </div>
                  <span className={`grad-plan__credits${activeCredits >= limit ? ' is-full' : ''}`}>
                    {activeCredits} / {limit} credits
                  </span>
                  {!isReadOnly && plannedTerms.length > 1 && (
                    <button type="button" className="btn btn--danger btn--sm" onClick={removeTerm}>Remove Term</button>
                  )}
                </div>
              </div>

              <div className="grad-plan__section">
                <div className="grad-plan__head">
                  <h4>Courses in {activeTerm.termName}</h4>
                  <span>{pluralize(activeTerm.courses.length, 'course')} · {pluralize(termCredits(activeTerm), 'credit')}</span>
                </div>
                <Table
                  columns={mappedColumns}
                  data={activeTerm.courses}
                  keyField="courseId"
                  emptyMessage={isReadOnly ? 'No courses in this term.' : 'No courses in this term yet. Add them from the remaining courses below.'}
                />
              </div>

              {!isReadOnly && (
                <div className="grad-plan__section">
                  <div className="grad-plan__head">
                    <h4>Remaining courses</h4>
                    <span>Courses covered by an approved exit exam are left out.</span>
                  </div>
                  <div className="grad-plan__field grad-plan__search">
                    <label htmlFor="grad-plan-course-search">Search courses</label>
                    <input
                      id="grad-plan-course-search"
                      className="grad-plan__control"
                      type="search"
                      value={courseSearch}
                      onChange={(e) => setCourseSearch(e.target.value)}
                      placeholder="Course code or name"
                      autoComplete="off"
                    />
                  </div>
                  <div className="grad-plan__bank">
                    <Table
                      columns={bankColumns}
                      data={bank}
                      keyField="_id"
                      emptyMessage={courseSearch ? 'No remaining courses match the search.' : 'No remaining courses available.'}
                    />
                  </div>
                </div>
              )}
            </>
          )}
        </div>

      </article>

      {confirm === 'submit' && (
        <ConfirmDialog
          idPrefix="plan-submit"
          eyebrow="Graduation Plan"
          title="Submit this plan?"
          description="The plan goes to the coordinator for a decision. Every remaining course must be assigned or covered by an approved exit exam request."
          tone="primary"
          confirmLabel={saving ? 'Submitting…' : 'Submit Plan'}
          busy={saving}
          onCancel={() => setConfirm(null)}
          onConfirm={submitPlan}
        />
      )}
      {confirm === 'delete' && (
        <ConfirmDialog
          idPrefix="plan-delete"
          eyebrow="Graduation Plan"
          title="Delete this draft plan?"
          description={`The draft graduation plan of ${name} will be permanently removed. This cannot be undone.`}
          tone="danger"
          confirmLabel={saving ? 'Deleting…' : 'Delete Plan'}
          busy={saving}
          onCancel={() => setConfirm(null)}
          onConfirm={deletePlan}
        />
      )}
    </section>
  );
}
