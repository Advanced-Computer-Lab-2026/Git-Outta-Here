import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../../../services/api';
import { advisorService } from '../../../services/advisorService';
import { coordinatorService } from '../../../services/coordinatorService';
import { studentService } from '../../../services/studentService';
import { termService } from '../../../services/termService';
import { formatDateTime } from '../../../utils/dateUtils';
import {
  formatAcademicStanding,
  formatPreferredTimeSlots,
  formatStudentType,
} from '../../../utils/formatUtils';
import { ProfileView } from '../ProfileView/ProfileView';
import ScheduleHistory from '../ScheduleHistory/ScheduleHistory';
import WeeklySchedule from '../../schedule/WeeklySchedule';
import { useToast } from '../../../context/ToastContext';
import './StudentDetailsView.css';

// Bachelor Project rules — mirrors backend HUMANITIES_COURSE_CODES + validateBachelorProjectConstraints
const HUMANITIES_COURSE_CODES = [
  'DE 101', 'DE 202', 'DE 303', 'DE 404',
  'HUMA 1001', 'MNGT 601',
];

const isHumanitiesCourse = (course) => {
  const code = (course?.courseCode || '').toUpperCase();
  const name = (course?.courseName || '').toLowerCase();
  return (
    HUMANITIES_COURSE_CODES.includes(code) ||
    name.includes('seminar') ||
    name.includes('introduction to management') ||
    name.includes('project management') ||
    name.includes('german')
  );
};

// Given "Winter 2026" → [{ value: 'Winter 2026' }, { value: 'Spring 2026' }]
const buildBachelorTermOptions = (currentTermName) => {
  const match = (currentTermName || '').match(/([A-Za-z]+)\s*(\d{4})/);
  const year = match ? match[2] : String(new Date().getFullYear());
  return [
    { value: `Winter ${year}`, label: `Winter ${year}` },
    { value: `Spring ${year}`, label: `Spring ${year}` },
  ];
};

const displayValue = (value) => {
  if (value === null || value === undefined || value === '') return '—';
  return value;
};

const displayDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString();
};

function BachelorProjectModal({
  isOpen,
  onClose,
  student,
  fallbackId,
  passedCreditHours,
  bachelorTermOptions,
  bachelorTerm,
  setBachelorTerm,
  bachelorCurrentTerm,
  totalCourseCount,
  coreCount,
  humanitiesCount,
  bachelorRuleViolations,
  bachelorError,
  bachelorSubmitting,
  onSubmit,
}) {
  if (!isOpen) return null;

  return (
    <div
      className="student-details__modal-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget && !bachelorSubmitting) onClose();
      }}
    >
      <div className="student-details__modal-card" role="dialog" aria-modal="true" aria-labelledby="bachelor-modal-title">
        <div className="student-details__modal-head">
          <h3 id="bachelor-modal-title">Add Bachelor Project</h3>
          <button
            type="button"
            className="student-details__modal-close"
            onClick={onClose}
            disabled={bachelorSubmitting}
            aria-label="Close modal"
            title="Close"
          >
            &times;
          </button>
        </div>

        <div className="student-details__modal-body">
          <div className="student-details__modal-summary">
            <div><strong>Student:</strong> {student?.fullName}</div>
            <div><strong>ID:</strong> {student?.studentId || fallbackId}</div>
            <div><strong>Passed Credit Hours:</strong> {passedCreditHours}</div>
          </div>

          <div>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: '#171717', marginBottom: 8 }}>
              Select term for Bachelor Project
            </div>
            <div className="student-details__modal-terms">
              {bachelorTermOptions.map((opt) => {
                const selected = bachelorTerm === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setBachelorTerm(opt.value)}
                    className={`student-details__btn ${selected ? 'student-details__btn--dark' : 'student-details__btn--ghost'}`}
                    aria-pressed={selected}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <div style={{ fontSize: 12, color: '#737373', marginTop: 6 }}>
              Only Winter or Spring of the current term&apos;s year ({bachelorCurrentTerm}) is allowed.
            </div>
          </div>

          <div className="student-details__modal-rules">
            <strong>Bachelor Project Rules</strong>
            <ul>
              <li>Up to <strong>four courses total</strong> with the project (currently {totalCourseCount}).</li>
              <li>At most <strong>two core courses</strong> (currently {coreCount}).</li>
              <li>At most <strong>two humanities courses</strong> (currently {humanitiesCount}).</li>
              <li>Humanities = German courses, Seminar, Introduction to Management, Project Management.</li>
              <li>Humanities are treated as <strong>extra hours</strong> and follow the extra-hours approval &amp; payment flow.</li>
            </ul>
          </div>

          {bachelorError && <div className="student-details__error">{bachelorError}</div>}
        </div>

        <div className="student-details__modal-foot">
          <button
            type="button"
            className="student-details__btn student-details__btn--ghost"
            onClick={onClose}
            disabled={bachelorSubmitting}
          >
            Cancel
          </button>
          <button
            type="button"
            className="student-details__btn student-details__btn--accent"
            disabled={bachelorSubmitting || !bachelorTerm || bachelorRuleViolations.length > 0}
            onClick={() => onSubmit(bachelorTerm)}
          >
            {bachelorSubmitting ? 'Adding…' : 'Confirm & Add Project'}
          </button>
        </div>
      </div>
    </div>
  );
}

