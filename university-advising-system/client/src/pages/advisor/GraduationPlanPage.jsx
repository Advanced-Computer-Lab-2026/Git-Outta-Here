import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { advisorService } from '../../services/advisorService';
import { graduationService } from '../../services/graduationService';
import Table from '../../components/common/Table/Table';
import StatusText from '../../components/common/StatusText/StatusText';
import ConfirmDialog from '../../components/common/ConfirmDialog/ConfirmDialog';
import { PlusIcon, TrashIcon } from '../../components/common/Icons/Icons';
import { useToast } from '../../context/ToastContext';
import { useAdvisingDeadline } from '../../hooks/useAdvisingDeadline';
import DeadlineNotice from '../../components/common/DeadlineNotice/DeadlineNotice';
import { sortByCourseCode } from '../../utils/courseOrder';
import { BACHELOR_LIMITS, BACHELOR_PROJECT_CODE, ELECTIVE_LIMIT_MESSAGE, NO_ELECTIVES_MESSAGE, REQUIRED_ELECTIVES, isHumanitiesCourse } from '../../components/advising/scheduleBuilder/courseRules';
import { useBackGuard } from '../../components/layout/PageTitleContext';
import {
  EXIT_EXAM_META,
  academicYearOf,
  displayStatus,
  formatDateTime,
  pluralize,
  sortTerms,
  termSeasonOf,
  termsFrom,
} from '../../utils/graduationFormat';
import '../../components/common/ProfileView/AccountProfileView.css';
import '../../components/common/SlotChangeRequests/slotChangeRequestAccount.css';
import '../../components/schedule/scheduleTemplate.css';
import './GraduationPlansPage.css';


// One graduation plan of an advisor, on its own page (Reqs 103-107): /advisor/graduation-plans/new?student=<id> to
// create one, /advisor/graduation-plans/<planId> to edit a draft or read a plan that was already submitted.
// One account card with the student and the plan status, and two tabs: Plan details and Roadmap. The roadmap is the
// builder: the terms of the plan, the courses mapped to the selected term, the exit-exam requests of the student and
// the bank of remaining courses.
//
// Rules the page follows (the server enforces the same ones):
// - Planned terms are the active term and the two terms after it, in calendar order: from Winter 2026 come Winter 2026,
//   Spring 2027 and Summer 2027 (Req. 103).
// - A course goes only into a term that has a published offering of it (a draft offering does not count), of a season
//   it is offered in, after its prerequisites, and within the term's credit
//   limit: the student's allowance plus approved extra hours (Req. 59, 103).
// - The bachelor project needs no offering: it goes once into a Winter or Spring term. That term does not use the
//   credit limit; beside the project it holds at most two core and two humanities courses and no electives (they are
//   extra hours), and none for a student on probation (Reqs. 60, 83).
// - A student takes exactly four electives, counting passed ones, those in progress and those in the plan.
// - Submitting needs every remaining core course of the student's major placed in a term, or covered by an approved
//   exit exam; electives and humanities are optional (Req. 107).

const TABS = [['details', 'Plan details'], ['roadmap', 'Graduation roadmap']];
const TONES = { waiting: 'pending', accepted: 'active', rejected: 'danger', draft: 'muted' };
const PLAN_TERMS = 3;
const TYPE_LABELS = { core: 'Core', elective: 'Elective', huma: 'Humanities', exit: 'Exit exam (approved)' };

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

// Credit limit of one planned term, the same rule as the server: 34 hours for semesters 1-4, 30 for 5-6, 28 for 7 and
// 24 from the eighth; a quarter less (rounded up) on probation or from a GPA of 3.70; plus approved extra hours, 34 at most.
const creditAllowance = (student) => {
  if (!student) return 24;
  const sem = student.currentSemester;
  let allowance = 34;
  if (sem >= 5 && sem <= 6) allowance = 30;
  else if (sem === 7) allowance = 28;
  else if (sem >= 8) allowance = 24;
  if (student.academicStanding === 'PROBATION' || (student.gpa && student.gpa >= 3.7)) allowance = Math.ceil(allowance * 0.75);
  return Math.min(34, allowance + (student.approvedExtraHours || 0));
};

