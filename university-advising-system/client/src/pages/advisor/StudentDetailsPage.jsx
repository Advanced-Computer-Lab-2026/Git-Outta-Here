import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { advisorService } from '../../services/advisorService';
import { studentService } from '../../services/studentService';
import { scheduleService } from '../../services/scheduleService';
import ScheduleGrid, { scheduleCardTitle } from '../../components/schedule/ScheduleGrid';
import PendingScheduleCard, { staffPendingSchedule } from '../../components/schedule/PendingScheduleCard';
import { workflowStatusTone } from '../../components/common/StatusText/StatusText';
import { useActiveTermName } from '../../components/common/ProfileView/AccountProfileView';
import '../../components/common/ProfileView/AccountProfileView.css';
import '../../components/schedule/adminSchedule.css';
import '../administrator/adminStudentDetails.css';
import { showGpa } from '../../utils/formatUtils';

// Advisor student details (Reqs 53, 54, 59). The same page as the Coordinator's: one account card with tabs, then the
// schedule card. Any advising student opens here, whoever their advisor is, and everything is read-only; the advisor's
// own advisees are edited in Advising Schedules. The academic records open from the icon in the schedule card (the scheduling history is for the Coordinator and Administrator, Req. 123).

const MAJOR_LABELS = { CS: 'CSEN', DMET: 'DMET' };
// Workflow values that mean the student's schedule has not been started yet.
const NOT_STARTED_STATUSES = ['', 'Not Started'];

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

const displayValue = (value) => (value === null || value === undefined || value === '' ? '—' : value);

function displayDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function displayDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function formatStanding(standing) {
  if (standing === 'GOOD_ACADEMIC_STANDING') return { value: 'Good Academic Standing', tone: 'active' };
  if (standing === 'PROBATION') return { value: 'Academic Probation', tone: 'danger' };
  return { value: standing || '—' };
}

// Colored text only, as on the student profile page.
function renderValue({ value, tone }) {
  const display = displayValue(value) === '—' ? '—' : String(value);
  if (['active', 'danger', 'pending', 'muted'].includes(tone)) {
    return <span className={`acct-status acct-status--${tone}`}>{display}</span>;
  }
  return display;
}

// Academic records: a graduation cap.
function RecordsIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M22 10 12 5 2 10l10 5 10-5Z"/>
      <path d="M6 12v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5"/>
    </svg>
  );
}

