import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { studentService } from '../../services/studentService';
import { scheduleService } from '../../services/scheduleService';
import ScheduleGrid, { scheduleCardTitle } from '../../components/schedule/ScheduleGrid';
import PendingScheduleCard, { staffPendingSchedule } from '../../components/schedule/PendingScheduleCard';
import { workflowStatusTone } from '../../components/common/StatusText/StatusText';
import { useActiveTermName } from '../../components/common/ProfileView/AccountProfileView';
import '../../components/common/ProfileView/AccountProfileView.css';
import '../../components/schedule/adminSchedule.css';
import '../administrator/adminStudentDetails.css';
import './coordinatorStudentDetails.css';
import { showGpa } from '../../utils/formatUtils';
import InteractiveLoadingScreen from '../../components/common/LoadingScreen/InteractiveLoadingScreen';

// Coordinator student details (Req. 6, 9, 14, 59). Same page as the administrator's: one account card with
// tabs, then the schedule card. The Coordinator also assigns or reassigns the advisor (Req. 14), opens the
// academic records and sees the advisor history.

const MAJOR_LABELS = { CS: 'CSEN', DMET: 'DMET' };
// Workflow values that mean the student's schedule has not been started yet.
const NOT_STARTED_STATUSES = ['', 'Not Started'];

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

function displayValue(value) {
  if (value === null || value === undefined || value === '') return '—';
  return value;
}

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
  if (React.isValidElement(value)) return value;
  const display = displayValue(value) === '—' ? '—' : String(value);
  if (['active', 'danger', 'pending', 'muted'].includes(tone)) {
    return <span className={`acct-status acct-status--${tone}`}>{display}</span>;
  }
  return display;
}

function PencilIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 20h9"/>
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>
    </svg>
  );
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

function HistoryIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 12a9 9 0 1 0 3-6.7"/>
      <polyline points="3 4 3 9 8 9"/>
      <polyline points="12 7 12 12 15 14"/>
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState(0);
  const [advisingStatus, setAdvisingStatus] = useState(null);

  useEffect(() => {
    let isCurrent = true;
    setLoading(true);
    setError('');
    setSchedule(null);
    setScheduleError('');
    setAdvisingStatus(null);
    setActiveTab(0);

    studentService
      .getStudentDetails(id)
      .then(async (data) => {
        if (!isCurrent) return;
        setStudent(data);
        // Advising reason, credit-hour allowance and bachelor-project eligibility (Req. 59) belong to advising students.
        if (String(data.studentType || '').toUpperCase() === 'ADVISING') {
          studentService
            .getAdvisingStatus(id)
            .then((status) => { if (isCurrent) setAdvisingStatus(status); })
            .catch(() => { if (isCurrent) setAdvisingStatus(null); });
        }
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
        if (isCurrent) {
          setError(err.response?.data?.message || 'Could not load this student profile. Please try again.');
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [id]);

  if (loading) {
    return (
      // <section className="acct-page">
      //   <div className="acct-skeleton administrator-student-details-page__div-1" aria-busy="true"/>
      // </section>
      <InteractiveLoadingScreen/>
    );
  }

  if (error || !student) {
    return (
      <section className="acct-page">
        <div className="acct-error" role="alert">{error || 'Student not found.'}</div>
      </section>
    );
  }

  const isAdvising = String(student.studentType || '').trim().toUpperCase() === 'ADVISING';
  const isActive = String(student.enrollmentStatus || 'ACTIVE').toUpperCase() === 'ACTIVE';
  const studentKey = student.studentId || id;
  const advisorObj =
    typeof student.advisor === 'object' && student.advisor !== null ? student.advisor : null;

  // Two different things: the student's workflow status (Req. 6, calculated by the system) and the state of the
  // schedule itself, which only titles the schedule card.
  const workflowStatus = student.workflowStatus || '';
  const scheduleState = schedule?.scheduleStatus || '';
  const hasStartedSchedule = Boolean(schedule) && !NOT_STARTED_STATUSES.includes(scheduleState);

  const sections = [
    {
      key: 'account',
      title: 'Account details',
      fields: [
        { label: 'Student type', value: isAdvising ? 'Advising Student' : 'Normal Student' },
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
        {
          label: 'Current semester',
          value: student.currentSemester != null ? `Semester ${student.currentSemester}` : null,
        },
        {
          label: 'Study group',
          value: student.studyGroup != null ? `Group ${student.studyGroup}` : null,
        },
        // Req. 54: the Coordinator sees a student's GPA, as the Advisor does.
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
  ];

  if (isAdvising) {
    sections.push({
      key: 'advisor',
      title: 'Advising details',
      fields: [
        {
          label: 'Assigned advisor',
          value: (
            <span className="coordinator-student-details__field-edit">
              {advisorObj?.name || 'Not assigned'}
              <button
                type="button"
                className="icon-btn"
                aria-label={advisorObj ? 'Reassign advisor' : 'Assign advisor'}
                title={isActive ? (advisorObj ? 'Reassign advisor' : 'Assign advisor') : 'Cannot assign an advisor to an inactive student'}
                disabled={!isActive}
                onClick={() => navigate(`/coordinator/students/${encodeURIComponent(studentKey)}/advisor`)}
              >
                <PencilIcon/>
              </button>
            </span>
          ),
        },
        { label: 'Advisor email', value: advisorObj?.email || '—' },
        {
          label: 'Advisor since',
          value: advisorObj ? displayDate(student.currentAdvisorAssignedAt) : '—',
        },
        { label: 'Advising reason', value: displayValue(advisingStatus?.advisingReason) },
        {
          label: 'Credit-hour allowance',
          value: advisingStatus?.creditHourAllowance != null ? `${advisingStatus.creditHourAllowance} hours` : null,
        },
        {
          label: 'Bachelor project eligibility',
          value: advisingStatus ? (advisingStatus.bachelorProjectEligibility ? 'Eligible' : 'Not eligible') : null,
          tone: advisingStatus?.bachelorProjectEligibility ? 'active' : undefined,
        },
      ],
    });
  }

  const currentTab = Math.min(activeTab, sections.length - 1);
  const currentSection = sections[currentTab];

  const scheduleTitle = scheduleCardTitle({
    status: scheduleState,
    term: termName,
    studyGroup: schedule?.studyGroup,
  });

  const slots = schedule?.slots || [];

  const scheduleActions = (
    <>
      {isAdvising && (
        <button
          type="button"
          className="icon-btn"
          aria-label="Open academic records"
          title="Academic records"
          onClick={() => navigate(`/coordinator/students/${encodeURIComponent(studentKey)}/academic-records`)}
        >
          <RecordsIcon/>
        </button>
      )}
      <button
        type="button"
        className="icon-btn"
        aria-label="Open scheduling history"
        title="Scheduling history"
        onClick={() => navigate(`/coordinator/students/${encodeURIComponent(studentKey)}/history`)}
      >
        <HistoryIcon/>
      </button>
    </>
  );

  return (
    <section className="acct-page">
      <article className="acct-card">
        <div className="acct-identity acct-identity--in-card">
          <div className="acct-identity__avatar" aria-hidden="true">
            {getInitials(student.fullName)}
          </div>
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

      {/* An advising student's card is always shown, so its icons stay while the schedule is a draft or not created. */}
      {hasStartedSchedule ? (
        <div className="admin-schedule acct-schedule">
          <section className="admin-schedule__calendar-card acct-schedule__card" aria-label="Weekly calendar">
            <div className="admin-student-details__schedule-head">
              <div className="admin-student-details__schedule-title">
                <h3 className="admin-schedule__calendar-title">{scheduleTitle}</h3>
              </div>
              <div className="admin-student-details__schedule-actions">{scheduleActions}</div>
            </div>
            <ScheduleGrid slots={slots} />
          </section>
        </div>
      ) : isAdvising && (
        <div className="admin-schedule acct-schedule">
          <PendingScheduleCard {...staffPendingSchedule(student.workflowStatus, scheduleError)} actions={scheduleActions} />
        </div>
      )}
    </section>
  );
}
