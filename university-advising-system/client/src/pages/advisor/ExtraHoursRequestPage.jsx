import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Dropdown from '../../components/common/Dropdown/Dropdown';
import { useNavigate } from 'react-router-dom';
import { advisorService } from '../../services/advisorService';
import extraHoursService from '../../services/extraHoursService';
import Table from '../../components/common/Table/Table';
import ConfirmDialog from '../../components/common/ConfirmDialog/ConfirmDialog';
import { TrashIcon } from '../../components/common/Icons/Icons';
import { BACHELOR_LIMITS, BACHELOR_PROJECT_CODE, NO_ELECTIVES_MESSAGE, bachelorCounts } from '../../components/advising/scheduleBuilder/courseRules';
import { useToast } from '../../context/ToastContext';
import DeadlineNotice from '../../components/common/DeadlineNotice/DeadlineNotice';
import '../../components/common/ProfileView/AccountProfileView.css';
import '../../components/common/SlotChangeRequests/slotChangeRequestAccount.css';
import './advisorRequests.css';

// Reqs 83, 84: a new extra credit hours request, on its own page (/advisor/requests/extra-hours?view=create). The advisor
// picks an advising student and the term, then the courses beyond the student's allowance: the student's mandatory
// courses (failed or not yet attended) and the eligible courses of that term, in one list, are added with the plus icon and the requested courses removed with the cross. The total hours are checked
// against the student's maximum and the cost is shown (EGP 800 per hour, EGP 1,000 for a repeated course).

const asList = (value) => (Array.isArray(value) ? value : value?.data || []);

/** Sort key: course code alphabetically by prefix, then numerically by number. */
function courseCodeKey(code) {
  const match = String(code || '').match(/^([A-Za-z]+)\s*(\d+)(.*)$/);
  return match
    ? `${match[1].toUpperCase()} ${String(Number(match[2])).padStart(6, '0')}${match[3].toUpperCase()}`
    : String(code || '').toUpperCase();
}
const byCourseCode = (a, b) => courseCodeKey(a.courseCode).localeCompare(courseCodeKey(b.courseCode));

/** The current academic term: the one running today, otherwise the next to start, otherwise the latest to end. */
function findCurrentTermId(terms, now = Date.now()) {
  const dated = terms
    .map((term) => ({ id: term._id, start: new Date(term.teachingStart).getTime(), end: new Date(term.teachingEnd).getTime() }))
    .filter((term) => !Number.isNaN(term.start) && !Number.isNaN(term.end));
  const running = dated.find((term) => term.start <= now && now <= term.end);
  if (running) return running.id;
  const upcoming = dated.filter((term) => term.start > now).sort((a, b) => a.start - b.start)[0];
  if (upcoming) return upcoming.id;
  return dated.sort((a, b) => b.end - a.end)[0]?.id || terms[0]?._id || '';
}

// A request still holds its courses while it is pending, approved and not reversed (awaiting payment, failed,
// paid or deferred), or cancelled while its payment or deferral waits for the coordinator's reversal.
// The server applies the same rule when a request is submitted.
const holdsCourses = (request) => request.status === 'PENDING'
  || (request.status === 'APPROVED' && !['Refunded', 'Cancelled'].includes(request.settlementStatus))
  || (request.status === 'CANCELLED' && ['Paid', 'Deferred to Next Installment'].includes(request.settlementStatus));

