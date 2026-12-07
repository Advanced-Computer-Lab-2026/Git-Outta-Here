import React, { useCallback, useEffect, useMemo, useState } from 'react';
import StatusText from '../common/StatusText/StatusText';
import Dropdown from '../common/Dropdown/Dropdown';
import ExamTimetable from './ExamTimetable';
import { examScheduleService } from '../../services/examScheduleService';
import advisorService from '../../services/advisorService';
import { useToast } from '../../context/ToastContext';
import { useSessionState } from '../../hooks/useSessionState';
import {
  TYPE_LABELS, STATE_LABELS, STATE_TONES, KIND_LABELS, formatPeriod, slotsOf, examDays,
} from '../../utils/examFormat';
import '../common/ProfileView/AccountProfileView.css';
import '../common/SlotChangeRequests/slotChangeRequestAccount.css';
import '../common/SlotChangeRequests/slotChangeRequests.css';
import '../../pages/administrator/adminOfferings.css';
import './exams.css';

const COURSE_TYPES = [{ value: '', label: 'Core and elective' }, { value: 'core', label: 'Core' }, { value: 'elective', label: 'Elective' }];

/**
 * Req. 163 — the published exam schedule for an advisor, laid out like the Administrator's schedule page: the same head,
 * filters and grid, read only. Only the latest published version is shown; it can be narrowed to one advising student.
 */