const isActiveAdvisor = (advisor) =>
  advisor.status === 'ACTIVE'
  && advisor.user?.status === 'ACTIVE'
  && Boolean(advisor.user?.registeredStaff);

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
  draftPreferences,
  bachelorSectionProps,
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
        { label: 'GPA', value: displayValue(student.gpa) },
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
          {
            label: 'Bachelor Project Eligibility',
            value: advisingStatus.bachelorProjectEligibility ? 'Eligible' : 'Not Eligible',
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
          value: displayValue(student.workflowStatus || 'Not Assigned'),
        },
        { label: 'Blocking Step', value: displayValue(student.blockingStep || 'None') },
      ],
    });
  }

  if (
    isCoordinator &&
    isAdvising &&
    (draftPreferences || (student.workflowStatus && student.workflowStatus !== 'Not Started'))
  ) {
    sections.push({
      key: 'preferences',
      title: 'Student Scheduling Preferences',
      content: draftPreferences ? (
        <div className="student-details__prefs-box student-details__prefs-box--active">
          <div className="student-details__prefs-grid">
            <div className="student-details__prefs-item">
              <strong>Days Off</strong>
              {draftPreferences.preferredDaysOff?.join(', ') || 'None'}
            </div>
            <div className="student-details__prefs-item">
              <strong>Preferred Slots</strong>
              {formatPreferredTimeSlots(draftPreferences.preferredTimeSlots)}
            </div>
            <div className="student-details__prefs-item">
              <strong>Notes</strong>
              {draftPreferences.notes || 'None'}
            </div>
          </div>
        </div>
      ) : (
        <div className="student-details__prefs-box">
          <span className="student-details__muted">
            No scheduling preferences submitted by this student. Schedule can be created using standard academic rules.
          </span>
        </div>
      ),
    });
  }

  if (
    isCoordinator &&
    advisingStatus?.bachelorProjectEligibility &&
    !bachelorSectionProps.bachelorProjectAlreadyAdded
  ) {
    const {
      bachelorRuleViolations,
      bachelorCurrentTerm,
      bachelorTermOptions,
      canAddBachelorProject,
      totalCourseCount,
      coreCount,
      humanitiesCount,
      onOpenModal,
    } = bachelorSectionProps;

    const currentYear = bachelorCurrentTerm.split(' ').slice(-1)[0];

    sections.push({
      key: 'bachelor-project',
      title: 'Bachelor Project Eligibility',
      content: (
        <div
          className={`student-details__bachelor-box${
            bachelorRuleViolations.length > 0 ? ' student-details__bachelor-box--blocked' : ''
          }`}
        >
          <div className="student-details__bachelor-head">
            <div>
              <span className="student-details__bachelor-tag">Bachelor Project</span>
              <div className="student-details__bachelor-title">Eligible for Bachelor Project</div>
              <div className="student-details__bachelor-sub">
                Must be taken in Winter or Spring of {currentYear}.
              </div>
            </div>

            <button
              type="button"
              className="student-details__btn student-details__btn--dark"
              onClick={() => onOpenModal(bachelorTermOptions[0].value)}
              disabled={!canAddBachelorProject}
              title={
                bachelorRuleViolations[0] ||
                `Add Bachelor Project (choose Winter or Spring ${currentYear})`
              }
            >
              + Add Bachelor Project
            </button>
          </div>

          <div className="student-details__bachelor-meter">
            <span><strong>{totalCourseCount}/4</strong> courses in draft</span>
            <span><strong>{coreCount}/2</strong>of which are core</span>
            <span><strong>{humanitiesCount}/2</strong>of which are humanities</span>
          </div>

          {bachelorRuleViolations.length > 0 && (
            <ul className="student-details__bachelor-errors">
              {bachelorRuleViolations.map((violation, index) => (
                <li key={index}>{violation}</li>
              ))}
            </ul>
          )}

          <p className="student-details__bachelor-note">
            Humanities (German courses, Seminar, Introduction to Management, Project Management) count
            as extra hours and follow the extra-hours approval and payment flow.
          </p>
        </div>
      ),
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
  const [draftPreferences, setDraftPreferences] = useState(null);
  const [creatingDraft, setCreatingDraft] = useState(false);
  const [draftError, setDraftError] = useState('');
  const [scheduleRefreshKey, setScheduleRefreshKey] = useState(0);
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

  // Coordinator Bachelor Project states
  const [bachelorModalOpen, setBachelorModalOpen] = useState(false);
  const [bachelorTerm, setBachelorTerm] = useState('');
  const [bachelorSubmitting, setBachelorSubmitting] = useState(false);
  const [bachelorError, setBachelorError] = useState('');
  const [bachelorProjectAlreadyAdded, setBachelorProjectAlreadyAdded] = useState(false);
  const [draftedCourses, setDraftedCourses] = useState([]);

  const loadBachelorContext = useCallback(async () => {
    if (!isCoordinator) return;
    try {
      const res = await advisorService.getDraftSchedule(id);
      const draft = res?.data?.draft || res?.data || null;
      const courses = [
        ...(draft?.courses || []).map((c) => ({
          courseCode: c.course?.courseCode || c.courseCode,
          courseName: c.course?.courseName || c.courseName,
          creditHours: c.course?.creditHours || c.creditHours || 4,
        })),
        ...(draft?.slots || []).map((s) => ({
          courseCode: s.courseCode,
          courseName: s.courseName,
          creditHours: s.creditHours || 4,
        })),
      ];

      const seen = new Set();
      const uniqueCourses = courses.filter((c) => {
        if (!c.courseCode || seen.has(c.courseCode)) return false;
        seen.add(c.courseCode);
        return true;
      });

      setDraftedCourses(uniqueCourses);
      setBachelorProjectAlreadyAdded(
        uniqueCourses.some((c) => (c.courseCode || '').toUpperCase() === 'BACH801')
      );
    } catch (err) {
      console.warn('Could not load bachelor project context:', err);
    }
  }, [id, isCoordinator]);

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

    const fetchPreferences = async (studentId) => {
      if (!isCoordinator) return;
      try {
        const res = await api.get(`/advisors/scheduling-preferences/${encodeURIComponent(studentId)}`);
        const payload = res?.data?.data;
        if (!isCurrent) return;
        if (payload?.hasSubmittedPreferences) {
          const prefs = payload.preferences || {};
          setDraftPreferences({
            preferredDaysOff: prefs.preferredDaysOff || [],
            preferredTimeSlots: prefs.preferredTimeSlots || [],
            notes: prefs.notes || 'None',
          });
        } else {
          setDraftPreferences(null);
        }
      } catch (err) {
        console.error('Error fetching scheduling preferences:', err);
        if (isCurrent) setDraftPreferences(null);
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
          fetchPreferences(id);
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
    loadBachelorContext();

    return () => {
      isCurrent = false;
    };
  }, [id, isCoordinator, loadBachelorContext]);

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
      showSuccess(`${advisorName} is now assigned to this student.`);
    } catch (err) {
      setAdvisorAssignError(
        err.response?.data?.message || err.message || 'Could not assign this advisor.'
      );
    } finally {
      setAdvisorAssignBusyId('');
    }
  };

  const handleCreateDraft = async () => {
    if (!student?.studentId) return;
    setCreatingDraft(true);
    setDraftError('');
    try {
      const termBody = await termService.getActive();
      const currentTermName = termBody?.data?.name;
      if (!currentTermName) throw new Error('No active term is set.');
      const result = await coordinatorService.createDraftSchedule(student.studentId, currentTermName);
      const prefs = result?.preferences;
      if (prefs && prefs.hasSubmittedPreferences) {
        setDraftPreferences({
          preferredDaysOff: prefs.preferredDaysOff || [],
          preferredTimeSlots: prefs.preferredTimeSlots || [],
          notes: prefs.notes || 'None',
        });
      } else {
        setDraftPreferences(null);
      }
      setStudent((prev) => ({
        ...prev,
        workflowStatus: result?.studentDetails?.workflowStatus || 'Draft',
        blockingStep: result?.studentDetails?.blockingStep || 'Draft under revision by advisor',
      }));
      setScheduleRefreshKey((prev) => prev + 1);
    } catch (err) {
      console.error('Error creating draft:', err);
      setDraftError(err.response?.data?.message || 'Could not create draft schedule.');
    } finally {
      setCreatingDraft(false);
    }
  };

  const handleAddBachelorProject = async (termOverride) => {
    const targetTerm =
      termOverride ||
      advisingStatus?.currentTerm ||
      advisingStatus?.academicTerm ||
      `Winter ${new Date().getFullYear()}`;
    setBachelorSubmitting(true);
    setBachelorError('');
    try {
      await advisorService.addBachelorProject(id, {
        term: targetTerm,
        academicTerm: targetTerm,
      });
      showSuccess(`Bachelor Project added for ${targetTerm}.`);
      setBachelorProjectAlreadyAdded(true);
      await loadBachelorContext();
      setScheduleRefreshKey((prev) => prev + 1);
      setBachelorModalOpen(false);
    } catch (err) {
      setBachelorError(err.response?.data?.message || 'Failed to add Bachelor Project.');
    } finally {
      setBachelorSubmitting(false);
    }
  };

  const draftCoursesList = draftedCourses.filter(
    (c) => (c.courseCode || '').toUpperCase() !== 'BACH801'
  );
  const totalCourseCount = draftCoursesList.length;
  const coreCount = draftCoursesList.filter((c) => !isHumanitiesCourse(c)).length;
  const humanitiesCount = draftCoursesList.filter((c) => isHumanitiesCourse(c)).length;

  const bachelorRuleViolations = [];
  if (totalCourseCount >= 4) {
    bachelorRuleViolations.push(
      `Maximum of four courses total with the project. Draft has ${totalCourseCount}.`
    );
  }
  if (coreCount > 2) {
    bachelorRuleViolations.push(`Maximum of two core courses allowed. Draft has ${coreCount}.`);
  }
  if (humanitiesCount > 2) {
    bachelorRuleViolations.push(
      `Maximum of two humanities courses allowed. Draft has ${humanitiesCount}.`
    );
  }

  const bachelorCurrentTerm =
    advisingStatus?.currentTerm ||
    advisingStatus?.academicTerm ||
    `Winter ${new Date().getFullYear()}`;
  const bachelorTermOptions = buildBachelorTermOptions(bachelorCurrentTerm);
  const passedCreditHours =
    student?.passedCreditHours ?? advisingStatus?.passedCreditHours ?? 0;
  const canAddBachelorProject =
    Boolean(advisingStatus?.bachelorProjectEligibility) &&
    !bachelorProjectAlreadyAdded &&
    bachelorRuleViolations.length === 0;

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
        draftPreferences,
        advisorAction,
        bachelorSectionProps: {
          bachelorProjectAlreadyAdded,
          bachelorRuleViolations,
          bachelorCurrentTerm,
          bachelorTermOptions,
          canAddBachelorProject,
          totalCourseCount,
          coreCount,
          humanitiesCount,
          onOpenModal: (defaultTerm) => {
            setBachelorTerm(defaultTerm);
            setBachelorError('');
            setBachelorModalOpen(true);
          },
        },
      })
    : [];

  const coordinatorActions =
    isCoordinator && student ? (
      <>
        <button
          type="button"
          className="student-details__btn student-details__btn--dark"
          onClick={() =>
            navigate(`/coordinator/schedule-builder?studentId=${encodeURIComponent(student.studentId || id)}`)
          }
        >
          Open Schedule Builder
        </button>
        {student.studentType === 'ADVISING' && (
          <button
            type="button"
            className="student-details__btn student-details__btn--ghost"
            onClick={() => navigate(`/coordinator/students/${encodeURIComponent(student.studentId || id)}/academic-records`)}
          >
            Academic records
          </button>
        )}
        {student.studentType === 'ADVISING' && student.workflowStatus !== 'Draft' && (
          <button
            type="button"
            className="student-details__btn student-details__btn--accent"
            onClick={handleCreateDraft}
            disabled={creatingDraft}
          >
            {creatingDraft ? 'Creating draft…' : 'Create Draft Schedule'}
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
        {draftError && (
          <div className="student-details__error" role="alert">
            {draftError}
          </div>
        )}

        {student && (
          <article className="profile-dossier">
            <div className="profile-dossier__section">
              <h4 className="profile-dossier__section-title">Weekly Schedule</h4>
              <WeeklySchedule
                key={scheduleRefreshKey}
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
              <ScheduleHistory studentId={id} />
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
          <BachelorProjectModal
            isOpen={bachelorModalOpen}
            onClose={() => setBachelorModalOpen(false)}
            student={student}
            fallbackId={id}
            passedCreditHours={passedCreditHours}
            bachelorTermOptions={bachelorTermOptions}
            bachelorTerm={bachelorTerm}
            setBachelorTerm={setBachelorTerm}
            bachelorCurrentTerm={bachelorCurrentTerm}
            totalCourseCount={totalCourseCount}
            coreCount={coreCount}
            humanitiesCount={humanitiesCount}
            bachelorRuleViolations={bachelorRuleViolations}
            bachelorError={bachelorError}
            bachelorSubmitting={bachelorSubmitting}
            onSubmit={handleAddBachelorProject}
          />
        </>
      )}
    </div>
  );
}
