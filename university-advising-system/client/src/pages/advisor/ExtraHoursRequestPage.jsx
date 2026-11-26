import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Dropdown from '../../components/common/Dropdown/Dropdown';
import { useNavigate } from 'react-router-dom';
import { advisorService } from '../../services/advisorService';
import Table from '../../components/common/Table/Table';
import ConfirmDialog from '../../components/common/ConfirmDialog/ConfirmDialog';
import { CloseIcon, PlusIcon } from '../../components/common/Icons/Icons';
import { BACHELOR_PROJECT_CODE } from '../../components/advising/scheduleBuilder/courseRules';
import { useToast } from '../../context/ToastContext';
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

const allowanceOf = (student) => {
  const sem = student?.currentSemester || 5;
  let standard = 30;
  if (sem <= 4) standard = 34;
  else if (sem <= 6) standard = 30;
  else if (sem === 7) standard = 28;
  else standard = 24;
  const graduating = sem >= 9;
  return { standard, maxAllowed: graduating ? 34 : Math.min(34, standard + 3), graduating, sem };
};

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
  const [courseSearch, setCourseSearch] = useState('');
  const [requested, setRequested] = useState([]);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [studentList, termList] = await Promise.all([
        advisorService.getAdvisorStudents(),
        advisorService.getAcademicTerms(),
      ]);
      setStudents(asList(studentList));
      const termItems = asList(termList);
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
    if (!studentId || !termId) return undefined;
    let current = true;
    advisorService
      .getExtraHoursRequests()
      .then((list) => {
        if (!current) return;
        const idOf = (value) => String(value?._id || value || '');
        const codes = new Set();
        asList(list)
          .filter((r) => idOf(r.student) === String(studentId) && idOf(r.term) === String(termId) && holdsCourses(r))
          .forEach((r) => (r.courses || []).forEach((c) => c.courseCode && codes.add(c.courseCode)));
        setHeldCodes(codes);
      })
      .catch(() => { if (current) setHeldCodes(new Set()); });
    return () => { current = false; };
  }, [studentId, termId]);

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
  const allowance = allowanceOf(student);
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

  const addCourse = (course) => {
    const added = course.creditHours || 4;
    if (totalHours + added > allowance.maxAllowed) {
      showError(
        allowance.graduating
          ? `Students graduating within one year cannot exceed 34 credit hours (requested total: ${totalHours + added} hrs).`
          : `A semester ${allowance.sem} student has a standard allowance of ${allowance.standard} hrs and may add at most 3 extra hours (maximum: ${allowance.maxAllowed} hrs, requested total: ${totalHours + added} hrs).`,
        'Credit limit exceeded'
      );
      return;
    }
    setRequested([...requested, { courseId: course._id, courseCode: course.courseCode, courseName: course.courseName, creditHours: added, isRepeated: attempted.has(course.courseCode) }]);
  };

  const askToSubmit = () => {
    if (!studentId || !termId || requested.length === 0) {
      showError('Choose an advising student and a term, and add at least one course.', 'Request incomplete');
      return;
    }
    if (totalHours > allowance.maxAllowed) {
      showError(`The requested hours (${totalHours} hrs) exceed this student's maximum of ${allowance.maxAllowed} hrs.`, 'Too many hours');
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

  const requestedColumns = [
    { key: 'courseCode', title: 'Course', nowrap: true },
    { key: 'courseName', title: 'Name', render: (value) => value || '—' },
    { key: 'creditHours', title: 'Credit Hours', nowrap: true, render: (value) => `${value} hrs` },
    { key: 'rate', title: 'Price per Hour', nowrap: true, render: (_, rc) => `EGP ${(rc.isRepeated ? 1000 : 800).toLocaleString()}${rc.isRepeated ? ' (repeated)' : ''}` },
    { key: 'subtotal', title: 'Subtotal', nowrap: true, render: (_, rc) => `EGP ${(rc.creditHours * (rc.isRepeated ? 1000 : 800)).toLocaleString()}` },
    {
      key: 'actions',
      title: 'Actions',
      nowrap: true,
      align: 'center',
      render: (_, rc) => (
        <div className="adv-request__row-actions">
          <button type="button" className="icon-btn is-danger" title="Remove course" aria-label={`Remove ${rc.courseCode} from the request`} onClick={() => setRequested(requested.filter((r) => r.courseId !== rc.courseId))}>
            <CloseIcon />
          </button>
        </div>
      ),
    },
  ];

  const availableColumns = [
    { key: 'courseCode', title: 'Course', nowrap: true },
    { key: 'courseName', title: 'Name' },
    { key: 'kind', title: 'Type', nowrap: true },
    { key: 'creditHours', title: 'Credit Hours', nowrap: true, render: (value) => `${value || 4} hrs` },
    {
      key: 'actions',
      title: 'Actions',
      nowrap: true,
      align: 'center',
      render: (_, course) => (
        <div className="adv-request__row-actions">
          <button type="button" className="icon-btn" title="Add to the request" aria-label={`Add ${course.courseCode} to the request`} onClick={() => addCourse(course)}>
            <PlusIcon />
          </button>
        </div>
      ),
    },
  ];

  return (
    <section className="acct-page">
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
              <span className={totalHours >= allowance.maxAllowed ? 'is-full' : undefined}>
                {totalHours}/{allowance.maxAllowed} hrs · EGP {totalCost.toLocaleString()}
              </span>
            </div>
            <Table
              columns={requestedColumns}
              data={[...requested].sort(byCourseCode)}
              keyField="courseId"
              emptyMessage={studentId ? 'No courses requested yet. Add them from the courses below.' : 'Choose an advising student first.'}
            />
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
          <button type="button" className="slot-request__btn slot-request__btn--primary" disabled={saving} onClick={askToSubmit}>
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