export default function AdvisorExams() {
  const { showError } = useToast();
  const [schedules, setSchedules] = useState(null);
  const [error, setError] = useState('');
  const [type, setType] = useSessionState('exams:advisor:type', 'MIDTERM');
  const [detail, setDetail] = useState(null);
  const [advisees, setAdvisees] = useState([]);
  const [studentId, setStudentId] = useSessionState('exams:advisor:student', '');
  const [semester, setSemester] = useSessionState('exams:advisor:semester', '');
  const [courseType, setCourseType] = useSessionState('exams:advisor:courseType', '');

  const load = useCallback(async () => {
    setError('');
    try {
      setSchedules(await examScheduleService.list());
    } catch (err) {
      setError(err.response?.data?.message || 'The exam schedule could not be loaded. Try again in a moment.');
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    advisorService.getAdvisorStudents().then((list) => setAdvisees(Array.isArray(list) ? list : [])).catch(() => setAdvisees([]));
  }, []);

  const types = useMemo(() => (schedules || []).map((s) => s.type), [schedules]);
  const activeType = types.includes(type) ? type : (types[0] || '');
  const summary = (schedules || []).find((s) => s.type === activeType) || null;

  useEffect(() => {
    if (!summary) return undefined;
    let cancelled = false;
    examScheduleService.get(summary._id, studentId ? { studentId } : undefined)
      .then((data) => { if (!cancelled) setDetail(data); })
      .catch((err) => {
        if (cancelled) return;
        setDetail(null);
        if (studentId) setStudentId('');
        showError(err.response?.data?.message || 'The exam schedule could not be loaded. Try again in a moment.', 'Could not load');
      });
    return () => { cancelled = true; };
  }, [summary?._id, summary?.state, studentId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) {
    return (
      <div className="slot-request__state" role="alert">
        <p>{error}</p>
        <button type="button" className="slot-request__btn slot-request__btn--primary" onClick={load}>Try Again</button>
      </div>
    );
  }
  if (!schedules) return <div className="exams__empty">Loading exam schedule…</div>;
  if (!schedules.length) {
    return (
      <section className="acct-page">
        <article className="acct-card"><div className="acct-panel"><p className="exams__empty">No exam schedule has been published yet. It appears here as soon as the Coordinator publishes it.</p></div></article>
      </section>
    );
  }

  // The answer of the other tab is not shown while this one loads.
  const current = detail && detail._id === summary._id ? detail : null;
  const courses = new Map((current?.courses || []).map((course) => [course.courseCode, course]));
  const changed = new Set((current?.decisions || []).filter((d) => d.decision === 'CHANGED').map((d) => d.courseCode));
  const semesterOptions = [...new Set((current?.courses || []).flatMap((course) => course.semesters || []))].sort((a, b) => a - b);
  const placements = (current?.placements || []).filter((p) => {
    const course = courses.get(p.courseCode);
    if (!semester && !courseType) return true;
    if (!course) return false;
    return (!semester || (course.semesters || []).map(String).includes(semester)) && (!courseType || course.courseType === courseType);
  });

  const renderExam = (item) => {
    const semesters = courses.get(item.courseCode)?.semesters || [];
    return (
      <div className={`admin-slot-schedule__card ${item.kind === 'MAKEUP' ? 'is-tutorial' : 'is-lecture'}`}>
        <div className="admin-slot-schedule__card-header">
          <strong className="admin-slot-schedule__card-title">{item.courseCode}</strong>
        </div>
        <span className="admin-slot-schedule__meta schedule-slots__slot-name">{item.courseName}</span>
        {semesters.length > 0 && <span className="admin-slot-schedule__meta">Semester {semesters.join(', ')}</span>}
        {item.kind === 'MAKEUP' && <span className="admin-slot-schedule__meta">{KIND_LABELS.MAKEUP}</span>}
        {changed.has(item.courseCode) && <span className="admin-slot-schedule__meta">Changed</span>}
      </div>
    );
  };

  return (
    <section className="acct-page exams">
      <article className="acct-card">
        <div className="exams__head">
          <div>
            <h3 className="exams__title">{TYPE_LABELS[activeType]} · {summary.termName}</h3>
            <p className="exams__meta">{formatPeriod(summary)}</p>
          </div>
          <StatusText tone={STATE_TONES[summary.state]}>{STATE_LABELS[summary.state]}</StatusText>
        </div>

        <div className="acct-tabs" role="tablist" aria-label="Exam schedules">
          {schedules.map((s) => (
            <button
              key={s.type}
              type="button"
              role="tab"
              aria-selected={activeType === s.type}
              tabIndex={activeType === s.type ? 0 : -1}
              className={`acct-tab${activeType === s.type ? ' is-active' : ''}`}
              onClick={() => setType(s.type)}
            >
              {TYPE_LABELS[s.type]}
            </button>
          ))}
        </div>

        <div className="acct-panel exams__panel">
          <section className="slot-requests__filters filter-bar" aria-label="Exam filters">
            <div className="filter-bar__field filter-bar__field--grow exams__course-field">
              <label htmlFor="exam-advisee">Advising student</label>
              <Dropdown
                id="exam-advisee"
                ariaLabel="Advising student"
                placeholder="All students"
                noun="students"
                clearable
                options={advisees.map((s) => ({ value: s.studentId, label: `${s.user?.fullName || s.fullName || 'Student'} (${s.studentId})` }))}
                value={studentId}
                onChange={setStudentId}
              />
            </div>
            <div className="filter-bar__field filter-bar__field--grow">
              <label htmlFor="exam-advisor-semester">Semester</label>
              <Dropdown
                id="exam-advisor-semester"
                ariaLabel="Semester"
                noun="semesters"
                options={[{ value: '', label: 'All semesters' }, ...semesterOptions.map((n) => ({ value: String(n), label: `Semester ${n}` }))]}
                value={semester}
                onChange={setSemester}
              />
            </div>
            <div className="filter-bar__field filter-bar__field--grow">
              <label htmlFor="exam-advisor-course-type">Course type</label>
              <Dropdown id="exam-advisor-course-type" ariaLabel="Course type" options={COURSE_TYPES} value={courseType} onChange={setCourseType} />
            </div>
          </section>

          {current ? (
            <ExamTimetable
              type={activeType}
              slots={slotsOf(activeType)}
              days={examDays(summary.startDate, summary.endDate)}
              items={placements}
              renderItem={renderExam}
              ariaLabel={`${TYPE_LABELS[activeType]} schedule`}
            />
          ) : <p className="exams__empty">Loading…</p>}
        </div>
      </article>
    </section>
  );
}