export default function StudentDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const termName = useActiveTermName();

  const [student, setStudent] = useState(null);
  const [schedule, setSchedule] = useState(null);
  const [scheduleError, setScheduleError] = useState(''); // why no schedule came back
  const [advisingStatus, setAdvisingStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    setLoading(true);
    setError('');
    setSchedule(null);
    setScheduleError('');
    setAdvisingStatus(null);
    setActiveTab(0);

    advisorService
      .getAdvisingStudentProfile(id)
      .then(async (data) => {
        if (!isCurrent) return;
        setStudent(data);
        // Advising reason, credit-hour allowance and bachelor-project eligibility (Req. 59).
        studentService
          .getAdvisingStatus(id)
          .then((status) => { if (isCurrent) setAdvisingStatus(status); })
          .catch(() => { if (isCurrent) setAdvisingStatus(null); });
        try {
          const response = await scheduleService.getWeeklySchedule(data.studentId || id);
          if (isCurrent) setSchedule(response.data || response);
        } catch (err) {
          if (isCurrent) {
            setSchedule(null);
            setScheduleError(err.response?.data?.message || err.message || '');
          }
        }
      })
      .catch((err) => {
        if (isCurrent) setError(err.response?.data?.message || 'Could not load this student. Please try again.');
      })
      .finally(() => { if (isCurrent) setLoading(false); });

    return () => { isCurrent = false; };
  }, [id]);

  if (loading) {
    return (
      <section className="acct-page">
        <div className="acct-skeleton administrator-student-details-page__div-1" aria-busy="true"/>
      </section>
    );
  }

  if (error || !student) {
    return (
      <section className="acct-page">
        <div className="acct-error" role="alert">{error || 'Student not found.'}</div>
      </section>
    );
  }

  const isActive = String(student.enrollmentStatus || 'ACTIVE').toUpperCase() === 'ACTIVE';
  const studentKey = student.studentId || id;
  const advisorObj = typeof student.advisor === 'object' && student.advisor !== null ? student.advisor : null;

  const workflowStatus = student.workflowStatus || '';
  const scheduleState = schedule?.scheduleStatus || '';
  const hasStartedSchedule = Boolean(schedule) && !NOT_STARTED_STATUSES.includes(scheduleState);

  const sections = [
    {
      key: 'account',
      title: 'Account details',
      fields: [
        { label: 'Student type', value: 'Advising Student' },
        { label: 'Student since', value: displayDate(student.createdAt) },
        { label: 'Current term', value: termName || null },
      ],
    },
    {
      key: 'academic',
      title: 'Academic details',
      fields: [
        { label: 'Student ID', value: displayValue(student.studentId) },
        { label: 'Major', value: MAJOR_LABELS[student.major] || displayValue(student.major) },
        { label: 'Current semester', value: student.currentSemester != null ? `Semester ${student.currentSemester}` : null },
        { label: 'Study group', value: student.studyGroup != null ? `Group ${student.studyGroup}` : null },
        { label: 'GPA', value: showGpa(student.gpa) },
        { label: 'Academic standing', ...formatStanding(student.academicStanding) },
      ],
    },
    {
      key: 'workflow',
      title: 'Workflow details',
      fields: [
        { label: 'Workflow status', value: workflowStatus || null, tone: workflowStatusTone(workflowStatus) },
        { label: 'Blocking step', value: displayValue(student.blockingStep) },
        { label: 'Last update', value: displayDateTime(student.statusUpdatedAt || student.updatedAt) },
      ],
    },
    {
      key: 'advisor',
      title: 'Advising details',
      fields: [
        { label: 'Assigned advisor', value: advisorObj?.name || 'Not assigned' },
        { label: 'Advisor email', value: advisorObj?.email || '—' },
        { label: 'Advisor since', value: advisorObj ? displayDate(student.currentAdvisorAssignedAt) : '—' },
        { label: 'Advising reason', value: displayValue(advisingStatus?.advisingReason) },
        { label: 'Credit-hour allowance', value: advisingStatus?.creditHourAllowance != null ? `${advisingStatus.creditHourAllowance} hours` : null },
        {
          label: 'Bachelor project eligibility',
          value: advisingStatus ? (advisingStatus.bachelorProjectEligibility ? 'Eligible' : 'Not eligible') : null,
          tone: advisingStatus?.bachelorProjectEligibility ? 'active' : undefined,
        },
      ],
    },
  ];

  const currentTab = Math.min(activeTab, sections.length - 1);
  const currentSection = sections[currentTab];
  const scheduleTitle = scheduleCardTitle({ status: scheduleState, term: termName, studyGroup: schedule?.studyGroup });

  const recordsButton = (
    <button
      type="button"
      className="icon-btn"
      aria-label="Open academic records"
      title="Academic records"
      onClick={() => navigate(`/advisor/students/${encodeURIComponent(studentKey)}/academic-records`)}
    >
      <RecordsIcon/>
    </button>
  );

  return (
    <section className="acct-page">
      <article className="acct-card">
        <div className="acct-identity acct-identity--in-card">
          <div className="acct-identity__avatar" aria-hidden="true">{getInitials(student.fullName)}</div>
          <div className="acct-identity__copy admin-student-details__identity-copy">
            <div className="admin-student-details__name-row">
              <h3 className="acct-identity__name">{student.fullName || '—'}</h3>
              <span className={`acct-status ${isActive ? 'acct-status--active' : 'acct-status--danger'}`}>
                <span className="acct-status__dot" aria-hidden="true"/>
                {isActive ? 'Active' : 'Inactive'}
              </span>
            </div>
            <p className="acct-identity__meta">{student.gucEmail || '—'}</p>
          </div>
        </div>

        <div className="acct-tabs" role="tablist" aria-label="Student sections">
          {sections.map((section, index) => (
            <button
              key={section.key}
              id={`acct-tab-${index}`}
              type="button"
              role="tab"
              aria-selected={index === currentTab}
              aria-controls="acct-tabpanel"
              tabIndex={index === currentTab ? 0 : -1}
              className={`acct-tab${index === currentTab ? ' is-active' : ''}`}
              onClick={() => setActiveTab(index)}
            >
              {section.title}
            </button>
          ))}
        </div>

        <div id="acct-tabpanel" role="tabpanel" aria-labelledby={`acct-tab-${currentTab}`} className="acct-panel">
          <dl className="acct-grid">
            {currentSection.fields.map((field) => (
              <div key={field.label} className="acct-field">
                <dt className="acct-label">{field.label}</dt>
                <dd className="acct-value">{renderValue(field)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </article>

      {/* Always shown, so the academic records icon stays while the schedule is a draft or not created. */}
      <div className="admin-schedule acct-schedule">
        {hasStartedSchedule ? (
          <section className="admin-schedule__calendar-card acct-schedule__card" aria-label="Weekly calendar">
            <div className="admin-student-details__schedule-head">
              <div className="admin-student-details__schedule-title">
                <h3 className="admin-schedule__calendar-title">{scheduleTitle}</h3>
              </div>
              <div className="admin-student-details__schedule-actions">{recordsButton}</div>
            </div>
            <ScheduleGrid slots={schedule?.slots || []} />
          </section>
        ) : (
          <PendingScheduleCard {...staffPendingSchedule(student.workflowStatus, scheduleError)} actions={recordsButton} />
        )}
      </div>
    </section>
  );
}