const holdsProject = (term) => Boolean(term?.courses.some((c) => c.courseCode === BACHELOR_PROJECT_CODE));

// How many of the courses beside the project are core and how many humanities.
const countWithProject = (others) => ({
  core: others.filter((c) => !isHumanitiesCourse(c) && c.courseType === 'core').length,
  humanities: others.filter(isHumanitiesCourse).length,
});

// Why these courses cannot be taken beside the bachelor project, or null when they can (the server's rule).
const projectTermProblem = (student, others) => {
  if (others.length === 0) return null;
  if (student?.academicStanding === 'PROBATION') {
    return 'A student on probation cannot take courses with the bachelor project, because they would be extra hours.';
  }
  const { core, humanities } = countWithProject(others);
  if (others.some((c) => !isHumanitiesCourse(c) && c.courseType === 'elective')) return `${NO_ELECTIVES_MESSAGE}.`;
  if (others.length > BACHELOR_LIMITS.total) return 'At most four courses can be taken with the bachelor project.';
  if (core > BACHELOR_LIMITS.core) return 'At most two core courses can be taken with the bachelor project.';
  if (humanities > BACHELOR_LIMITS.humanities) return 'At most two humanities courses can be taken with the bachelor project.';
  return null;
};

// What identifies the plan's contents, to tell unsaved changes from a saved plan.
const signatureOf = (terms) =>
  JSON.stringify(terms.map((t) => [t.termName, t.courses.map((c) => String(c.courseId)).sort()]));

