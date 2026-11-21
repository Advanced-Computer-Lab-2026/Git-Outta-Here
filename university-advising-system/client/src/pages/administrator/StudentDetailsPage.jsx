import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { studentService } from '../../services/studentService';
import { scheduleService } from '../../services/scheduleService';
import { useActiveTermName } from '../../components/common/ProfileView/AccountProfileView';
import '../../components/common/ProfileView/AccountProfileView.css';
import '../../components/schedule/adminSchedule.css';
import './adminStudentDetails.css';

import './StudentDetailsPage.css';
// Same day and slot rows as the student profile calendar and the Weekly Schedule page.
const DAYS = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];
const SLOTS = [
  { start: '08:15', end: '09:45' },
  { start: '10:00', end: '11:30' },
  { start: '11:45', end: '13:15' },
  { start: '13:45', end: '15:15' },
  { start: '15:45', end: '17:15' },
];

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

function formatStanding(standing) {
  if (standing === 'GOOD_ACADEMIC_STANDING') return { value: 'Good Academic Standing', tone: 'active' };
  if (standing === 'PROBATION') return { value: 'Academic Probation', tone: 'danger' };
  return { value: standing || '—' };
}

// Colored text only, as on the student profile page.
function renderValue({ value, tone }) {
  if (React.isValidElement(value)) return value;
  const display = displayValue(value) === '—' ? '—' : String(value);
  if (tone === 'danger') return <span className="acct-status acct-status--danger">{display}</span>;
  if (tone === 'active') return <span className="acct-status acct-status--active">{display}</span>;
  return display;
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    setLoading(true);
    setError('');
    setSchedule(null);
    setActiveTab(0);

    studentService
      .getStudentDetails(id)
      .then(async (data) => {
        if (!isCurrent) return;
        setStudent(data);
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

  if (loading) {
    return (
      <section className="acct-page">
        <div className="acct-skeleton administrator-student-details-page__div-1"  aria-busy="true"/>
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

  const workflowStatus = schedule?.scheduleStatus || student.workflowStatus || '';
  const hasStartedSchedule = Boolean(schedule) && !NOT_STARTED_STATUSES.includes(workflowStatus);

  // Tabs mirror the student profile page: Account, Academic, and Advisor (advising students only).
  const sections = [
    {
      key: 'account',
      title: 'Account details',
      fields: [
        { label: 'Role', value: isAdvising ? 'Advising Student' : 'Normal Student' },
        { label: 'Current term', value: termName || null },
        { label: 'Last updated', value: displayDate(student.statusUpdatedAt || student.updatedAt) },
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
        { label: 'Schedule status', value: workflowStatus || null },
      ],
    },
  ];

  if (isAdvising) {
    sections.push({
      key: 'advisor',
      title: 'Advisor details',
      fields: [
        { label: 'Assigned advisor', value: advisorObj?.name || 'Not assigned' },
        { label: 'Advisor email', value: advisorObj?.email || '—' },
        {
          label: 'Advisor since',
          value: advisorObj ? displayDate(student.currentAdvisorAssignedAt) : '—',
        },
      ],
    });
  }

  const currentTab = Math.min(activeTab, sections.length - 1);
  const currentSection = sections[currentTab];

  // Schedule card title: "Winter 2026 · Status", or "Group # · Winter 2026 (Normal)" once processed.
  const scheduleTitle =
    schedule?.scheduleStatus === 'Processed'
      ? [
          schedule.studyGroup != null ? `Group ${schedule.studyGroup}` : null,
          termName || '—',
        ]
          .filter(Boolean)
          .join(' · ')
      : `${termName || '—'} · ${workflowStatus}`;

  const slots = schedule?.slots || [];
  const slotFor = (day, rowStart, rowEnd) =>
    slots.find((s) => s.day === day && s.startTime === rowStart && s.endTime === rowEnd);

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
              <h3 className="admin-schedule__calendar-title">{scheduleTitle}</h3>
              <button
                type="button"
                className="icon-btn"
                aria-label="Open scheduling history"
                title="Scheduling history"
                onClick={() => navigate(`/admin/students/${encodeURIComponent(studentKey)}/history`)}
              >
                <HistoryIcon/>
              </button>
            </div>
            <div className="admin-schedule__table-scroll">
              <table className="admin-schedule__table" aria-label="Weekly schedule">
                <thead>
                  <tr>
                    <th scope="col" className="admin-schedule__day-heading">Day \ Slot</th>
                    {SLOTS.map((row) => (
                      <th key={row.start} scope="col">
                        {row.start} – {row.end}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {DAYS.map((day) => {
                    const hasSlots = slots.some((s) => s.day === day);
                    return (
                      <tr key={day}>
                        <th scope="row" className="admin-schedule__day">{day}</th>
                        {!hasSlots ? (
                          <td className="is-day-off" colSpan={SLOTS.length}>
                            <span className="admin-schedule__day-off-label">Free</span>
                          </td>
                        ) : (
                          SLOTS.map((row) => {
                            const slot = slotFor(day, row.start, row.end);
                            return (
                              <td key={row.start} className={slot ? 'is-booked' : undefined}>
                                {slot && (
                                  <div className="admin-schedule__slot">
                                    <strong>{slot.courseCode}</strong>
                                    {slot.courseName && (
                                      <span className="admin-schedule__slot-name">{slot.courseName}</span>
                                    )}
                                    <span>{slot.componentType}</span>
                                    <span>{slot.room}</span>
                                  </div>
                                )}
                              </td>
                            );
                          })
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
