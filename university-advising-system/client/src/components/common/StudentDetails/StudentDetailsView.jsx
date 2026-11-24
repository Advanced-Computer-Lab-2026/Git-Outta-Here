import React, { useEffect, useState } from 'react';
import { workflowStatusTone } from '../StatusText/StatusText';
import { useNavigate, useParams } from 'react-router-dom';
import { studentService } from '../../../services/studentService';
import { formatDateTime } from '../../../utils/dateUtils';
import {
  formatAcademicStanding,
  formatStudentType,
} from '../../../utils/formatUtils';
import { ProfileView } from '../ProfileView/ProfileView';
import ScheduleHistory from '../ScheduleHistory/ScheduleHistory';
import WeeklySchedule from '../../schedule/WeeklySchedule';
import { useToast } from '../../../context/ToastContext';
import './StudentDetailsView.css';
import { showGpa } from '../../../utils/formatUtils';

const displayValue = (value) => {
  if (value === null || value === undefined || value === '') return '—';
  return value;
};

const displayDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString();
};

function AssignAdvisorModal({
  isOpen,
  onClose,
  student,
  fallbackId,
  advisors,
  advisorsLoading,
  advisorsError,
  search,
  setSearch,
  busyAdvisorId,
  assignError,
  onAssign,
}) {
  if (!isOpen || !student) return null;

  const currentAdvisorObj =
    typeof student.advisor === 'object' && student.advisor !== null
      ? student.advisor
      : null;
  const currentAdvisorEmail = (currentAdvisorObj?.email || '').toLowerCase();
  const currentAdvisorId = currentAdvisorObj?.id || currentAdvisorObj?._id || '';
  const hasCurrentAdvisor = Boolean(currentAdvisorObj?.name);

  const term = search.trim().toLocaleLowerCase();
  const visibleAdvisors = advisors
    .filter(isActiveAdvisor)
    .filter((advisor) => (
      !term
      || advisor.user?.fullName?.toLocaleLowerCase().includes(term)
      || advisor.user?.email?.toLocaleLowerCase().includes(term)
    ));

  return (
    <div
      className="student-details__modal-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busyAdvisorId) onClose();
      }}
    >
      <div className="student-details__modal-card" role="dialog" aria-modal="true" aria-labelledby="assign-advisor-modal-title">
        <div className="student-details__modal-head">
          <h3 id="assign-advisor-modal-title">
            {hasCurrentAdvisor ? 'Reassign Advisor' : 'Assign Advisor'}
          </h3>
          <button
            type="button"
            className="student-details__modal-close"
            onClick={onClose}
            disabled={Boolean(busyAdvisorId)}
            aria-label="Close modal"
            title="Close"
          >
            &times;
          </button>
        </div>

        <div className="student-details__modal-body">
          <div className="student-details__modal-summary">
            <div><strong>Student:</strong> {student.fullName}</div>
            <div><strong>ID:</strong> {student.studentId || fallbackId}</div>
            <div>
              <strong>Current Advisor:</strong>{' '}
              {hasCurrentAdvisor ? currentAdvisorObj.name : 'No advisor assigned'}
            </div>
          </div>

          <input
            type="search"
            className="student-details__advisor-search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name or email"
            aria-label="Search advisors by name or email"
          />

          {advisorsError && <div className="student-details__error" role="alert">{advisorsError}</div>}
          {assignError && <div className="student-details__error" role="alert">{assignError}</div>}

          {advisorsLoading ? (
            <div className="student-details__muted">Loading active advisors…</div>
          ) : visibleAdvisors.length === 0 ? (
            <div className="student-details__muted">
              {term ? 'No active advisors match this search.' : 'No active advisors available.'}
            </div>
          ) : (
            <div className="student-details__advisor-picker-list">
              {visibleAdvisors.map((advisor) => {
                const advisorEmail = (advisor.user?.email || '').toLowerCase();
                const isAssigned = Boolean(
                  (currentAdvisorId && String(currentAdvisorId) === String(advisor._id))
                  || (currentAdvisorEmail && advisorEmail === currentAdvisorEmail)
                );
                const isBusy = busyAdvisorId === advisor._id;
                return (
                  <div
                    key={advisor._id}
                    className={`student-details__advisor-picker-row${isAssigned ? ' is-assigned' : ''}`}
                  >
                    <div className="student-details__advisor-picker-info">
                      <strong>{advisor.user?.fullName || 'Name unavailable'}</strong>
                      <span>{advisor.user?.email || 'Email unavailable'}</span>
                    </div>
                    <button
                      type="button"
                      className={`student-details__advisor-picker-btn${isAssigned ? ' is-assigned' : ''}`}
                      disabled={isAssigned || Boolean(busyAdvisorId)}
                      onClick={() => onAssign(advisor)}
                    >
                      {isBusy ? 'Please wait' : isAssigned ? 'Assigned' : hasCurrentAdvisor ? 'Reassign' : 'Assign'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="student-details__modal-foot">
          <button
            type="button"
            className="student-details__btn student-details__btn--ghost"
            onClick={onClose}
            disabled={Boolean(busyAdvisorId)}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

function buildDossierSections({
  student,
  advisingStatus,
  statusLoading,
  statusError,
  isCoordinator,
  advisorAction,
}) {
  const isAdvising = String(student.studentType || '').trim().toUpperCase() === 'ADVISING';
  const advisor =
    typeof student.advisor === 'object' && student.advisor !== null
      ? student.advisor
      : { name: student.advisor || 'No advisor assigned' };

  const sections = [
    {
      key: 'academic',
      title: 'Academic Information',
      columns: 3,
      fields: [
        { label: 'Student ID', value: displayValue(student.studentId) },
        { label: 'Faculty', value: displayValue(student.faculty) },
        { label: 'Major', value: displayValue(student.major) },
        {
          label: 'Current Semester',
          value: student.currentSemester != null ? `Semester ${student.currentSemester}` : '—',
        },
        {
          label: 'Study Group',
          value: student.studyGroup != null ? `Group ${student.studyGroup}` : '—',
        },
        {
          label: 'Academic Standing',
          value: student.academicStanding ? formatAcademicStanding(student.academicStanding) : '—',
          tone: student.academicStanding === 'PROBATION' ? 'danger' : undefined,
        },
        { label: 'GPA', value: displayValue(showGpa(student.gpa)) },
        {
          label: 'Student Track',
          value: student.studentType ? formatStudentType(student.studentType) : '—',
        },
        {
          label: 'Last Updated',
          value: displayDate(student.statusUpdatedAt || student.updatedAt),
        },
      ],
    },
  ];

  if (isAdvising) {
    const workflowFields = [
      {
        label: 'Workflow Status',
        value: displayValue(student.workflowStatus || 'Not Started'),
        tone: workflowStatusTone(student.workflowStatus || 'Not Started'),
      },
      { label: 'Blocking Step', value: displayValue(student.blockingStep || 'None') },
    ];

    if (statusLoading) {
      sections.push({
        key: 'advising-status',
        title: 'Advising & Workflow Status',
        columns: 3,
        fields: workflowFields,
        content: <div className="student-details__muted">Loading advising status…</div>,
      });
    } else if (statusError) {
      sections.push({
        key: 'advising-status',
        title: 'Advising & Workflow Status',
        columns: 3,
        fields: workflowFields,
        content: <div className="student-details__error">{statusError}</div>,
      });
    } else if (advisingStatus) {
      sections.push({
        key: 'advising-status',
        title: 'Advising & Workflow Status',
        columns: 3,
        fields: [
          { label: 'Advising Reason', value: displayValue(advisingStatus.advisingReason) },
          {
            label: 'Credit-Hour Allowance',
            value:
              advisingStatus.creditHourAllowance != null
                ? `${advisingStatus.creditHourAllowance} hours`
                : '—',
          },
          ...workflowFields,
        ],
      });
    } else {
      sections.push({
        key: 'advising-status',
        title: 'Advising & Workflow Status',
        columns: 3,
        fields: workflowFields,
        content: (
          <div className="student-details__muted">
            No advising status available for this student.
          </div>
        ),
      });
    }

    sections.push({
      key: 'advisor',
      title: 'Academic Advisor',
      inlineAction: isCoordinator ? advisorAction : null,
      columns: 3,
      fields: [
        { label: 'Assigned Advisor', value: displayValue(advisor.name) },
        { label: 'Advisor Email', value: displayValue(advisor.email) },
      ],
    });
  } else {
    sections.push({
      key: 'workflow',
      title: 'Workflow Status',
      columns: 2,
      fields: [
        {
          label: 'Workflow Status',
          value: displayValue(student.workflowStatus),
        },
        { label: 'Blocking Step', value: displayValue(student.blockingStep || 'None') },
      ],
    });
  }

  return sections;
}

/**
 * Shared student details view used by both Administrator and Coordinator portals.
 * Keeps student profile details in the unified ProfileView dossier card and stacks
 * Weekly Schedule directly below the card.
 */
export default function StudentDetailsView({ role = 'administrator' }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const isCoordinator = role === 'coordinator';

  const [student, setStudent] = useState(null);
  const [advisingStatus, setAdvisingStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusError, setStatusError] = useState('');

  // Coordinator-specific states
  const [showAllAdvisors, setShowAllAdvisors] = useState(false);

  // Coordinator Advisor Assignment states
  const [advisorModalOpen, setAdvisorModalOpen] = useState(false);
  const [advisors, setAdvisors] = useState([]);
  const [advisorsLoading, setAdvisorsLoading] = useState(false);
  const [advisorsError, setAdvisorsError] = useState('');
  const [advisorSearch, setAdvisorSearch] = useState('');
  const [advisorAssignBusyId, setAdvisorAssignBusyId] = useState('');
  const { showSuccess } = useToast();
  const [advisorAssignError, setAdvisorAssignError] = useState('');

  useEffect(() => {
    setShowAllAdvisors(false);
    setAdvisorModalOpen(false);
  }, [id]);

  useEffect(() => {
    let isCurrent = true;

    const fetchAdvisingStatus = async (studentId) => {
      setStatusLoading(true);
      setStatusError('');
      try {
        const statusData = await studentService.getAdvisingStatus(studentId);
        if (isCurrent) setAdvisingStatus(statusData);
      } catch (err) {
        console.error('Error loading advising status:', err);
        if (isCurrent) {
          setStatusError(err.response?.data?.message || 'Could not load advising status.');
        }
      } finally {
        if (isCurrent) setStatusLoading(false);
      }
    };

    const fetchDetails = async () => {
      setLoading(true);
      setError('');
      try {
        const data = await studentService.getStudentDetails(id);
        if (!isCurrent) return;
        setStudent(data);
        if (data.studentType === 'ADVISING') {
          fetchAdvisingStatus(id);
        }
      } catch (err) {
        console.error('Error loading student details:', err);
        if (isCurrent) {
          setError(err.response?.data?.message || 'Could not load this student profile. Please try again.');
        }
      } finally {
        if (isCurrent) setLoading(false);
      }
    };

    fetchDetails();

    return () => {
      isCurrent = false;
    };
  }, [id]);

  const handleOpenAdvisorModal = async () => {
    setAdvisorModalOpen(true);
    setAdvisorSearch('');
    setAdvisorAssignError('');
    setAdvisorsError('');
    setAdvisorsLoading(true);
    try {
      const advisorList = await studentService.getAllAdvisors();
      setAdvisors(Array.isArray(advisorList) ? advisorList : []);
    } catch (err) {
      setAdvisorsError(
        err.response?.data?.message || err.message || 'Could not load active advisors.'
      );
    } finally {
      setAdvisorsLoading(false);
    }
  };

  const handleAssignAdvisor = async (advisor) => {
    if (!student) return;
    setAdvisorAssignBusyId(advisor._id);
    setAdvisorAssignError('');
    try {
      await studentService.assignAdvisor(student._id || id, advisor._id);
      const updatedStudent = await studentService.getStudentDetails(id);
      setStudent(updatedStudent);
      const advisorName = advisor.user?.fullName || 'Advisor';
      showSuccess(
        `${advisorName} is now the advisor of ${updatedStudent?.fullName || 'this student'}. Their schedule, requests and advisor history are kept.`,
        'Advisor assigned'
      );
    } catch (err) {
      setAdvisorAssignError(
        err.response?.data?.message || err.message || 'Could not assign this advisor.'
      );
    } finally {
      setAdvisorAssignBusyId('');
    }
  };

  const header = student
    ? {
        name: student.fullName,
        email: student.gucEmail,
        status: student.enrollmentStatus
          ? {
              label:
                String(student.enrollmentStatus).toUpperCase() === 'ACTIVE'
                  ? 'Active'
                  : String(student.enrollmentStatus).toUpperCase() === 'INACTIVE'
                    ? 'Inactive'
                    : student.enrollmentStatus,
              isActive: String(student.enrollmentStatus).toUpperCase() === 'ACTIVE',
            }
          : null,
      }
    : null;

  const hasAssignedAdvisor = Boolean(
    student && typeof student.advisor === 'object' && student.advisor !== null && student.advisor.name
  );
  const isStudentActive = !student?.enrollmentStatus || student.enrollmentStatus === 'ACTIVE';

  const advisorAction =
    isCoordinator && student?.studentType === 'ADVISING' ? (
      <button
        type="button"
        className="student-details__btn student-details__btn--accent"
        onClick={handleOpenAdvisorModal}
        disabled={!isStudentActive}
        title={isStudentActive ? undefined : 'Cannot assign an advisor to an inactive student'}
      >
        {hasAssignedAdvisor ? 'Reassign Advisor' : 'Assign Advisor'}
      </button>
    ) : null;

  const sections = student
    ? buildDossierSections({
        student,
        advisingStatus,
        statusLoading,
        statusError,
        isCoordinator,
        advisorAction,
      })
    : [];

  const coordinatorActions =
    isCoordinator && student ? (
      <>
        {student.studentType === 'ADVISING' && (
          <button
            type="button"
            className="student-details__btn student-details__btn--ghost"
            onClick={() => navigate(`/coordinator/students/${encodeURIComponent(student.studentId || id)}/academic-records`)}
          >
            Academic records
          </button>
        )}
      </>
    ) : null;

  const currentAdvisorObj =
    student && typeof student.advisor === 'object' && student.advisor !== null
      ? student.advisor
      : null;

  const formerAdvisors = Array.isArray(student?.advisorHistory)
    ? [...student.advisorHistory]
        .filter((assignment) => Boolean(assignment?.removedAt))
        .sort(
          (a, b) =>
            new Date(b.removedAt || b.assignedAt || 0).getTime() -
            new Date(a.removedAt || a.assignedAt || 0).getTime()
        )
    : [];

  const currentAdvisorEntry = currentAdvisorObj
    ? {
        advisor: currentAdvisorObj,
        assignedAt: student.currentAdvisorAssignedAt || null,
        removedAt: null,
        isCurrent: true,
      }
    : null;

  const advisorTimeline = currentAdvisorEntry
    ? [currentAdvisorEntry, ...formerAdvisors]
    : formerAdvisors;

  const visibleAdvisorTimeline = showAllAdvisors
    ? advisorTimeline
    : advisorTimeline.slice(0, 1);

  return (
    <div className="student-details-page">
      <ProfileView
        title="Student Details"
        actions={coordinatorActions}
        header={header}
        sections={sections}
        skeletonCols={3}
        loading={loading}
        error={error || (!loading && !student ? 'Student not found.' : '')}
      >
        {student && (
          <article className="profile-dossier">
            <div className="profile-dossier__section">
              <h4 className="profile-dossier__section-title">Weekly Schedule</h4>
              <WeeklySchedule
                adminView
                studentId={student.studentId}
                embedded
              />
            </div>
          </article>
        )}

        {student && student.studentType === 'ADVISING' && (
          <article className="profile-dossier">
            <div className="profile-dossier__section">
              <h4 className="profile-dossier__section-title">Schedule Processing History</h4>
              <ScheduleHistory studentId={id}/>
            </div>
          </article>
        )}

        {student && isCoordinator && (
          <article className="profile-dossier">
            <div className="profile-dossier__section">
              <div className="student-details__history-head">
                <h4 className="profile-dossier__section-title">Advisor History</h4>
                {advisorTimeline.length > 1 && (
                  <button
                    type="button"
                    className="student-details__toggle-btn"
                    onClick={() => setShowAllAdvisors((prev) => !prev)}
                  >
                    {showAllAdvisors ? 'Show less' : 'Show all'}
                  </button>
                )}
              </div>
              {advisorTimeline.length > 0 ? (
                <div className="student-details__history-wrap">
                  {!currentAdvisorEntry && (
                    <div className="student-details__muted">
                      No current advisor assigned.
                    </div>
                  )}
                  <div className="student-details__history-list">
                    {visibleAdvisorTimeline.map((assignment, index) => (
                      <div
                        key={`${assignment.advisor?.id || assignment.advisor?.email || 'advisor'}-${assignment.assignedAt || index}`}
                        className={`student-details__advisor-row${
                          assignment.isCurrent ? ' student-details__advisor-row--current' : ''
                        }`}
                      >
                        <div>
                          <strong>{assignment.advisor?.name || 'Advisor unavailable'}</strong>
                          {assignment.advisor?.email && (
                            <div className="student-details__advisor-email">
                              {assignment.advisor.email}
                            </div>
                          )}
                        </div>
                        <div className="student-details__advisor-meta">
                          <div>{assignment.isCurrent ? 'Current advisor' : 'Former advisor'}</div>
                          <div>Assigned: {formatDateTime(assignment.assignedAt) || 'Date unavailable'}</div>
                          {assignment.removedAt && (
                            <div>Removed: {formatDateTime(assignment.removedAt)}</div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="student-details__muted">
                  No advisor assigned or previous advisor history recorded.
                </div>
              )}
            </div>
          </article>
        )}
      </ProfileView>

      {isCoordinator && (
        <>
          <AssignAdvisorModal
            isOpen={advisorModalOpen}
            onClose={() => setAdvisorModalOpen(false)}
            student={student}
            fallbackId={id}
            advisors={advisors}
            advisorsLoading={advisorsLoading}
            advisorsError={advisorsError}
            search={advisorSearch}
            setSearch={setAdvisorSearch}
            busyAdvisorId={advisorAssignBusyId}
            assignError={advisorAssignError}
            onAssign={handleAssignAdvisor}
          />
        </>
      )}
    </div>
  );
}
