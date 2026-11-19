import React, { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { advisorService } from '../../services/advisorService';
import Table from '../../components/common/Table/Table';
import Loading from '../../components/common/Loading/Loading';
import ExtraHoursDecisionHistory from '../../components/extraHours/ExtraHoursDecisionHistory';
import { AdminCard } from '../../components/administrator/ui';
import '../../components/common/ProfileView/ProfileView.css';
import '../../components/common/SlotChangeRequests/slotChangeRequestDetails.css';
import '../../components/common/ExtraHours/extraHoursRequestDetails.css';
import '../../components/common/ExtraHours/extraHours.css';
import '../../pages/administrator/adminOfferings.css';
import '../../components/common/SlotChangeRequests/slotChangeRequests.css';
import '../../components/common/SlotChangeRequests/slotChangeStatus.css';
import StudentFilterDrawer, { StudentFilterTrigger } from '../../components/common/StudentFilters/StudentFilterDrawer';
import '../../components/common/StudentFilters/StudentFilterDrawer.css';
import '../../components/common/StudentFilters/StudentsPageStyles.css';
import './extraHoursRequestsPage.css';

/** Sort key: course code alphabetically by prefix, then numerically by number. */
function courseCodeKey(code) {
  const match = String(code || '').match(/^([A-Za-z]+)\s*(\d+)(.*)$/);
  return match
    ? `${match[1].toUpperCase()} ${String(Number(match[2])).padStart(6, '0')}${match[3].toUpperCase()}`
    : String(code || '').toUpperCase();
}

/**
 * The current academic term: the one whose teaching period contains today;
 * otherwise the next one to start; otherwise the most recently ended.
 */
function findCurrentTermId(terms, now = Date.now()) {
  const dated = terms
    .map((term) => ({
      id: term._id,
      start: new Date(term.teachingStart).getTime(),
      end: new Date(term.teachingEnd).getTime(),
    }))
    .filter((term) => !Number.isNaN(term.start) && !Number.isNaN(term.end));

  const running = dated.find((term) => term.start <= now && now <= term.end);
  if (running) return running.id;

  const upcoming = dated.filter((term) => term.start > now).sort((a, b) => a.start - b.start)[0];
  if (upcoming) return upcoming.id;

  const latest = dated.sort((a, b) => b.end - a.end)[0];
  return latest?.id || terms[0]?._id || '';
}

function byCourseCode(a, b) {
  return courseCodeKey(a.courseCode).localeCompare(courseCodeKey(b.courseCode));
}

// Decision-status dropdown options (label shown to the advisor -> stored status value).
const DECISION_STATUS_OPTIONS = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'APPROVED', label: 'Accepted' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'WITHDRAWN', label: 'Withdrawn' },
  { value: 'EXPIRED', label: 'Expired' },
];

// Status label + tone, mirroring the slot change requests table.
const STATUS_DISPLAY = {
  PENDING: { label: 'Pending', tone: 'pending' },
  APPROVED: { label: 'Accepted', tone: 'approved' },
  REJECTED: { label: 'Rejected', tone: 'rejected' },
  WITHDRAWN: { label: 'Withdrawn', tone: 'withdrawn' },
  EXPIRED: { label: 'Expired', tone: 'pending' },
};

/**
 * Status shown to the advisor. There is no separate "cancelled" state here — a
 * cancelled request reads as Withdrawn — and a request still pending after its
 * term's advising deadline reads as Expired (same rule as slot change requests).
 */