export default function AdvisorGraduationPlanPage() {
  const { planId } = useParams();
  const [searchParams] = useSearchParams();
  const studentParam = searchParams.get('student');
  const navigate = useNavigate();
  const { showSuccess, showError } = useToast();
  const advisingDeadline = useAdvisingDeadline();

  const [students, setStudents] = useState([]);
  const [plan, setPlan] = useState(null);
  const [courses, setCourses] = useState([]);
  const [academicTerms, setAcademicTerms] = useState([]);
  const [offerings, setOfferings] = useState([]);
  const [exitRequests, setExitRequests] = useState([]);
  const [records, setRecords] = useState([]);
  const [currentCourses, setCurrentCourses] = useState([]);
  const [recordsLoaded, setRecordsLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // The tab the advisor picked; until then a draft opens on the roadmap (the work) and a plan that is no longer a draft on its details.
  const [pickedTab, setPickedTab] = useState('');
  const [plannedTerms, setPlannedTerms] = useState([]);
  const [activeTermName, setActiveTermName] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(null); // 'submit'
  const [issues, setIssues] = useState([]);
  const [baseline, setBaseline] = useState('');
  const [leaveBack, setLeaveBack] = useState(null);

  // The terms the advisor may plan: the active term and the two after it, plus any term the saved plan already uses.
  const activeTermLabel = useMemo(() => {
    const active = academicTerms.find((t) => t.status === 'ACTIVE') || academicTerms[0];
    return active?.name || null;
  }, [academicTerms]);
  const termOptions = useMemo(() => {
    const names = new Set(activeTermLabel ? termsFrom(activeTermLabel, PLAN_TERMS) : []);
    plannedTerms.forEach((t) => names.add(t.termName));
    return sortTerms([...names].map((termName) => ({ termName }))).map((t) => t.termName);
  }, [activeTermLabel, plannedTerms]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [studentList, courseList, termList, exitList, planData, offeringList] = await Promise.all([
        advisorService.getAdvisorStudents(),
        advisorService.getCourses(),
        advisorService.getAcademicTerms(),
        advisorService.getExitExamRequests(),
        planId ? graduationService.getPlanById(planId) : Promise.resolve(null),
        advisorService.getPublishedOfferings(),
      ]);
      const terms = asList(termList);
      const active = terms.find((t) => t.status === 'ACTIVE') || terms[0];
      setStudents(asList(studentList));
      setCourses(asList(courseList));
      setAcademicTerms(terms);
      setOfferings(asList(offeringList));
      setExitRequests(asList(exitList));
      setPlan(planData);

      let initial;
      if (planData?.plannedTerms?.length > 0) {
        initial = sortTerms(planData.plannedTerms.map((t) => ({
          termName: t.termName,
          courses: (t.courses || []).map((c) => ({
            courseId: c.course?._id || c.course || c.courseId,
            courseCode: c.courseCode,
            courseName: c.course?.courseName,
            creditHours: c.creditHours ?? c.course?.creditHours ?? 0,
          })),
        })));
      } else {
        initial = [{ termName: active?.name || '', courses: [] }];
      }
      setPlannedTerms(initial);
      setActiveTermName(initial[0]?.termName || '');
      setBaseline(signatureOf(initial));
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
    setPickedTab('');
    load();
  }, [load]);

  const studentId = plan ? String(plan.student?._id || plan.student) : studentParam;
  const student = students.find((s) => String(s._id) === String(studentId)) || plan?.student || null;
  const name = student?.user?.fullName || student?.fullName || 'Student';

  // The student's completed courses decide which prerequisites are already met and which courses are still remaining.
  // Current courses (from the student's latest processed schedule) are in progress: shown, but never planned again.
  useEffect(() => {
    if (!studentId) return undefined;
    let current = true;
    setRecordsLoaded(false);
    advisorService
      .getStudentCourseHistory(studentId)
      .then((res) => { if (current) { setRecords(res.completedCourses); setCurrentCourses(res.currentCourses); } })
      .catch(() => { if (current) { setRecords([]); setCurrentCourses([]); } })
      .finally(() => { if (current) setRecordsLoaded(true); });
    return () => { current = false; };
  }, [studentId]);

  // Reqs. 16, 17: after the active term's advising deadline no plan can be created or changed (the server refuses too).
  const isReadOnly = Boolean(plan && plan.status !== 'DRAFT') || advisingDeadline.passed;
  const tab = pickedTab || (isReadOnly ? 'details' : 'roadmap');
  const limit = creditAllowance(student);
  const activeIndex = Math.max(0, plannedTerms.findIndex((t) => t.termName === activeTermName));
  const activeTerm = plannedTerms[activeIndex] || plannedTerms[0];
  const termCredits = (term) => term.courses.reduce((sum, c) => sum + (c.creditHours || 0), 0);
  const activeCredits = activeTerm ? termCredits(activeTerm) : 0;

  const passedCodes = new Set(
    records
      .filter((r) => (r.status === 'COMPLETED' || r.grade) && !['F', 'FF', 'FA'].includes(r.grade?.toUpperCase()))
      .map((r) => r.courseCode || (typeof r.course === 'object' ? r.course?.courseCode : null))
      .filter(Boolean)
  );
  const currentCodes = new Set(currentCourses.map((c) => c.courseCode).filter(Boolean));
  const plannedCodes = new Set(plannedTerms.flatMap((t) => t.courses.map((c) => c.courseCode)).filter(Boolean));
  const studentExitRequests = exitRequests.filter((e) => String(e.student?._id || e.student) === String(studentId));
  const exitCourseIds = new Set(
    studentExitRequests.filter((e) => e.status === 'APPROVED').map((e) => String(e.course?._id || e.course))
  );

  // Remaining courses of the student: not passed, not covered by an approved exit exam, of their major. Nothing is
  // listed until the transcript has loaded, so a course the student already passed never shows up for a moment.
  const remaining = useMemo(() => {
    if (!recordsLoaded) return [];
    return courses.filter((c) => {
      if (!c.courseCode || passedCodes.has(c.courseCode) || currentCodes.has(c.courseCode)) return false;
      if (exitCourseIds.has(String(c._id))) return false;
      if (student && c.major && c.major !== 'BOTH' && c.major !== student.major) return false;
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courses, records, currentCourses, recordsLoaded, student, exitRequests]);
  // The core courses a plan must place before it can be submitted (Req. 107).
  const required = remaining.filter((c) => c.courseType === 'core' && c.status === 'ACTIVE');
  const missing = required.filter((c) => !plannedCodes.has(c.courseCode));
  // A term lists only the courses offered in its season (Winter, Spring or Summer). A course with no season list is
  // offered in every season.
  const activeSeason = activeTerm ? termSeasonOf(activeTerm.termName) : '';
  const offeredIn = (course) => {
    if (!activeSeason) return true;
    const seasons = (course.offeringSeason || []).map((x) => x.toUpperCase());
    return seasons.length === 0 || seasons.includes(activeSeason);
  };
  // Electives the student has with this plan: passed, in progress or placed in a term, each once.
  const electiveCount = courses.filter((c) => c.courseType === 'elective'
    && (passedCodes.has(c.courseCode) || currentCodes.has(c.courseCode) || plannedCodes.has(c.courseCode))).length;
  // The courses of a term that are taken beside the project (an exit exam is not a course taken).
  const coursesBesideProject = (term) => (term?.courses || [])
    .filter((c) => c.courseCode !== BACHELOR_PROJECT_CODE && !exitCourseIds.has(String(c.courseId)))
    .map((c) => courses.find((x) => String(x._id) === String(c.courseId)) || c);
  // Why a course does not fit the selected term: the bachelor project limits when the project is in it (or is the
  // course being added), the credit limit otherwise.
  const termLimitProblem = (course) => {
    const isProject = course.courseCode === BACHELOR_PROJECT_CODE;
    if (isProject && !['WINTER', 'SPRING'].includes(activeSeason)) return 'The bachelor project can only be planned in a Winter or Spring term.';
    if (isProject || holdsProject(activeTerm)) {
      const added = isProject || course.courseType === 'exit' ? [] : [course];
      return projectTermProblem(student, [...coursesBesideProject(activeTerm), ...added]);
    }
    if (course.courseType === 'elective' && electiveCount >= REQUIRED_ELECTIVES) return ELECTIVE_LIMIT_MESSAGE;
    if (activeCredits + (course.creditHours || 0) > limit) {
      return `Adding ${course.courseCode} exceeds this student's allowance of ${limit} hours for the term.`;
    }
    return null;
  };
  // Courses with a published offering in the selected term; only these (and the bachelor project) can go into it.
  const publishedInActiveTerm = useMemo(() => {
    const name = String(activeTerm?.termName || '').trim().toLowerCase();
    return new Set(offerings
      .filter((o) => o.publicationStatus === 'published' && String(o.term?.name || '').trim().toLowerCase() === name)
      .map((o) => String(o.course?._id || o.course)));
  }, [offerings, activeTerm?.termName]);
  // An approved exit exam course goes into the one term it is taken in (Req. 103), so it is offered here until placed.
  const exitCourses = recordsLoaded
    ? courses.filter((c) => exitCourseIds.has(String(c._id)) && !passedCodes.has(c.courseCode)).map((c) => ({ ...c, courseType: 'exit' }))
    : [];
  // A prerequisite counts when the student passed it or an earlier term of the plan holds it; the same term does not count.
  const prereqsMet = (course, termIndex, terms) =>
    (course.prerequisites || []).every((p) => passedCodes.has(p) || terms.slice(0, termIndex).some((t) => t.courses.some((c) => c.courseCode === p)));
  // Only courses that can be added to the selected term are listed: a published offering in that term, its season, prerequisites met in earlier
  // terms, and within the term's limits. The bachelor project is listed in every term of its seasons, and adding it
  // says why when the courses already in the term do not allow it.
  const bank = sortByCourseCode([...exitCourses, ...remaining]).filter((c) => {
    const isProject = c.courseCode === BACHELOR_PROJECT_CODE;
    return !plannedCodes.has(c.courseCode)
      && (isProject || publishedInActiveTerm.has(String(c._id)))
      && offeredIn(c)
      && prereqsMet(c, activeIndex, plannedTerms)
      && (isProject || !termLimitProblem(c));
  });

  const dirty = !isReadOnly && baseline !== '' && signatureOf(plannedTerms) !== baseline;
  const guardBack = useCallback((proceed) => {
    if (!dirty) return false;
    setLeaveBack(() => proceed);
    return true;
  }, [dirty]);
  useBackGuard(guardBack);

  const updateTerm = (termName, change) =>
    setPlannedTerms((terms) => terms.map((t) => (t.termName === termName ? { ...t, ...change } : t)));

  const addTerm = () => {
    const used = new Set(plannedTerms.map((t) => t.termName));
    const next = termOptions.find((t) => !used.has(t));
    if (!next) {
      showError('This term and the next two are already part of this plan.', 'Limit reached');
      return;
    }
    setPlannedTerms(sortTerms([...plannedTerms, { termName: next, courses: [] }]));
    setActiveTermName(next);
  };

  // Taking a course or a term out can leave a later course without its prerequisite; those courses leave the plan too,
  // and the advisor is told which ones.
  const withoutBrokenPrerequisites = (terms) => {
    const removed = [];
    let current = terms;
    for (let changed = true; changed;) {
      changed = false;
      current = current.map((term, index) => {
        const kept = term.courses.filter((entry) => {
          const course = courses.find((c) => String(c._id) === String(entry.courseId));
          if (!course || prereqsMet(course, index, current)) return true;
          removed.push(entry.courseCode);
          changed = true;
          return false;
        });
        return kept.length === term.courses.length ? term : { ...term, courses: kept };
      });
    }
    return { terms: current, removed };
  };
  const applyTerms = (terms) => {
    const { terms: next, removed } = withoutBrokenPrerequisites(terms);
    setPlannedTerms(next);
    if (removed.length > 0) showError(`${removed.join(', ')} left the plan too, because ${removed.length === 1 ? 'its prerequisite is' : 'their prerequisites are'} no longer planned before ${removed.length === 1 ? 'it' : 'them'}.`, 'Prerequisite');
    return next;
  };

  // The x of a term bubble: the term and its courses leave the plan (the courses go back to the remaining courses).
  const removeTerm = (termName) => {
    if (plannedTerms.length === 1) return;
    const index = plannedTerms.findIndex((t) => t.termName === termName);
    const next = applyTerms(plannedTerms.filter((t) => t.termName !== termName));
    if (termName === activeTermName) setActiveTermName(next[Math.max(0, index - 1)].termName);
  };

  const addCourse = (course) => {
    const season = termSeasonOf(activeTerm.termName);
    const allowed = (course.offeringSeason || []).map((s) => s.toUpperCase());
    if (allowed.length > 0 && !allowed.includes(season)) {
      showError(`${course.courseCode} cannot be assigned to a ${season} term. Allowed seasons: ${course.offeringSeason.join(', ')}.`, 'Offering season');
      return;
    }
    for (const prereq of course.prerequisites || []) {
      const earlier = plannedTerms.slice(0, activeIndex).some((t) => t.courses.some((c) => c.courseCode === prereq));
      if (!passedCodes.has(prereq) && !earlier) {
        showError(`Prerequisite "${prereq}" for ${course.courseCode} must be completed in prior terms or scheduled in an earlier term of the plan.`, 'Prerequisite');
        return;
      }
    }
    const credits = course.creditHours || 0;
    const problem = termLimitProblem(course);
    if (problem) {
      const aboutProject = course.courseCode === BACHELOR_PROJECT_CODE || holdsProject(activeTerm);
      showError(problem, problem === ELECTIVE_LIMIT_MESSAGE ? 'Elective limit' : aboutProject ? 'Bachelor project' : 'Credit limit exceeded');
      return;
    }
    updateTerm(activeTerm.termName, {
      courses: [...activeTerm.courses, { courseId: course._id, courseCode: course.courseCode, courseName: course.courseName, creditHours: credits }],
    });
  };

  const removeCourse = (courseId) =>
    applyTerms(plannedTerms.map((t) => (t.termName === activeTerm.termName ? { ...t, courses: t.courses.filter((c) => c.courseId !== courseId) } : t)));

  const payload = () => ({
    studentId,
    plannedTerms: plannedTerms.map((t) => ({
      termName: t.termName,
      termSeason: termSeasonOf(t.termName),
      academicYear: academicYearOf(t.termName),
      courses: t.courses.map((c) => ({ courseId: c.courseId, isExitExam: exitCourseIds.has(String(c.courseId)) })),
    })),
  });

  const failed = (err, title, fallback) => showError(err.response?.data?.message || err.message || fallback, title);

  // Req. 106: an unfinished plan is saved as a private draft; nothing has to be placed yet.
  const saveDraft = async () => {
    setSaving(true);
    try {
      if (plan) await advisorService.updateGraduationPlan(plan._id, payload());
      else await advisorService.createGraduationPlan(payload());
      setBaseline(signatureOf(plannedTerms));
      showSuccess(`The graduation plan draft of ${name} was saved.`, 'Draft saved');
      navigate('/advisor/graduation-plans');
      return true;
    } catch (err) {
      failed(err, 'Save failed', 'The draft could not be saved.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  // Req. 107: the plan can be submitted only when every required course is placed (or covered by an approved exit exam).
  const askToSubmit = () => {
    const problems = missing.map((c) => `${c.courseCode} · ${c.courseName} is not placed in a term (${c.creditHours} hrs, offered ${(c.offeringSeason || []).join(', ') || 'any season'}).`);
    if (electiveCount !== REQUIRED_ELECTIVES) {
      problems.push(`The student takes exactly ${REQUIRED_ELECTIVES} electives; this plan gives ${electiveCount} (passed, in progress and planned).`);
    }
    if (problems.length > 0) {
      setIssues(problems);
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
      setBaseline(signatureOf(plannedTerms));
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


  const saveAndLeave = async () => {
    setLeaveBack(null);
    await saveDraft();
  };
  const leaveWithoutSaving = () => {
    const proceed = leaveBack;
    setLeaveBack(null);
    proceed();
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

  // The tables of the roadmap sit one under the other, so they share one set of column widths (in %, Actions only when
  // the plan is editable) and their columns line up.
  const COL = { course: 16, name: 30, type: 20, hours: 18, actions: 16 };
  const colTotal = isReadOnly ? 100 - COL.actions : 100;
  const share = (n) => `${(n / colTotal) * 100}%`;

  const mappedColumns = [
    { key: 'courseCode', title: 'Course', nowrap: true, width: share(COL.course) },
    { key: 'courseName', title: 'Name', width: share(COL.name), render: (value, row) => `${value || '—'}${exitCourseIds.has(String(row.courseId)) ? ' (exit exam)' : ''}` },
    {
      key: 'courseType',
      title: 'Course Type',
      nowrap: true,
      width: share(COL.type),
      render: (_, row) => TYPE_LABELS[exitCourseIds.has(String(row.courseId)) ? 'exit' : courses.find((c) => String(c._id) === String(row.courseId))?.courseType] || '—',
    },
    { key: 'creditHours', title: 'Credit Hours', nowrap: true, align: 'center', width: share(COL.hours), render: (value) => `${value || 0} hrs` },
    ...(isReadOnly
      ? []
      : [{
          key: 'actions',
          title: 'Actions',
          nowrap: true,
          align: 'center',
          width: share(COL.actions),
          render: (_, row) => (
            <div className="grad-plans__row-actions">
              <button type="button" className="icon-btn is-danger" title="Remove course" aria-label={`Remove ${row.courseCode} from ${activeTerm.termName}`} onClick={() => removeCourse(row.courseId)}>
                <TrashIcon />
              </button>
            </div>
          ),
        }]),
  ];

  // One list of the student's current and remaining courses. Current courses (in progress this term) come first, read
  // "(in progress)" after the name and have no add icon; remaining courses are the ones that can go into the selected
  // term. A plan that is no longer a draft lists only the current courses.
  const courseListRows = [
    ...sortByCourseCode(currentCourses).map((c) => ({ ...c, _id: `current-${c.courseCode}`, isCurrent: true })),
    ...(isReadOnly ? [] : bank),
  ];
  const courseListColumns = [
    { key: 'courseCode', title: 'Course', nowrap: true, width: share(COL.course) },
    { key: 'courseName', title: 'Name', width: share(COL.name), render: (value, row) => `${value || '—'}${row.isCurrent ? ' (in progress)' : ''}` },
    { key: 'courseType', title: 'Course Type', nowrap: true, width: share(COL.type), render: (value) => TYPE_LABELS[value] || value || '—' },
    { key: 'creditHours', title: 'Credit Hours', nowrap: true, align: 'center', width: share(COL.hours), render: (value) => `${value || 0} hrs` },
    ...(isReadOnly
      ? []
      : [{
          key: 'actions',
          title: 'Actions',
          nowrap: true,
          align: 'center',
          width: share(COL.actions),
          render: (_, course) => (course.isCurrent ? null : (
            <div className="grad-plans__row-actions">
              <button type="button" className="icon-btn" title={`Add to ${activeTerm.termName}`} aria-label={`Add ${course.courseCode} to ${activeTerm.termName}`} onClick={() => addCourse(course)}>
                <PlusIcon />
              </button>
            </div>
          )),
        }]),
  ];

  // Req. 108, 109: where each exit-exam request stands. The table appears only under the term that holds its course,
  // which is the one term the exam is taken in.
  const exitInActiveTerm = studentExitRequests.filter((request) =>
    activeTerm?.courses.some((c) => String(c.courseId) === String(request.course?._id || request.course)));
  const exitColumns = [
    { key: 'courseCode', title: 'Course', nowrap: true, width: share(COL.course) },
    {
      key: 'status',
      title: 'Exit Exam',
      nowrap: true,
      width: share(COL.name),
      render: (value) => {
        const meta = EXIT_EXAM_META[value] || { label: value, tone: 'waiting' };
        return <StatusText tone={TONES[meta.tone] || 'muted'}>{meta.label}</StatusText>;
      },
    },
    {
      key: 'coordinatorResponse',
      title: 'In the Plan',
      width: share(colTotal - COL.course - COL.name),
      render: (_, request) => {
        if (request.status === 'APPROVED') return 'Taken in this term.';
        if (request.status === 'REJECTED') return `Place it in a term before submitting.${request.coordinatorResponse ? ` Coordinator: ${request.coordinatorResponse}` : ''}`;
        return 'Waiting for the coordinator. Until it is approved, the course stays an ordinary course of this term.';
      },
    },
  ];

  return (
    <section className="acct-page">
      {advisingDeadline.passed && (
        <DeadlineNotice>
          {`The advising deadline${advisingDeadline.termName ? ` for ${advisingDeadline.termName}` : ''} has passed. Graduation plans can no longer be created or changed.`}
        </DeadlineNotice>
      )}
      <article className="acct-card">
        <div className="acct-identity acct-identity--in-card">
          <div className="acct-identity__avatar" aria-hidden="true">{getInitials(name)}</div>
          <div className="acct-identity__copy slot-request__identity-copy">
            <div className="slot-request__name-row">
              <h3 className="acct-identity__name">{name}</h3>
              <div className="grad-plan__status-actions">
                {/* The status is shown once the plan is no longer open (submitted, accepted, rejected). */}
                {isReadOnly && <StatusText tone={TONES[shown.tone] || 'muted'}>{shown.label}</StatusText>}
                {!isReadOnly && (
                  <>
                    <button type="button" className="slot-request__btn slot-request__btn--outline" disabled={saving} onClick={saveDraft}>Save Draft</button>
                    <button type="button" className="slot-request__btn slot-request__btn--primary" disabled={saving || !recordsLoaded} onClick={askToSubmit}>Submit Plan</button>
                  </>
                )}
              </div>
            </div>
            <p className="acct-identity__meta">{student.user?.email || student.gucEmail || student.studentId || '—'}</p>
          </div>
        </div>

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
              onClick={() => setPickedTab(key)}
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
              <Field label="Remaining credits" value={`${plannedTerms.reduce((sum, t) => sum + termCredits(t), 0)} hrs · ${pluralize(plannedTerms.length, 'term')}`} />
              <Field label="Submitted at" value={plan?.submittedAt ? formatDateTime(plan.submittedAt) : null} />
              {plan?.decidedAt && <Field label="Decided at" value={formatDateTime(plan.decidedAt)} />}
              {plan?.coordinatorResponse && (
                <>
                  <div className="slot-request__rule" role="separator" />
                  <Field label="Response note" value={plan.coordinatorResponse} wide />
                </>
              )}
            </dl>
          )}

          {tab === 'roadmap' && (
            <>
              <div className="grad-plan__section">
                <div className="grad-plan__terms" role="group" aria-label="Terms of the plan">
                  {plannedTerms.map((term) => {
                    const isActive = term.termName === activeTerm.termName;
                    return (
                      <span
                        key={term.termName}
                        className={`grad-plan__term-chip${isActive ? ' is-active' : ''}`}
                        role="button"
                        tabIndex={0}
                        aria-pressed={isActive}
                        onClick={() => setActiveTermName(term.termName)}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActiveTermName(term.termName); } }}
                      >
                        {term.termName} ({term.courses.length})
                        {!isReadOnly && plannedTerms.length > 1 && (
                          <button type="button" aria-label={`Remove ${term.termName} from the plan`} onClick={(e) => { e.stopPropagation(); removeTerm(term.termName); }}>×</button>
                        )}
                      </span>
                    );
                  })}
                  {!isReadOnly && (
                    <button type="button" className="icon-btn icon-btn--outlined" title="Add term" aria-label="Add a term to the plan" onClick={addTerm}>
                      <PlusIcon />
                    </button>
                  )}
                </div>
              </div>

              <div className="grad-plan__section">
                <div className="grad-plan__head">
                  <h4>Courses</h4>
                  <span className={electiveCount >= REQUIRED_ELECTIVES ? 'is-full' : undefined}>Electives {electiveCount}/{REQUIRED_ELECTIVES}</span>
                  {holdsProject(activeTerm) ? (
                    <span>
                      {activeCredits} credit hours · {student.academicStanding === 'PROBATION'
                        ? 'bachelor project only (probation)'
                        : `with the bachelor project: ${countWithProject(coursesBesideProject(activeTerm)).core}/${BACHELOR_LIMITS.core} core, ${countWithProject(coursesBesideProject(activeTerm)).humanities}/${BACHELOR_LIMITS.humanities} humanities`}
                    </span>
                  ) : (
                    <span className={activeCredits >= limit ? 'is-full' : undefined}>{activeCredits}/{limit} credit hours</span>
                  )}
                </div>
                <Table
                  columns={mappedColumns}
                  data={sortByCourseCode(activeTerm.courses)}
                  keyField="courseId"
                  emptyMessage={isReadOnly ? 'No courses in this term.' : 'No courses in this term yet. Add them from the list below.'}
                />
              </div>

              {exitInActiveTerm.length > 0 && (
                <div className="grad-plan__section">
                  <div className="grad-plan__head">
                    <h4>Exit exam</h4>
                  </div>
                  <Table columns={exitColumns} data={exitInActiveTerm} keyField="_id" />
                </div>
              )}

              <hr className="grad-plan__rule" />
              <div className="grad-plan__section">
                <div className="grad-plan__head">
                  <h4>{isReadOnly ? 'Current courses' : 'Courses'}</h4>
                </div>
                <div className="grad-plan__bank">
                  <Table
                    columns={courseListColumns}
                    data={courseListRows}
                    keyField="_id"
                    emptyMessage={
                      !recordsLoaded
                        ? 'Loading courses…'
                        : isReadOnly
                          ? 'This student has no courses in progress this term.'
                          : 'No course is in progress, and none can be added to this term: the rest are planned, have no published offering in this term, are not offered in this season, waiting for a prerequisite, or over the term\'s limits.'
                    }
                  />
                </div>
              </div>
            </>
          )}
        </div>

      </article>

      {leaveBack && (
        <ConfirmDialog
          idPrefix="plan-save-reminder"
          eyebrow="Graduation Plan"
          title="Save the draft before leaving?"
          description="You changed the plan since the last save."
          tone="primary"
          busy={saving}
          cancelLabel="Leave"
          confirmLabel="Save"
          onCancel={leaveWithoutSaving}
          onDismiss={() => setLeaveBack(null)}
          onConfirm={saveAndLeave}
        />
      )}
      {issues.length > 0 && (
        <ConfirmDialog
          idPrefix="plan-submit-issues"
          eyebrow="Graduation Plan"
          title="Fix before submitting"
          tone="dark"
          cancelLabel={null}
          confirmLabel={null}
          showClose
          onCancel={() => setIssues([])}
        >
          <ul className="template-builder__issues" aria-label="What the plan still needs">
            {issues.map((line) => <li key={line} className="template-builder__issue">{line}</li>)}
          </ul>
        </ConfirmDialog>
      )}
      {confirm === 'submit' && (
        <ConfirmDialog
          idPrefix="plan-submit"
          eyebrow="Graduation Plan"
          title="Submit this plan?"
          description="The plan goes to the coordinator for a decision and can no longer be edited."
          tone="primary"
          confirmLabel={saving ? 'Submitting…' : 'Submit Plan'}
          busy={saving}
          onCancel={() => setConfirm(null)}
          onConfirm={submitPlan}
        />
      )}
    </section>
  );
}