export default function AdvisorExtraHoursRequestPage() {
  const navigate = useNavigate();
  const { showSuccess, showError } = useToast();

  const [students, setStudents] = useState([]);
  const [courses, setCourses] = useState([]);
  const [coursesLoading, setCoursesLoading] = useState(false);
  const [terms, setTerms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [studentId, setStudentId] = useState('');
  const [termId, setTermId] = useState('');
  const [records, setRecords] = useState([]);
  const [heldCodes, setHeldCodes] = useState(() => new Set());
  const [heldCourses, setHeldCourses] = useState([]); // the courses of those requests
  // With the bachelor project planned: the courses already in the term's draft (null while loading).
  const [draftCourses, setDraftCourses] = useState(null);
  const [courseSearch, setCourseSearch] = useState('');
  const [requested, setRequested] = useState([]);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  // The server's extra-hours limit for the chosen student and term (null while loading).
  const [limit, setLimit] = useState(null);
  const [limitError, setLimitError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [studentList, termList] = await Promise.all([
        advisorService.getAdvisorStudents(),
        advisorService.getAcademicTerms(),
      ]);
      setStudents(asList(studentList));
      // Req. 138: Summer courses above the limit are requested by the student, not petitioned here.
      const termItems = asList(termList).filter((term) => term.termType !== 'SUMMER');
      setTerms(termItems);
      setTermId(findCurrentTermId(termItems));
    } catch (err) {
      setLoadError(err.response?.data?.message || err.message || 'Could not load the page. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // The student's record decides which courses are passed (not offered) and which would be repeated (dearer).
  useEffect(() => {
    setRequested([]);
    if (!studentId) {
      setRecords([]);
      return undefined;
    }
    let current = true;
    advisorService
      .getStudentTranscript(studentId)
      .then((res) => { if (current) setRecords(asList(res)); })
      .catch(() => { if (current) setRecords([]); });
    return () => { current = false; };
  }, [studentId]);

  // Courses the student already holds through another extra-hours request for the chosen term are not offered again.
  useEffect(() => {
    setHeldCodes(new Set());
    setHeldCourses([]);
    if (!studentId || !termId) return undefined;
    let current = true;
    advisorService
      .getExtraHoursRequests()
      .then((list) => {
        if (!current) return;
        const idOf = (value) => String(value?._id || value || '');
        const held = asList(list)
          .filter((r) => idOf(r.student) === String(studentId) && idOf(r.term) === String(termId) && holdsCourses(r))
          .flatMap((r) => r.courses || [])
          .filter((c) => c.courseCode);
        setHeldCodes(new Set(held.map((c) => c.courseCode)));
        setHeldCourses(held);
      })
      .catch(() => { if (current) setHeldCodes(new Set()); });
    return () => { current = false; };
  }, [studentId, termId]);

  useEffect(() => {
    setLimit(null);
    setLimitError('');
    if (!studentId || !termId) return undefined;
    let current = true;
    extraHoursService
      .getLimit({ studentId, termId })
      .then((data) => { if (current) setLimit(data); })
      .catch((err) => { if (current) setLimitError(err.response?.data?.message || 'The extra-hours limit could not be loaded.'); });
    return () => { current = false; };
  }, [studentId, termId]);

  const bachelorPlanned = Boolean(limit?.bachelorPlanned);
  useEffect(() => {
    setDraftCourses(null);
    if (!bachelorPlanned || !studentId || !termId) return undefined;
    const term = terms.find((t) => String(t._id) === String(termId));
    let current = true;
    advisorService
      .getDraftSchedule(studentId, term?.name || term?.termName, { withOfferings: false })
      .then((res) => { if (current) setDraftCourses((res?.data?.draft || res?.draft)?.courses || []); })
      // The server checks the same limits on submission, so the form still counts what it knows.
      .catch(() => { if (current) setDraftCourses([]); });
    return () => { current = false; };
  }, [bachelorPlanned, studentId, termId, terms]);

  // Available courses: the student's mandatory courses plus the eligible courses of the chosen term, one list,
  // kept only when the course has a published offering in the active term.
  useEffect(() => {
    setCourses([]);
    if (!studentId || !termId) return undefined;
    let current = true;
    setCoursesLoading(true);
    Promise.allSettled([
      advisorService.getMandatoryCandidates(studentId),
      advisorService.getEligibleCourses(studentId, termId),
      advisorService.getSlotChangeCourses(),
    ]).then(([mandatoryRes, eligibleRes, offeredRes]) => {
      if (!current) return;
      const body = (res) => (res.status === 'fulfilled' ? (res.value?.data ?? res.value) : null);
      const candidates = body(mandatoryRes)?.mandatoryCandidates || {};
      const mandatory = [...(candidates.failedCourses || []), ...(candidates.unattendedCourses || [])]
        .map((c) => ({ ...c, kind: 'Mandatory' }));
      const eligible = (body(eligibleRes)?.eligibleCourses || []).map((c) => ({ ...c, kind: 'Eligible' }));
      const offered = new Set((offeredRes.status === 'fulfilled' ? asList(offeredRes.value) : [])
        .map((c) => String(c.courseCode || '').trim().toUpperCase()));
      const byCode = new Map();
      [...mandatory, ...eligible].forEach((c) => {
        if (!offered.has(String(c.courseCode || '').trim().toUpperCase())) return;
        if (c.courseCode && !byCode.has(c.courseCode)) byCode.set(c.courseCode, { ...c, _id: String(c.courseId || c._id) });
      });
      setCourses([...byCode.values()]);
    }).finally(() => { if (current) setCoursesLoading(false); });
    return () => { current = false; };
  }, [studentId, termId]);

  const student = students.find((s) => String(s._id) === String(studentId));
  const codeOf = (r) => r.courseCode || (typeof r.course === 'object' ? r.course?.courseCode : null);
  const attempted = useMemo(() => new Set(records.map(codeOf).filter(Boolean)), [records]);
  const passed = useMemo(
    () => new Set(records.filter((r) => (r.status === 'COMPLETED' || r.grade) && !['F', 'FF'].includes(r.grade?.toUpperCase())).map(codeOf).filter(Boolean)),
    [records]
  );

  const requestedCodes = new Set(requested.map((rc) => rc.courseCode));
  const available = courses
    .filter((c) => {
      // The bachelor project is planned in the schedule builder (Req. 60), never requested as extra hours.
      if (c.courseCode === BACHELOR_PROJECT_CODE) return false;
      if (passed.has(c.courseCode) || requestedCodes.has(c.courseCode) || heldCodes.has(c.courseCode)) return false;
      const term = courseSearch.trim().toLowerCase();
      return !term || c.courseCode?.toLowerCase().includes(term) || c.courseName?.toLowerCase().includes(term);
    })
    .sort(byCourseCode);

  const totalHours = requested.reduce((sum, rc) => sum + rc.creditHours, 0);
  const totalCost = requested.reduce((sum, rc) => sum + rc.creditHours * (rc.isRepeated ? 1000 : 800), 0);

  // null: no hour limit (the bachelor project's course limits apply); the server checks them on submission.
  const maxHours = limit ? limit.maxNewHours : null;
  const overLimit = (hours) => maxHours !== null && hours > maxHours;
  const limitReason = (hours) => {
    if (limit.probation) return 'Probation students are not eligible for extra credit hours.';
    const rule = limit.graduatingWithinOneYear
      ? 'Students graduating within one year cannot exceed 34 total credit hours.'
      : 'A student not graduating within one year may add at most 3 hours above the standard allowance, and cannot exceed 34 total credit hours.';
    return `${rule} Allowance ${limit.standardAllowance} hrs, already held this term ${limit.heldHours} hrs, still allowed ${maxHours} hrs (requested: ${hours} hrs).`;
  };

  // Req. 60: with the bachelor project, at most two core and two humanities courses (four in all, no electives) can be
  // taken with it. The courses already in the draft and in earlier requests of the term count too, each course once.
  const countWith = (selected) => {
    const known = new Map(courses.map((c) => [c.courseCode, c]));
    const byCode = new Map();
    [...(draftCourses || []), ...heldCourses, ...selected].forEach((c) => {
      if (!c.courseCode || byCode.has(c.courseCode)) return;
      const info = known.get(c.courseCode);
      byCode.set(c.courseCode, {
        courseCode: c.courseCode,
        courseName: c.courseName || info?.courseName,
        courseType: c.courseType || info?.courseType,
        isMandatory: Boolean(c.isMandatory) || info?.kind === 'Mandatory',
      });
    });
    const list = [...byCode.values()];
    return bachelorCounts({ draftCourses: list, eligibleCourses: list });
  };

  // Why this selection breaks a course limit, or '' when it is allowed.
  const courseLimitProblem = (selected, previous) => {
    if (!bachelorPlanned) return '';
    const before = countWith(previous);
    const after = countWith(selected);
    if (after.electives > before.electives) return `${NO_ELECTIVES_MESSAGE}.`;
    const rules = [
      ['core', 'At most two core courses can be taken with the bachelor project.'],
      ['humanities', 'At most two humanities courses can be taken with the bachelor project.'],
      ['total', 'At most four courses can be taken with the bachelor project.'],
    ];
    const broken = rules.find(([key]) => after[key] > BACHELOR_LIMITS[key] && after[key] > before[key]);
    return broken ? `${broken[1]} Courses already in the draft or in earlier requests of this term are counted.` : '';
  };
  const courseCounts = bachelorPlanned ? countWith(requested) : null;

  // Reqs. 16, 17: after the chosen term's advising deadline no request can be submitted for it (the server refuses too).
  const chosenTerm = terms.find((t) => String(t._id) === String(termId));
  const deadlineTime = chosenTerm?.advisingDeadline ? new Date(chosenTerm.advisingDeadline).getTime() : NaN;
  const termClosed = !Number.isNaN(deadlineTime) && deadlineTime <= Date.now();
  const termClosedMessage = `The advising deadline for ${chosenTerm?.name || 'this term'} has passed. Extra hours can no longer be requested for it.`;

  const addCourse = (course) => {
    const added = course.creditHours || 4;
    if (!studentId || !termId) {
      showError('Choose an advising student and a term first.', 'Request incomplete');
      return;
    }
    if (termClosed) {
      showError(termClosedMessage, 'Advising deadline passed');
      return;
    }
    if (!limit) {
      showError(limitError || 'The extra-hours limit is still loading. Try again in a moment.', 'Limit not ready');
      return;
    }
    if (overLimit(totalHours + added)) {
      showError(limitReason(totalHours + added), 'Credit limit exceeded');
      return;
    }
    if (bachelorPlanned && draftCourses === null) {
      showError('The courses already in the draft are still loading. Try again in a moment.', 'Limit not ready');
      return;
    }
    const entry = { courseId: course._id, courseCode: course.courseCode, courseName: course.courseName, creditHours: added, kind: course.kind, isRepeated: attempted.has(course.courseCode) };
    const problem = courseLimitProblem([...requested, entry], requested);
    if (problem) {
      showError(problem, 'Course not allowed');
      return;
    }
    setRequested([...requested, entry]);
  };

  const askToSubmit = () => {
    if (termClosed) {
      showError(termClosedMessage, 'Advising deadline passed');
      return;
    }
    if (!studentId || !termId || requested.length === 0) {
      showError('Choose an advising student and a term, and add at least one course.', 'Request incomplete');
      return;
    }
    if (limit && overLimit(totalHours)) {
      showError(limitReason(totalHours), 'Too many hours');
      return;
    }
    const problem = courseLimitProblem(requested, []);
    if (problem) {
      showError(problem, 'Too many courses');
      return;
    }
    setConfirming(true);
  };

  const submit = async () => {
    setSaving(true);
    try {
      await advisorService.createExtraHoursRequest({
        studentId,
        termId,
        requestedCourses: requested.map((rc) => ({ courseId: rc.courseId, isRepeated: rc.isRepeated })),
      });
      setConfirming(false);
      showSuccess(`The extra hours request of ${student?.user?.fullName || student?.fullName || 'the student'} (${totalHours} hrs) was sent to the coordinator.`, 'Petition submitted');
      navigate('/advisor/requests/extra-hours');
    } catch (err) {
      setConfirming(false);
      showError(err.response?.data?.message || err.message || 'The request could not be submitted.', 'Submission failed');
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

  if (loadError) {
    return (
      <section className="acct-page">
        <div className="slot-request__state" role="alert">
          <p>{loadError}</p>
          <button type="button" className="slot-request__btn slot-request__btn--primary" onClick={load}>Try Again</button>
        </div>
      </section>
    );
  }

  // The two tables sit one under the other, so they share one set of columns and widths and line up.
  const rateOf = (isRepeated) => (isRepeated ? 1000 : 800);
  const priceText = (isRepeated) => `EGP ${rateOf(isRepeated).toLocaleString()}${isRepeated ? ' (repeated)' : ''}`;
  const COLS = [
    { key: 'courseCode', title: 'Course', nowrap: true, width: '11%' },
    { key: 'courseName', title: 'Name', width: '23%', render: (value) => value || '—' },
    { key: 'kind', title: 'Type', nowrap: true, width: '11%', render: (value) => value || '—' },
    { key: 'creditHours', title: 'Credit Hours', nowrap: true, width: '12%', render: (value) => `${value || 4} hrs` },
    { key: 'rate', title: 'Price per Hour', nowrap: true, width: '19%' },
    { key: 'subtotal', title: 'Subtotal', nowrap: true, width: '13%' },
  ];
  const ACTIONS_WIDTH = '11%';

  const requestedColumns = [
    ...COLS.map((col) => {
      if (col.key === 'rate') return { ...col, render: (_, rc) => priceText(rc.isRepeated) };
      if (col.key === 'subtotal') return { ...col, render: (_, rc) => `EGP ${((rc.creditHours || 4) * rateOf(rc.isRepeated)).toLocaleString()}` };
      return col;
    }),
    {
      key: 'actions',
      title: 'Actions',
      nowrap: true,
      width: ACTIONS_WIDTH,
      render: (_, rc) => (
        <div className="adv-request__row-actions">
          <button type="button" className="icon-btn icon-btn--lg is-danger" title="Remove course" aria-label={`Remove ${rc.courseCode} from the request`} onClick={() => setRequested(requested.filter((r) => r.courseId !== rc.courseId))}>
            <TrashIcon />
          </button>
        </div>
      ),
    },
  ];

  const availableColumns = [
    ...COLS.map((col) => {
      // The price is shown before the course is added: a course the student attempted before is a repeated course.
      if (col.key === 'rate') return { ...col, render: (_, course) => priceText(attempted.has(course.courseCode)) };
      if (col.key === 'subtotal') return { ...col, render: (_, course) => `EGP ${((course.creditHours || 4) * rateOf(attempted.has(course.courseCode))).toLocaleString()}` };
      return col;
    }),
    {
      key: 'actions',
      title: 'Actions',
      nowrap: true,
      width: ACTIONS_WIDTH,
      render: (_, course) => (
        <div className="adv-request__row-actions">
          <button type="button" className="icon-btn icon-btn--lg" title="Add to the request" aria-label={`Add ${course.courseCode} to the request`} onClick={() => addCourse(course)}>
            +
          </button>
        </div>
      ),
    },
  ];

  return (
    <section className="acct-page">
      {termClosed && <DeadlineNotice>{termClosedMessage}</DeadlineNotice>}
      <article className="acct-card">
        <div className="acct-panel">
          <div className="adv-request__section">
            <div className="adv-request__fields">
              <div className="adv-request__field">
                <label htmlFor="extra-hours-student">Advising student</label>
                <Dropdown
                  id="extra-hours-student"
                  ariaLabel="Advising student"
                  options={students.map((s) => ({ value: String(s._id), label: `${s.user?.fullName || s.fullName} (${s.studentId}) · Semester ${s.currentSemester || 5}` }))}
                  value={studentId}
                  placeholder="Choose an advising student"
                  noun="students"
                  onChange={setStudentId}
                />
              </div>
              <div className="adv-request__field">
                <label htmlFor="extra-hours-term">Academic term</label>
                <Dropdown
                  id="extra-hours-term"
                  ariaLabel="Academic term"
                  options={terms.map((t) => ({ value: String(t._id), label: t.name || t.termName }))}
                  value={String(termId || '')}
                  placeholder="Choose a term"
                  noun="terms"
                  onChange={setTermId}
                />
              </div>
            </div>
          </div>

          <div className="adv-request__section">
            <div className="adv-request__head">
              <h4>Requested courses</h4>
              <span className={maxHours !== null && totalHours >= maxHours && studentId ? 'is-full' : undefined}>
                {maxHours === null ? `${totalHours} hrs` : `${totalHours}/${maxHours} hrs`}
                {courseCounts ? ` · Core ${courseCounts.core}/${BACHELOR_LIMITS.core} · Humanities ${courseCounts.humanities}/${BACHELOR_LIMITS.humanities}` : ''}
                {' · '}EGP {totalCost.toLocaleString()}
              </span>
            </div>
            <div className="adv-request__scroll adv-request__scroll--static">
            <Table
              columns={requestedColumns}
              data={[...requested].sort(byCourseCode)}
              keyField="courseId"
              emptyMessage={!studentId
                ? 'Choose an advising student first.'
                : limitError
                  || (maxHours === 0
                    ? `No extra hours can be requested for this student this term (allowance ${limit.standardAllowance} hrs, already held ${limit.heldHours} hrs).`
                    : 'No courses requested yet. Add them from the courses below.')}
            />
            </div>
          </div>

          <div className="adv-request__section">
            <div className="adv-request__head">
              <h4>Available courses</h4>
            </div>
            <div className="adv-request__field">
              <label htmlFor="extra-hours-course-search">Search courses</label>
              <input
                id="extra-hours-course-search"
                type="search"
                className="adv-request__control"
                value={courseSearch}
                disabled={!studentId}
                onChange={(e) => setCourseSearch(e.target.value)}
                placeholder="Course code or name"
                autoComplete="off"
              />
            </div>
            <div className="adv-request__scroll">
              <Table
                columns={availableColumns}
                data={studentId ? available : []}
                keyField="_id"
                emptyMessage={
                  !studentId ? 'Choose an advising student first.'
                    : !termId ? 'Choose a term first.'
                      : coursesLoading ? 'Loading…'
                        : courseSearch.trim() ? 'No courses match the search.'
                          : 'No mandatory or eligible courses offered in the active term for this student.'
                }
              />
            </div>
          </div>
        </div>

        <div className="adv-request__actions">
          <button type="button" className="slot-request__btn slot-request__btn--outline" disabled={saving} onClick={() => navigate('/advisor/requests/extra-hours')}>
            Cancel
          </button>
          <button type="button" className="slot-request__btn slot-request__btn--primary" disabled={saving || termClosed} onClick={askToSubmit}>
            {saving ? 'Submitting…' : 'Submit Petition'}
          </button>
        </div>
      </article>

      {confirming && (
        <ConfirmDialog
          idPrefix="extra-hours-submit"
          eyebrow="Extra Credit Hours"
          title="Submit this petition?"
          description={`The petition asks for ${totalHours} credit hours (EGP ${totalCost.toLocaleString()}) for ${student?.user?.fullName || student?.fullName || 'the student'}.`}
          tone="primary"
          confirmLabel={saving ? 'Submitting…' : 'Submit Petition'}
          busy={saving}
          onCancel={() => setConfirming(false)}
          onConfirm={submit}
        />
      )}
    </section>
  );
}
