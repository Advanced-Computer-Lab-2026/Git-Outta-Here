import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { studentService } from '../../services/studentService';
import { scheduleService } from '../../services/scheduleService';
import ScheduleGrid, { scheduleCardTitle } from '../../components/schedule/ScheduleGrid';
import ConfirmDialog from '../../components/common/ConfirmDialog/ConfirmDialog';
import { workflowStatusTone } from '../../components/common/StatusText/StatusText';
import { useActiveTermName } from '../../components/common/ProfileView/AccountProfileView';
import { useToast } from '../../context/ToastContext';
import '../../components/common/ProfileView/AccountProfileView.css';
import '../../components/schedule/adminSchedule.css';
import '../administrator/adminStudentDetails.css';
import './coordinatorStudentDetails.css';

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

function isActiveAdvisor(advisor) {
  return advisor.status === 'ACTIVE' && advisor.user?.status === 'ACTIVE';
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

// Req. 14: pick the advisor to assign or reassign, in the shared dialog.
function AssignAdvisorDialog({ student, advisors, loading, loadError, busyId, assignError, onAssign, onClose }) {
  const [search, setSearch] = useState('');
  const current = typeof student.advisor === 'object' && student.advisor !== null ? student.advisor : null;
  const term = search.trim().toLocaleLowerCase();
  const visible = advisors
    .filter(isActiveAdvisor)
    .filter((advisor) => !term
      || advisor.user?.fullName?.toLocaleLowerCase().includes(term)
      || advisor.user?.email?.toLocaleLowerCase().includes(term));
  const isCurrent = (advisor) => Boolean(current) && (
    String(current.id || current._id || '') === String(advisor._id)
    || (current.email || '').toLowerCase() === (advisor.user?.email || '').toLowerCase()
  );

  return (
    <ConfirmDialog
      idPrefix="assign-advisor"
      eyebrow="Academic Advisor"
      title={current ? 'Reassign advisor?' : 'Assign advisor?'}
      description={current
        ? `${student.fullName} is advised by ${current.name}. Choose the new advisor. The student's schedule, requests, plans and advisor history are kept.`
        : `Choose the advisor for ${student.fullName}. The student's schedule, requests and plans are kept.`}
      cancelLabel={null}
      confirmLabel="Close"
      error={assignError}
      busy={Boolean(busyId)}
      onCancel={onClose}
      onConfirm={onClose}
    >
      <input
        type="search"
        className="coordinator-student-details__search"
        placeholder="Search advisors by name or email"
        aria-label="Search advisors by name or email"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {loadError ? (
        <p className="confirm-dialog__error" role="alert">{loadError}</p>
      ) : loading ? (
        <p className="coordinator-student-details__muted">Loading active advisors…</p>
      ) : visible.length === 0 ? (
        <p className="coordinator-student-details__muted">
          {term ? 'No active advisors match this search.' : 'No active advisors available.'}
        </p>
      ) : (
        <ul className="coordinator-student-details__advisors">
          {visible.map((advisor) => {
            const assigned = isCurrent(advisor);
            return (
              <li key={advisor._id}>
                <div>
                  <strong>{advisor.user?.fullName || 'Name unavailable'}</strong>
                  <span>{advisor.user?.email || 'Email unavailable'}</span>
                </div>
                <button
                  type="button"
                  className="btn btn--outline btn--sm"
                  disabled={assigned || Boolean(busyId)}
                  onClick={() => onAssign(advisor)}
                >
                  {busyId === advisor._id ? 'Please wait' : assigned ? 'Assigned' : current ? 'Reassign' : 'Assign'}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </ConfirmDialog>
  );
}

export default function StudentDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const termName = useActiveTermName();
  const { showSuccess } = useToast();

  const [student, setStudent] = useState(null);
  const [schedule, setSchedule] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState(0);
  const [advisingStatus, setAdvisingStatus] = useState(null);

  // Advisor assignment (Req. 14)
  const [assignOpen, setAssignOpen] = useState(false);
  const [advisors, setAdvisors] = useState([]);
  const [advisorsLoading, setAdvisorsLoading] = useState(false);
  const [advisorsError, setAdvisorsError] = useState('');
  const [assignBusyId, setAssignBusyId] = useState('');
  const [assignError, setAssignError] = useState('');

  useEffect(() => {
    let isCurrent = true;
    setLoading(true);
    setError('');
    setSchedule(null);
    setAdvisingStatus(null);
    setActiveTab(0);
    setAssignOpen(false);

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
        } catch {
          if (isCurrent) setSchedule(null);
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

  const openAssignDialog = async () => {
    setAssignOpen(true);
    setAssignError('');
    setAdvisorsError('');
    setAdvisorsLoading(true);
    try {
      const list = await studentService.getAllAdvisors();
      setAdvisors(Array.isArray(list) ? list : []);
    } catch (err) {
      setAdvisorsError(err.response?.data?.message || err.message || 'Could not load active advisors.');
    } finally {
      setAdvisorsLoading(false);
    }
  };

  const handleAssignAdvisor = async (advisor) => {
    if (!student) return;
    setAssignBusyId(advisor._id);
    setAssignError('');
    try {
      await studentService.assignAdvisor(student._id || id, advisor._id);
      const updated = await studentService.getStudentDetails(id);
      setStudent(updated);
      setAssignOpen(false);
      showSuccess(
        `${advisor.user?.fullName || 'The advisor'} is now the advisor of ${updated?.fullName || 'this student'}. Their schedule, requests and advisor history are kept.`,
        'Advisor assigned'
      );
    } catch (err) {
      setAssignError(err.response?.data?.message || err.message || 'Could not assign this advisor. Please try again.');
    } finally {
      setAssignBusyId('');
    }
  };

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

  // Former advisors, newest first (Req. 14 keeps the advisor history).
  const formerAdvisors = Array.isArray(student.advisorHistory)
    ? [...student.advisorHistory]
        .filter((assignment) => Boolean(assignment?.removedAt))
        .sort((a, b) => new Date(b.removedAt || b.assignedAt || 0) - new Date(a.removedAt || a.assignedAt || 0))
    : [];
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
                onClick={openAssignDialog}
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
        {
          label: 'Previous advisors',
          value: formerAdvisors.length === 0 ? 'None' : (
            <span className="coordinator-student-details__lines">
              {formerAdvisors.map((entry, index) => (
                <span key={`${entry.advisor?.email || 'advisor'}-${entry.removedAt || index}`}>
                  {entry.advisor?.name || 'Advisor unavailable'}, {displayDate(entry.assignedAt)} to {displayDate(entry.removedAt)}
                </span>
              ))}
            </span>
          ),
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

      {hasStartedSchedule && (
        <div className="admin-schedule acct-schedule">
          <section className="admin-schedule__calendar-card acct-schedule__card" aria-label="Weekly calendar">
            <div className="admin-student-details__schedule-head">
              <div className="admin-student-details__schedule-title">
                <h3 className="admin-schedule__calendar-title">{scheduleTitle}</h3>
                {/* An advising draft is shown as last saved by the advisor, not as it is being edited. */}
                {schedule?.savedAt && schedule?.scheduleStatus !== 'Processed' && (
                  <p className="admin-student-details__saved-at">Last saved on {displayDate(schedule.savedAt)}</p>
                )}
              </div>
              <div className="admin-student-details__schedule-actions">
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
              </div>
            </div>
            <ScheduleGrid slots={slots} />
          </section>
        </div>
      )}

      {assignOpen && (
        <AssignAdvisorDialog
          student={student}
          advisors={advisors}
          loading={advisorsLoading}
          loadError={advisorsError}
          busyId={assignBusyId}
          assignError={assignError}
          onAssign={handleAssignAdvisor}
          onClose={() => setAssignOpen(false)}
        />
      )}
    </section>
  );
}
