import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Dropdown from '../../components/common/Dropdown/Dropdown';
import { useNavigate } from 'react-router-dom';
import { advisorService } from '../../services/advisorService';
import Table from '../../components/common/Table/Table';
import { TrashIcon } from '../../components/common/Icons/Icons';
import { useToast } from '../../context/ToastContext';
import { useAdvisingDeadline } from '../../hooks/useAdvisingDeadline';
import DeadlineNotice from '../../components/common/DeadlineNotice/DeadlineNotice';
import '../../components/common/ProfileView/AccountProfileView.css';
import '../../components/common/SlotChangeRequests/slotChangeRequestAccount.css';
import './advisorRequests.css';

// Req. 108: a new exit exam request, on its own page (/advisor/requests/exit-exams/new). The advisor picks a student who
// has a graduation plan, one of the student's failed courses and explains why the course cannot be placed in a term
// before graduation. One card: the student and a search, the failed courses, the selected course and the justification.

const asList = (value) => (Array.isArray(value) ? value : value?.data || []);

export default function AdvisorExitExamRequestPage() {
  const navigate = useNavigate();
  const { showSuccess, showError } = useToast();
  const advisingDeadline = useAdvisingDeadline();

  const [students, setStudents] = useState([]);
  const [plans, setPlans] = useState([]);
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [studentId, setStudentId] = useState('');
  const [records, setRecords] = useState([]);
  const [courseSearch, setCourseSearch] = useState('');
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [studentList, planList, courseList] = await Promise.all([
        advisorService.getAdvisorStudents(),
        advisorService.getGraduationPlans(),
        advisorService.getCourses(),
      ]);
      setStudents(asList(studentList));
      setPlans(asList(planList));
      setCourses(asList(courseList));
    } catch (err) {
      setLoadError(err.response?.data?.message || err.message || 'Could not load the page. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // The student's completed and failed courses, to offer the failed ones.
  useEffect(() => {
    setSelectedCourse(null);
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

  // Only students who have a graduation plan can have an exit exam requested.
  const eligibleStudents = useMemo(() => {
    const withPlans = new Set(plans.map((p) => String(p.student?._id || p.student)));
    return students.filter((s) => withPlans.has(String(s._id)));
  }, [students, plans]);

  const failedCourses = useMemo(() => {
    const term = courseSearch.trim().toLowerCase();
    return records
      .filter((r) => r.grade === 'F' || r.grade === 'FF' || r.status === 'FAILED')
      .map((r) => {
        const code = r.courseCode || (typeof r.course === 'object' ? r.course?.courseCode : null);
        const catalog = courses.find((c) => c.courseCode === code) || (typeof r.course === 'object' ? r.course : null);
        return {
          _id: catalog?._id || r.courseId || r._id,
          courseCode: code || 'UNKNOWN',
          courseName: catalog?.courseName || r.courseName || 'Failed course',
          creditHours: catalog?.creditHours || r.creditHours || 4,
        };
      })
      .filter((c) => c.courseCode !== 'UNKNOWN')
      .filter((c) => !term || c.courseCode.toLowerCase().includes(term) || c.courseName.toLowerCase().includes(term));
  }, [records, courses, courseSearch]);

  const submit = async () => {
    if (!studentId || !selectedCourse || !reason.trim()) {
      showError('Choose a student, pick the failed course and explain why it cannot be placed in a term.', 'Request incomplete');
      return;
    }
    setSaving(true);
    try {
      await advisorService.createExitExamRequest({ studentId, courseId: selectedCourse._id || selectedCourse.courseId, reason });
      const student = students.find((s) => String(s._id) === String(studentId));
      showSuccess(
        `The exit exam request for ${selectedCourse.courseCode} of ${student?.user?.fullName || 'the student'} was sent to the coordinator.`,
        'Request submitted'
      );
      navigate('/advisor/requests/exit-exams');
    } catch (err) {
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

  const failedColumns = [
    { key: 'courseCode', title: 'Course', nowrap: true, width: '18%' },
    { key: 'courseName', title: 'Name', width: '46%' },
    { key: 'creditHours', title: 'Credit Hours', nowrap: true, width: '20%', render: (value) => `${value} hrs` },
    {
      key: 'actions',
      title: 'Actions',
      nowrap: true,
      width: '16%',
      render: (_, course) => (
        <div className="adv-request__row-actions adv-request__row-actions--start">
          <button type="button" className="icon-btn icon-btn--lg" title="Select course" aria-label={`Select ${course.courseCode}`} onClick={() => setSelectedCourse(course)}>
            +
          </button>
        </div>
      ),
    },
  ];

  const selectedColumns = [
    { key: 'courseCode', title: 'Course', nowrap: true, width: '18%' },
    { key: 'courseName', title: 'Name', width: '46%' },
    { key: 'creditHours', title: 'Credit Hours', nowrap: true, width: '20%', render: (value) => `${value} hrs` },
    {
      key: 'actions',
      title: 'Actions',
      nowrap: true,
      width: '16%',
      render: () => (
        <div className="adv-request__row-actions adv-request__row-actions--start">
          <button type="button" className="icon-btn icon-btn--lg is-danger" title="Remove course" aria-label="Remove the selected course and choose a different one" onClick={() => setSelectedCourse(null)}>
            <TrashIcon />
          </button>
        </div>
      ),
    },
  ];

  return (
    <section className="acct-page">
      {advisingDeadline.passed && (
        <DeadlineNotice>
          {`The advising deadline${advisingDeadline.termName ? ` for ${advisingDeadline.termName}` : ''} has passed. New exit exam requests can no longer be created.`}
        </DeadlineNotice>
      )}
      <article className="acct-card">
        <div className="acct-panel">
          <div className="adv-request__section">
            <div className="adv-request__fields">
              <div className="adv-request__field">
                <label htmlFor="exit-exam-student">Advising student</label>
                <Dropdown
                  id="exit-exam-student"
                  ariaLabel="Advising student"
                  options={eligibleStudents.map((s) => ({ value: String(s._id), label: `${s.user?.fullName || s.fullName || 'Unknown student'} (${s.studentId})${s.major ? ` · ${s.major}` : ''}` }))}
                  value={studentId}
                  placeholder="Choose a student with a graduation plan"
                  noun="students"
                  onChange={setStudentId}
                />
              </div>
              <div className="adv-request__field">
                <label htmlFor="exit-exam-course-search">Search failed courses</label>
                <input
                  id="exit-exam-course-search"
                  type="search"
                  className="adv-request__control"
                  value={courseSearch}
                  disabled={!studentId}
                  onChange={(e) => setCourseSearch(e.target.value)}
                  placeholder="Course code or name"
                  autoComplete="off"
                />
              </div>
            </div>
          </div>

          <div className="adv-request__section">
            <div className="adv-request__head">
              <h4>Selected course</h4>
            </div>
            <div className="adv-request__scroll adv-request__scroll--static">
            <Table
              columns={selectedColumns}
              data={selectedCourse ? [selectedCourse] : []}
              keyField="_id"
              emptyMessage="No course selected yet. Choose one of the failed courses below."
            />
            </div>
          </div>

          <div className="adv-request__section">
            <div className="adv-request__head">
              <h4>Failed courses</h4>
              <span>The course must be one the student failed.</span>
            </div>
            <div className="adv-request__scroll">
              <Table
                columns={failedColumns}
                data={failedCourses.filter((course) => !selectedCourse || String(course._id) !== String(selectedCourse._id))}
                keyField="_id"
                emptyMessage={studentId ? (selectedCourse ? 'No other failed courses.' : 'No failed courses found.') : 'Choose a student first.'}
              />
            </div>
          </div>

          <div className="adv-request__section">
            <div className="adv-request__field">
              <label htmlFor="exit-exam-reason">Reason</label>
              <textarea
                id="exit-exam-reason"
                className="adv-request__control"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Explain why the course cannot be placed in the next Winter, Spring or Summer term"
              />
            </div>
          </div>
        </div>

        <div className="adv-request__actions">
          <button type="button" className="slot-request__btn slot-request__btn--outline" disabled={saving} onClick={() => navigate('/advisor/requests/exit-exams')}>
            Cancel
          </button>
          <button type="button" className="slot-request__btn slot-request__btn--primary" disabled={saving || advisingDeadline.passed} onClick={submit}>
            {saving ? 'Submitting…' : 'Submit Request'}
          </button>
        </div>
      </article>
    </section>
  );
}