function getDisplayStatus(req, deadlineByTermId, now = Date.now()) {
  if (req.status === 'CANCELLED') return 'WITHDRAWN';
  if (req.status === 'PENDING') {
    const termId = String(req.term?._id || req.term || '');
    const deadline = deadlineByTermId.get(termId);
    if (deadline && deadline <= now) return 'EXPIRED';
  }
  return req.status;
}

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return parts.length === 1
    ? parts[0].charAt(0).toUpperCase()
    : `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

function DetailField({ label, value, className = '' }) {
  return (
    <div className={`profile-dossier__field ${className}`.trim()}>
      <dt className="profile-dossier__label">{label}</dt>
      <dd className="profile-dossier__value">{value || '—'}</dd>
    </div>
  );
}

export default function AdvisorExtraHoursRequestsPage() {
  const [requests, setRequests] = useState([]);
  const [students, setStudents] = useState([]);
  const [courses, setCourses] = useState([]);
  const [academicTerms, setAcademicTerms] = useState([]);
  const [studentRecords, setStudentRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedDetailsRequest, setSelectedDetailsRequest] = useState(null);

  // Search & Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDecision, setSelectedDecision] = useState('');
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const [draftFilters, setDraftFilters] = useState({ decisionStatus: [] });

  // Workspace View Mode: 'LIST' | 'CREATE'
  const [viewMode, setViewMode] = useState('LIST');
  // The workspace is flagged in the URL (?view=create) so the shell's Back
  // button (and the browser's) returns to the requests list.
  const [searchParams, setSearchParams] = useSearchParams();
  const isCreateInUrl = searchParams.get('view') === 'create';
  const isDetailsInUrl = Boolean(searchParams.get('request'));

  useEffect(() => {
    if (!isCreateInUrl) setViewMode((mode) => (mode === 'CREATE' ? 'LIST' : mode));
  }, [isCreateInUrl]);

  useEffect(() => {
    if (!isDetailsInUrl) setViewMode((mode) => (mode === 'DETAILS' ? 'LIST' : mode));
  }, [isDetailsInUrl]);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [selectedTermId, setSelectedTermId] = useState('');
  const [requestedCourses, setRequestedCourses] = useState([]);
  const [actionLoading, setActionLoading] = useState(false);
  // Which list a course card is being dragged from: 'catalog' | 'requested' | null
  const [dragSource, setDragSource] = useState(null);

  // Confirmation & Alert Popup Dialog State
  const [dialogState, setDialogState] = useState({ isOpen: false, title: '', message: '', type: 'alert', onConfirm: null });

  // Req. 96: Advisor Withdraw Petition State
  const [withdrawingRequest, setWithdrawingRequest] = useState(null);
  const [withdrawReason, setWithdrawReason] = useState('');
  const [withdrawLoading, setWithdrawLoading] = useState(false);

  const handleOpenWithdrawModal = (req) => {
    setWithdrawingRequest(req);
    setWithdrawReason('');
  };

  const handleConfirmWithdraw = async () => {
    if (!withdrawingRequest) return;
    setWithdrawLoading(true);
    try {
      await advisorService.withdrawExtraHoursRequest(withdrawingRequest._id, withdrawReason);
      setDialogState({ isOpen: false, title: '', message: '', type: 'alert', onConfirm: null });
      setWithdrawingRequest(null);
      fetchRequests();
    } catch (err) {
      setDialogState({
        isOpen: true,
        title: 'Withdrawal Failed',
        message: err.response?.data?.message || err.message || 'Failed to withdraw extra-hours petition',
        type: 'alert',
        onConfirm: null,
      });
    } finally {
      setWithdrawLoading(false);
    }
  };

  const showAlert = (title, message) => {
    setDialogState({ isOpen: true, title, message, type: 'alert', onConfirm: null });
  };

  const showConfirm = (title, message, onConfirm) => {
    setDialogState({ isOpen: true, title, message, type: 'confirm', onConfirm });
  };

  const fetchRequests = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [res, studentsRes, coursesRes, termsRes] = await Promise.all([
        advisorService.getExtraHoursRequests ? advisorService.getExtraHoursRequests() : Promise.resolve([]),
        advisorService.getAdvisorStudents ? advisorService.getAdvisorStudents() : Promise.resolve([]),
        advisorService.getCourses ? advisorService.getCourses() : Promise.resolve([]),
        advisorService.getAcademicTerms ? advisorService.getAcademicTerms() : Promise.resolve([]),
      ]);

      let dataList = Array.isArray(res) ? res : (res?.data || []);
      setStudents(Array.isArray(studentsRes) ? studentsRes : (studentsRes?.data || []));
      setCourses(Array.isArray(coursesRes) ? coursesRes : (coursesRes?.data || []));
      const termsList = Array.isArray(termsRes) ? termsRes : (termsRes?.data || []);
      setAcademicTerms(termsList);

      // Resolve the status the advisor sees (Expired / Withdrawn) before filtering.
      const deadlineByTermId = new Map();
      termsList.forEach((term) => {
        const time = term?.advisingDeadline ? new Date(term.advisingDeadline).getTime() : NaN;
        if (!Number.isNaN(time)) deadlineByTermId.set(String(term._id), time);
      });
      dataList = dataList.map((req) => ({ ...req, displayStatus: getDisplayStatus(req, deadlineByTermId) }));

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        dataList = dataList.filter(
          (req) =>
            req.student?.studentId?.toLowerCase().includes(q) ||
            req.student?.user?.fullName?.toLowerCase().includes(q)
        );
      }

      if (selectedDecision) {
        dataList = dataList.filter((req) => req.displayStatus === selectedDecision);
      }

      dataList.sort((a, b) => {
        if (a.displayStatus === 'PENDING' && b.displayStatus !== 'PENDING') return -1;
        if (a.displayStatus !== 'PENDING' && b.displayStatus === 'PENDING') return 1;
        return new Date(b.createdAt) - new Date(a.createdAt);
      });

      setRequests(dataList);
    } catch (err) {
      setError(err.message || 'Failed to fetch extra-hours requests');
      setRequests([]);
    } finally {
      setLoading(false);
    }
  }, [searchQuery, selectedDecision]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  useEffect(() => {
    if (!selectedStudentId) {
      setStudentRecords([]);
      setRequestedCourses([]);
      return;
    }
    const fetchStudentTranscript = async () => {
      try {
        const res = advisorService.getStudentTranscript ? await advisorService.getStudentTranscript(selectedStudentId) : { data: [] };
        setStudentRecords(Array.isArray(res) ? res : (res?.data || []));
      } catch (err) {
        console.error('Failed to load student transcript', err);
        setStudentRecords([]);
      }
    };
    fetchStudentTranscript();
    setRequestedCourses([]);
  }, [selectedStudentId]);

  const selectedStudentObj = students.find((st) => st._id === selectedStudentId);

  const calculateStudentMaxAllowance = (student) => {
    const sem = student?.currentSemester || 5;
    let standardAllowance = 30;
    if (sem <= 4) standardAllowance = 34;
    else if (sem <= 6) standardAllowance = 30;
    else if (sem === 7) standardAllowance = 28;
    else standardAllowance = 24;

    const isGraduatingWithinOneYear = sem >= 9;
    const maxAllowed = isGraduatingWithinOneYear ? 34 : Math.min(34, standardAllowance + 3);
    return { standardAllowance, maxAllowed, isGraduatingWithinOneYear };
  };

  const studentAllowanceInfo = selectedStudentObj
    ? calculateStudentMaxAllowance(selectedStudentObj)
    : { standardAllowance: 30, maxAllowed: 34, isGraduatingWithinOneYear: false };

  const attemptedCourseCodes = new Set(
    studentRecords.map((r) => r.courseCode || (typeof r.course === 'object' ? r.course?.courseCode : null)).filter(Boolean)
  );

  const passedCourseCodes = new Set(
    studentRecords
      .filter((r) => (r.status === 'COMPLETED' || r.grade) && !['F', 'FF'].includes(r.grade?.toUpperCase()))
      .map((r) => r.courseCode || (typeof r.course === 'object' ? r.course?.courseCode : null))
      .filter(Boolean)
  );

  const handleOpenCreateWorkspace = () => {
    setSelectedStudentId('');
    setSelectedTermId(findCurrentTermId(academicTerms));
    setRequestedCourses([]);
    setStudentRecords([]);
    setViewMode('CREATE');
    setSearchParams({ view: 'create' });
  };

  const handleOpenDetailsView = (req) => {
    setSelectedDetailsRequest(req);
    setViewMode('DETAILS');
    setSearchParams({ request: req._id });
  };

  const handleAddCourse = (course) => {
    if (!selectedStudentId) {
      showAlert('Selection Required', 'Please select an advising student first before adding courses.');
      return;
    }
    if (requestedCourses.some((rc) => rc.courseId === course._id)) return;
    const currentTotalHours = requestedCourses.reduce((sum, rc) => sum + rc.creditHours, 0);
    const addedHours = course.creditHours || 4;

    if (currentTotalHours + addedHours > studentAllowanceInfo.maxAllowed) {
      showAlert(
        'Credit Limit Exceeded',
        studentAllowanceInfo.isGraduatingWithinOneYear
          ? `Students graduating within one year cannot exceed the absolute 34 total credit hours limit (requested total: ${currentTotalHours + addedHours} hrs).`
          : `Semester ${selectedStudentObj?.currentSemester || 5} student has a standard allowance of ${studentAllowanceInfo.standardAllowance} hrs and may add at most 3 extra hours (maximum allowed: ${studentAllowanceInfo.maxAllowed} hrs, requested total: ${currentTotalHours + addedHours} hrs).`
      );
      return;
    }

    const isRepeated = attemptedCourseCodes.has(course.courseCode);

    setRequestedCourses([
      ...requestedCourses,
      {
        courseId: course._id,
        courseCode: course.courseCode,
        courseName: course.courseName,
        creditHours: addedHours,
        isRepeated,
      },
    ]);
  };

  const handleRemoveCourse = (courseId) => {
    setRequestedCourses(requestedCourses.filter((rc) => rc.courseId !== courseId));
  };

  const executeSubmitRequest = async () => {
    try {
      setActionLoading(true);
      const payload = {
        studentId: selectedStudentId,
        termId: selectedTermId,
        requestedCourses: requestedCourses.map((rc) => ({
          courseId: rc.courseId,
          isRepeated: rc.isRepeated,
        })),
      };

      if (typeof advisorService.createExtraHoursRequest === 'function') {
        await advisorService.createExtraHoursRequest(payload);
      } else {
        const token = localStorage.getItem('token');
        const res = await fetch('/api/extra-hours', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.message || 'Failed to submit extra hours request');
      }

      setViewMode('LIST');
      setSearchParams({}, { replace: true });
      fetchRequests();
    } catch (err) {
      showAlert('Error', err.response?.data?.message || err.message || 'Failed to submit extra hours request');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSubmitRequestClick = (e) => {
    e.preventDefault();
    if (!selectedStudentId || !selectedTermId || requestedCourses.length === 0) {
      showAlert('Validation Error', 'Please select an advising student, academic term, and add at least one course.');
      return;
    }

    const totalHours = requestedCourses.reduce((sum, rc) => sum + rc.creditHours, 0);
    if (totalHours > studentAllowanceInfo.maxAllowed) {
      showAlert(
        'Validation Error',
        `Total requested hours (${totalHours} hrs) exceed the maximum allowed limit of ${studentAllowanceInfo.maxAllowed} hrs for this student.`
      );
      return;
    }

    showConfirm(
      'Submit Extra Hours Petition',
      `Are you sure you want to submit this extra credit hours petition for ${totalHours} total credit hours (Max allowed: ${studentAllowanceInfo.maxAllowed} hrs)?`,
      executeSubmitRequest
    );
  };

  const totalCalculatedCost = requestedCourses.reduce((sum, rc) => {
    const rate = rc.isRepeated ? 1000 : 800;
    return sum + rc.creditHours * rate;
  }, 0);

  const totalCalculatedHours = requestedCourses.reduce((sum, rc) => sum + rc.creditHours, 0);

  const requestedCourseIds = new Set(requestedCourses.map((rc) => rc.courseId));
  const requestedCourseCodes = new Set(requestedCourses.map((rc) => rc.courseCode));

  // Both lists are ordered alphabetically then numerically by course code.
  const filteredCatalogCourses = courses
    .filter((c) => {
      const isPassed = passedCourseCodes.has(c.courseCode);
      const isAlreadyRequested = requestedCourseIds.has(c._id) || requestedCourseCodes.has(c.courseCode);
      return !isPassed && !isAlreadyRequested;
    })
    .sort(byCourseCode);

  const sortedRequestedCourses = [...requestedCourses].sort(byCourseCode);

  // Drag and drop: catalog -> requested adds a course, requested -> catalog removes it.
  const handleCourseDragStart = (event, source, courseId) => {
    event.dataTransfer.setData('text/plain', `${source}:${courseId}`);
    event.dataTransfer.effectAllowed = 'move';
    setDragSource(source);
  };

  const handleCourseDrop = (event, target) => {
    event.preventDefault();
    setDragSource(null);
    const [source, courseId] = event.dataTransfer.getData('text/plain').split(':');
    if (!courseId || source === target) return;
    if (target === 'requested') {
      const droppedCourse = courses.find((c) => String(c._id) === String(courseId));
      if (droppedCourse) handleAddCourse(droppedCourse);
    } else {
      handleRemoveCourse(courseId);
    }
  };

  const clearFilters = () => {
    setSearchQuery('');
    setSelectedDecision('');
    setDraftFilters({ decisionStatus: [] });
  };

  const decisionStatusFilterGroups = [
    {
      key: 'decisionStatus',
      label: 'Decision Status',
      options: DECISION_STATUS_OPTIONS.map((option) => ({ label: option.label, value: option.value })),
    },
  ];

  const selectedFilters = {
    decisionStatus: selectedDecision ? [selectedDecision] : [],
  };

  const canApplyFilters =
    JSON.stringify([...draftFilters.decisionStatus].sort()) !== JSON.stringify((selectedDecision ? [selectedDecision] : []).slice().sort());

  const handleToggleFilters = (key, value) => {
    setDraftFilters((prev) => {
      const list = prev[key] || [];
      const next = list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
      return { ...prev, [key]: next };
    });
  };

  const handleApplyFilters = () => {
    const decisionStatus = draftFilters.decisionStatus?.[0];
    setSelectedDecision(decisionStatus || '');
    setIsFilterPanelOpen(false);
  };

  const handleCloseFilterPanel = () => {
    setIsFilterPanelOpen(false);
    setDraftFilters({ decisionStatus: selectedDecision ? [selectedDecision] : [] });
  };

  const handleClearFiltersDraft = () => setDraftFilters({ decisionStatus: [] });

  const columns = [
    {
      title: 'Student',
      key: 'studentName',
      render: (_, req) => <span className="slot-requests__name">{req.student?.user?.fullName || 'N/A'}</span>,
    },
    {
      title: 'Student ID',
      key: 'studentId',
      render: (_, req) => <span>{req.student?.studentId}</span>,
    },
    {
      title: 'Requested Hours',
      key: 'requestedCreditHours',
      render: (_, req) => <>{req.requestedCreditHours} {Number(req.requestedCreditHours) === 1 ? 'Hour' : 'Hours'}</>,
    },
    {
      title: 'Course Count',
      key: 'courseCount',
      render: (_, req) => {
        const count = req.itemizedCost?.subtotals?.length || 0;
        return <>{count} {count === 1 ? 'Course' : 'Courses'}</>;
      },
    },
    {
      title: 'Status',
      key: 'status',
      render: (_, req) => {
        const statusKey = req.displayStatus || req.status;
        const display = STATUS_DISPLAY[statusKey] || { label: statusKey || 'Pending', tone: 'pending' };
        return (
          <span className={`slot-change-status is-${display.tone}`}>
            <span aria-hidden="true" />
            {display.label}
          </span>
        );
      },
    },
    {
      title: 'Actions',
      key: 'actions',
      align: 'center',
      render: (_, req) => (
        <div className="admin-offerings__row-actions">
          {(req.displayStatus || req.status) === 'PENDING' && (
            <button type="button" className="admin-offerings__small-button is-danger" onClick={() => handleOpenWithdrawModal(req)}>
              Withdraw
            </button>
          )}
        </div>
      ),
    },
  ];

  // Req. 96: withdraw confirmation, shared by the list and the details view
  const withdrawModal = withdrawingRequest && (
        <div className="admin-modal-backdrop" onClick={() => setWithdrawingRequest(null)}>
          <div className="admin-modal-card" style={{ maxWidth: 480, borderRadius: 12, padding: 24 }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 8px 0', fontSize: '1.2rem', color: '#0F172A', fontWeight: 650 }}>
              Withdraw Overload Petition?
            </h3>
            <p style={{ margin: '0 0 16px 0', fontSize: '13px', color: '#475569', lineHeight: 1.5 }}>
              Are you sure you want to withdraw this extra-hours petition for{' '}
              <strong>{withdrawingRequest.student?.user?.fullName || 'the student'}</strong>{' '}
              ({withdrawingRequest.requestedCreditHours} credit hours, EGP {withdrawingRequest.itemizedCost?.totalCost?.toLocaleString() || 0})
              ? This will cancel the petition before coordinator evaluation and cannot be undone.
            </p>

            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#334155', marginBottom: 6 }}>
                Reason for Withdrawal (Optional)
              </label>
              <textarea
                value={withdrawReason}
                onChange={(e) => setWithdrawReason(e.target.value)}
                placeholder="e.g., Student revised schedule course selections..."
                rows={3}
                style={{
                  width: '100%',
                  borderRadius: 6,
                  border: '1px solid #CBD5E1',
                  padding: '8px 12px',
                  fontSize: '13px',
                  boxSizing: 'border-box',
                  fontFamily: 'inherit',
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                className="btn-secondary"
                disabled={withdrawLoading}
                onClick={() => setWithdrawingRequest(null)}
                style={{ borderRadius: 6, padding: '8px 16px', fontSize: '13px' }}
              >
                Keep Petition
              </button>
              <button
                type="button"
                disabled={withdrawLoading}
                onClick={handleConfirmWithdraw}
                style={{
                  background: '#DC2626',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: 6,
                  padding: '8px 18px',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: withdrawLoading ? 'not-allowed' : 'pointer',
                  opacity: withdrawLoading ? 0.75 : 1,
                }}
              >
                {withdrawLoading ? 'Withdrawing...' : 'Withdraw Petition'}
              </button>
            </div>
          </div>
        </div>
      );

  // Confirmation & alert popup, shared by the list and the details view
  const alertDialog = dialogState.isOpen && (
        <div className="admin-modal-backdrop" onClick={() => setDialogState({ ...dialogState, isOpen: false })}>
          <div className="admin-modal-card alert-modal-card" onClick={(e) => e.stopPropagation()}>
            <h3>{dialogState.title}</h3>
            <p>{dialogState.message}</p>
            <div className="admin-modal-actions" style={{ justifyContent: 'center', gap: '8px' }}>
              {dialogState.type === 'confirm' && (
                <button type="button" className="btn-secondary" onClick={() => setDialogState({ ...dialogState, isOpen: false })}>
                  Cancel
                </button>
              )}
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  const cb = dialogState.onConfirm;
                  setDialogState({ ...dialogState, isOpen: false });
                  if (cb) cb();
                }}
              >
                OK
              </button>
            </div>
          </div>
        </div>
      );

  // CREATE WORKSPACE VIEW
  if (viewMode === 'CREATE') {
    return (
      <div className="admin-offerings">
        <header className="admin-offerings__heading eh-request__heading">
          <div>
            <p className="admin-offerings__eyebrow">Manage Requests</p>
            <h2>Request Extra Hours</h2>
          </div>
          <div className="admin-offerings__heading-actions">
            <button type="button" className="admin-offerings__create" onClick={handleSubmitRequestClick} disabled={actionLoading}>
              {actionLoading ? 'Submitting...' : 'Submit Petition'}
            </button>
          </div>
        </header>

        {/* Card 1: request options */}
        <section className="admin-offerings__filters" aria-label="Extra credit hours request options">
          <div className="admin-offerings__filter-field eh-request__filter-field">
            <label htmlFor="extra-hours-request-student">Advising Student:</label>
            <select
              id="extra-hours-request-student"
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              required
            >
              <option value="">-- Choose Advising Student --</option>
              {students.map((st) => (
                <option key={st._id} value={st._id}>
                  {st.user?.fullName || st.fullName} ({st.studentId}) • Semester {st.currentSemester || 5}
                </option>
              ))}
            </select>
          </div>

          <div className="admin-offerings__filter-field eh-request__filter-field">
            <label htmlFor="extra-hours-request-term">Academic Term:</label>
            <select
              id="extra-hours-request-term"
              value={selectedTermId}
              onChange={(e) => setSelectedTermId(e.target.value)}
              required
            >
              <option value="">-- Choose Term --</option>
              {academicTerms.map((t) => (
                <option key={t._id} value={t._id}>{t.name || t.termName}</option>
              ))}
            </select>
          </div>
        </section>

        {/* Card 2: course selection (drag and drop between the two lists) */}
        <section className="admin-offerings__create-card" aria-label="Requested courses">
          <div className="eh-request__columns">
            <div className="eh-request__column">
              <div className="eh-request__column-head">
                <h3>Unattended / Failed Courses Catalog</h3>
              </div>
              <div
                className={`eh-request__list ${dragSource === 'requested' ? 'is-drop-target' : ''}`}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => handleCourseDrop(e, 'catalog')}
              >
                {!selectedStudentId ? (
                  <p className="eh-request__placeholder">Select an advising student above first.</p>
                ) : filteredCatalogCourses.length === 0 ? (
                  <p className="eh-request__placeholder">No unattended or failed courses found.</p>
                ) : (
                  filteredCatalogCourses.map((c) => (
                    <div
                      key={c._id}
                      className="eh-request__card"
                      title={c.courseName}
                      draggable
                      onDragStart={(e) => handleCourseDragStart(e, 'catalog', c._id)}
                      onDragEnd={() => setDragSource(null)}
                    >
                      <div className="eh-request__card-top">
                        <span className="eh-request__code">{c.courseCode}</span>
                      </div>
                      <span className="eh-request__card-sub">
                        {c.courseName ? `${c.courseName} • ` : ''}{c.creditHours || 4} Credit Hours
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="eh-request__column">
              <div className="eh-request__column-head">
                <h3>Requested Courses ({requestedCourses.length})</h3>
                <span className="eh-request__total">
                  Total: {totalCalculatedHours} / {studentAllowanceInfo.maxAllowed} hrs max | EGP {totalCalculatedCost.toLocaleString()}
                </span>
              </div>
              <div
                className={`eh-request__list ${dragSource === 'catalog' ? 'is-drop-target' : ''}`}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => handleCourseDrop(e, 'requested')}
              >
                {sortedRequestedCourses.length === 0 ? (
                  <p className="eh-request__placeholder">Drag courses here from the catalog.</p>
                ) : (
                  sortedRequestedCourses.map((rc) => {
                    const rate = rc.isRepeated ? 1000 : 800;
                    return (
                      <div
                        key={rc.courseId}
                        className="eh-request__card"
                        title={rc.courseName}
                        draggable
                        onDragStart={(e) => handleCourseDragStart(e, 'requested', rc.courseId)}
                        onDragEnd={() => setDragSource(null)}
                      >
                        <div className="eh-request__card-top">
                          <span className="eh-request__code">{rc.courseCode}</span>
                          <span className={`eh-request__tag ${rc.isRepeated ? 'is-repeated' : ''}`}>
                            {rc.isRepeated ? 'Repeated Course (EGP 1,000/hr)' : 'New Course (EGP 800/hr)'}
                          </span>
                        </div>
                        <span className="eh-request__card-sub">Total: EGP {(rc.creditHours * rate).toLocaleString()}</span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Submit confirmation — same design as the logout confirmation dialog */}
        {dialogState.isOpen && dialogState.type === 'confirm' && (
          <div
            className="admin-logout-confirm-backdrop"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setDialogState({ ...dialogState, isOpen: false });
            }}
          >
            <section
              className="admin-logout-confirm-card"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="extra-hours-submit-title"
              aria-describedby="extra-hours-submit-description"
            >
              <div className="admin-logout-confirm-icon" aria-hidden="true">!</div>
              <p className="admin-logout-confirm-eyebrow">Extra Credit Hours</p>
              <h2 id="extra-hours-submit-title">Submit petition?</h2>
              <p id="extra-hours-submit-description">{dialogState.message}</p>
              <div className="admin-logout-confirm-actions">
                <button
                  type="button"
                  className="admin-logout-confirm-cancel"
                  onClick={() => setDialogState({ ...dialogState, isOpen: false })}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="admin-logout-confirm-submit"
                  onClick={() => {
                    const cb = dialogState.onConfirm;
                    setDialogState({ ...dialogState, isOpen: false });
                    if (cb) cb();
                  }}
                >
                  Submit Petition
                </button>
              </div>
            </section>
          </div>
        )}

        {/* Alerts (validation / errors) — same design as the logout confirmation dialog */}
        {dialogState.isOpen && dialogState.type !== 'confirm' && (
          <div
            className="admin-logout-confirm-backdrop"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setDialogState({ ...dialogState, isOpen: false });
            }}
          >
            <section
              className="admin-logout-confirm-card"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="extra-hours-alert-title"
              aria-describedby="extra-hours-alert-description"
            >
              <div className="admin-logout-confirm-icon" aria-hidden="true">!</div>
              <p className="admin-logout-confirm-eyebrow">Extra Credit Hours</p>
              <h2 id="extra-hours-alert-title">{dialogState.title}</h2>
              <p id="extra-hours-alert-description">{dialogState.message}</p>
              <div className="admin-logout-confirm-actions">
                <button
                  type="button"
                  className="admin-logout-confirm-submit"
                  onClick={() => setDialogState({ ...dialogState, isOpen: false })}
                >
                  OK
                </button>
              </div>
            </section>
          </div>
        )}
      </div>
    );
  }

  // DETAILS VIEW
  if (viewMode === 'DETAILS' && selectedDetailsRequest) {
    const request = requests.find((r) => r._id === selectedDetailsRequest._id) || selectedDetailsRequest;
    const studentName = request.student?.user?.fullName || 'Unknown student';
    const statusKey = request.displayStatus || request.status;
    const statusDisplay = STATUS_DISPLAY[statusKey] || { label: statusKey || 'Pending', tone: 'pending' };
    const hours = Number(request.requestedCreditHours) || 0;
    const courseCount = request.itemizedCost?.subtotals?.length || 0;

    return (
      <div className="profile-page slot-details">
        <header className="admin-offerings__heading eh-request__heading">
          <div>
            <p className="admin-offerings__eyebrow">Manage Requests</p>
            <h2>Extra Hours Request Details</h2>
          </div>
          {statusKey === 'PENDING' && (
            <div className="admin-offerings__heading-actions">
              <button type="button" className="admin-offerings__small-button is-danger" onClick={() => handleOpenWithdrawModal(request)}>
                Withdraw
              </button>
            </div>
          )}
        </header>

        <article className="profile-dossier slot-details__profile">
          <div className="profile-dossier__header">
            <div className="profile-dossier__identity">
              <div className="profile-dossier__avatar" aria-hidden="true">
                {getInitials(studentName)}
              </div>
              <div className="profile-dossier__identity-copy">
                <h3 className="profile-dossier__name">{studentName}</h3>
                <p className="profile-dossier__email">
                  {request.student?.user?.email || request.student?.studentId || 'Student email unavailable'}
                </p>
              </div>
            </div>
            <div className="profile-dossier__chips">
              <span className={`slot-change-status is-${statusDisplay.tone}`}>
                <span aria-hidden="true" />
                {statusDisplay.label}
              </span>
            </div>
          </div>
          <div className="profile-dossier__section">
            <dl className="profile-dossier__grid slot-details__fields eh-details__fields">
              <DetailField label="Student ID" value={request.student?.studentId} />
              <DetailField label="Term" value={request.term?.name || 'Current Term'} />
              <DetailField label="Requested Hours" value={`${hours} ${hours === 1 ? 'Hour' : 'Hours'}`} />
              <DetailField label="Course Count" value={`${courseCount} ${courseCount === 1 ? 'Course' : 'Courses'}`} />
              <DetailField label="Itemized Cost" value={`EGP ${(request.itemizedCost?.totalCost || 0).toLocaleString()}`} />
              <DetailField
                label="Coordinator Response"
                value={request.coordinatorResponse ||
                  (statusKey === 'WITHDRAWN' ? 'Withdrawn before review' : statusKey === 'EXPIRED' ? 'Expired before review' : 'Pending review')}
              />
            </dl>
          </div>
        </article>

        {/* ── Decision & status history (most recent first) ─────────────────── */}
        <AdminCard className="slot-details__card">
          <header className="slot-details__header">
            <div>
              <p className="slot-details__eyebrow">History</p>
              <h2>Decision and status history</h2>
            </div>
          </header>
          <div className="eh-details__history">
            <ExtraHoursDecisionHistory
              isModal={false}
              requestId={request._id}
              request={request}
              userRole="ADVISOR"
              hideHeading
              newestFirst
              actorInTitle
            />
          </div>
        </AdminCard>

        {withdrawModal}
        {alertDialog}
      </div>
    );
  }

  // LIST VIEW
  return (
    <div className="admin-offerings">
      <header className="admin-offerings__heading eh-request__heading">
        <div>
          <p className="admin-offerings__eyebrow">Manage Requests</p>
          <h2>Extra Hours Requests</h2>
        </div>
        <div className="admin-offerings__heading-actions">
          <button type="button" className="admin-offerings__create" onClick={handleOpenCreateWorkspace}>
            Request Extra Hours
          </button>
        </div>
      </header>

      {error && (
        <div className="admin-offerings__error" role="alert">
          {error}
        </div>
      )}

      <section className="admin-offerings__filters sf-toolbar" aria-label="Extra credit hours request filters">
        <div className="sf-field sf-field--grow">
          <label htmlFor="extra-hours-requests-search">Search</label>
          <input
            id="extra-hours-requests-search"
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search by student ID or name"
          />
        </div>

        <div className="sf-actions">
          <StudentFilterTrigger count={selectedDecision ? 1 : 0} onClick={() => setIsFilterPanelOpen(true)} />
        </div>
      </section>

      <StudentFilterDrawer
        isOpen={isFilterPanelOpen}
        onClose={handleCloseFilterPanel}
        groups={decisionStatusFilterGroups}
        selected={selectedFilters}
        onToggle={handleToggleFilters}
        onApply={handleApplyFilters}
        onClear={handleClearFiltersDraft}
        canApply={canApplyFilters}
      />

      {(searchQuery.trim() || selectedDecision) && (
        <div className="sf-active" aria-label="Active filters">
          {searchQuery.trim() && (
            <span className="sf-chip">
              Search: {searchQuery.trim()}
              <button type="button" aria-label="Remove search filter" onClick={() => setSearchQuery('')}>×</button>
            </span>
          )}
          {selectedDecision && (
            <span className="sf-chip">
              Status: {DECISION_STATUS_OPTIONS.find((option) => option.value === selectedDecision)?.label || selectedDecision}
              <button type="button" aria-label="Remove decision status filter" onClick={() => setSelectedDecision('')}>×</button>
            </span>
          )}
          <button type="button" className="sf-clear-all" onClick={clearFilters}>
            Clear All
          </button>
        </div>
      )}

      {loading ? (
        <div className="admin-offerings__state">
          <Loading message="Loading extra credit hours requests..." />
        </div>
      ) : requests.length === 0 ? (
        <div className="admin-offerings__empty-state">
          <h3>No Extra Credit Hours Requests Found</h3>
          <p>
            {searchQuery || selectedDecision
              ? 'No extra-hours requests match your filter criteria.'
              : 'There are no extra credit hours requests yet.'}
          </p>
        </div>
      ) : (
        <Table
          columns={columns}
          data={requests}
          keyField="_id"
          className="admin-offerings__table"
          onRowClick={(req) => handleOpenDetailsView(req)}
        />
      )}

      {withdrawModal}
      {alertDialog}
    </div>
  );
}
