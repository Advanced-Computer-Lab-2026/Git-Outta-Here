import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { getAuthToken } from '../../../services/authStorage';
import { Link, useNavigate } from 'react-router-dom';
import { studentService } from '../../../services/studentService';
import Table from '../Table/Table';
import SearchBar from '../SearchBar/SearchBar';
import Filter from '../Filter/Filter';
import Modal from '../Modal/Modal';
import FilterDrawer, { FilterTrigger } from '../../common/FilterDrawer/FilterDrawer';
import StatusBadge from '../StatusBadge/StatusBadge';
import searchIcon from '../../../assets/icons/Search.png';
import {
  formatAcademicStanding,
  formatPreferredSlotLabel,
  formatStudentType,
} from '../../../utils/formatUtils';
import './StudentManagement.css';
import { useToast } from '../../../context/ToastContext';
import '../../../pages/administrator/adminStudents.css';

const isActiveAdvisor = (advisor) =>
  advisor.status === 'ACTIVE' && advisor.user?.status === 'ACTIVE' && Boolean(advisor.user?.registeredStaff);

const TRANSCRIPT_TERMS = [
  { key: 'winter', label: 'Winter Term' },
  { key: 'spring', label: 'Spring Term' },
  { key: 'summer', label: 'Summer Term' },
  { key: 'firstMakeup', label: 'First Makeup Exam' },
  { key: 'secondMakeup', label: 'Second Makeup Exam' },
];

const OPTIONAL_FILTER_KEYS = [
  'assignedAdvisor',
  'currentSemester',
  'workflowStatus',
  'academicStanding',
  'blockingStep',
  'accountStatus',
];

const INITIAL_OPTIONAL_FILTERS = {
  assignedAdvisor: [],
  currentSemester: [],
  workflowStatus: [],
  academicStanding: [],
  blockingStep: [],
  accountStatus: [],
};

const INITIAL_FILTERS = {
  studentType: '',
  major: '',
  ...INITIAL_OPTIONAL_FILTERS,
};

const DEFAULT_WORKFLOW_STATUSES = [
  'Not Assigned',
  'Schedule Assigned',
  'Not Started',
  'Not Opened',
  'Draft',
  'Ready for Student Review',
  'Change Request Pending',
  'Pending Approval',
  'Awaiting Payment Choice',
  'Deferred to Next Installment',
  'Ready to Process',
  'Processed',
  'Reopened',
  'Swap Request Open',
  'Swap Completed',
  'Swap Withdrawn',
  'Swap Expired',
];

const DEFAULT_BLOCKING_STEPS = [
  'None',
  'Draft not created by advisor',
  'Draft under revision by advisor',
  'Waiting on student review',
  'Ready for advisor/coordinator processing',
  'Awaiting swap partner or approval',
  'Slot-change request awaiting advisor or coordinator decision',
];

const hasActiveServerFilters = (filterParams) =>
  Boolean(filterParams) &&
  Object.values(filterParams).some((value) =>
    Array.isArray(value) ? value.length > 0 : Boolean(value)
  );

export default function StudentManagement({ role }) {
  const navigate = useNavigate();

  const [students, setStudents] = useState([]);
  const [advisors, setAdvisors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [modalFilters, setModalFilters] = useState(INITIAL_OPTIONAL_FILTERS);
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const [observedOptions, setObservedOptions] = useState({
    workflowStatus: [],
    blockingStep: [],
  });

  // Academic History Modal State (Req 54 / Req 5)
  const [academicHistory, setAcademicHistory] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState(null);
  const [activeHistoryTab, setActiveHistoryTab] = useState('completed');

  // Transcript Modal State (Req 55 & Req 56)
  const [transcriptData, setTranscriptData] = useState(null);
  const [transcriptLoading, setTranscriptLoading] = useState(false);
  const [transcriptError, setTranscriptError] = useState(null);
  const [selectedAcademicYear, setSelectedAcademicYear] = useState('2022-2023');
  const [selectedStudentForTranscript, setSelectedStudentForTranscript] = useState(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  // Advisor Modal State
  const { showSuccess } = useToast();
  const [advisorModalStudent, setAdvisorModalStudent] = useState(null);
  const [advisorSearch, setAdvisorSearch] = useState('');
  const [advisorAssignmentBusyId, setAdvisorAssignmentBusyId] = useState('');
  const [advisorAssignmentError, setAdvisorAssignmentError] = useState('');
  const [advisorLoadError, setAdvisorLoadError] = useState('');

  const closeHistoryModal = () => {
  setAcademicHistory(null);
  setHistoryError(null);
  };

  // Scheduling Preferences Modal State (Req 58 / Coordinator)
  const [preferenceData, setPreferenceData] = useState(null);
  const [preferenceLoading, setPreferenceLoading] = useState(false);
  const [preferenceError, setPreferenceError] = useState(null);
  const [activePrefStudentId, setActivePrefStudentId] = useState(null);

  // Mandatory Candidates Modal State (Req 61 / Coordinator)
  const [mandatoryData, setMandatoryData] = useState(null);
  const [mandatoryLoading, setMandatoryLoading] = useState(false);
  const [mandatoryError, setMandatoryError] = useState(null);
  const [activeMandatoryStudentId, setActiveMandatoryStudentId] = useState(null);
  const [activeMandatoryTab, setActiveMandatoryTab] = useState('failed');

  const loadStudents = useCallback(async (filterParams = null) => {
    setLoading(true);
    setListError('');
    try {
      const data = hasActiveServerFilters(filterParams)
        ? await studentService.filter(filterParams)
        : await studentService.getAll();
      setStudents(data);
      if (!hasActiveServerFilters(filterParams) && Array.isArray(data)) {
        const statuses = [...new Set(data.map((s) => s.workflowStatus).filter(Boolean))];
        const blocking = [...new Set(data.map((s) => s.blockingStep).filter(Boolean))];
        setObservedOptions({ workflowStatus: statuses, blockingStep: blocking });
      }
    } catch (err) {
      console.error('Error loading students:', err);
      setListError(err.response?.data?.message || 'Could not load students. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initData = async () => {
      try {
        const [, advisorData] = await Promise.all([
          loadStudents(),
          studentService.getAllAdvisors(),
        ]);
        setAdvisors(advisorData || []);
        setAdvisorLoadError('');
      } catch (err) {
        console.error('Error initializing data:', err);
        setAdvisorLoadError(
          err.response?.data?.message || err.message || 'Could not load active advisors.'
        );
      }
    };
    initData();
  }, [loadStudents]);

  const handleMainFilterChange = (key, value) => {
    const nextFilters = { ...filters, [key]: value };
    setFilters(nextFilters);
    loadStudents(nextFilters);
  };

  const toggleModalMultiSelect = (key, value) => {
    setModalFilters((prev) => {
      const current = prev[key] || [];
      return {
        ...prev,
        [key]: current.includes(value)
          ? current.filter((item) => item !== value)
          : [...current, value],
      };
    });
  };

  const handleApplyModalFilters = () => {
    const nextFilters = {
      ...filters,
      ...modalFilters,
    };
    setFilters(nextFilters);
    setIsFilterPanelOpen(false);
    loadStudents(nextFilters);
  };

  const handleClearModalDraft = () => {
    setModalFilters({ ...INITIAL_OPTIONAL_FILTERS });
  };

  // Closing without applying discards the draft and goes back to the applied filters.
  const handleCloseFilterPanel = () => {
    setIsFilterPanelOpen(false);
    setModalFilters(
      OPTIONAL_FILTER_KEYS.reduce(
        (acc, key) => ({ ...acc, [key]: [...(filters[key] || [])] }),
        {}
      )
    );
  };

  const handleRemoveSingleFilter = (key, valueToRemove = null) => {
    if (key === 'searchQuery') {
      setSearchQuery('');
      return;
    }
    const nextFilters = { ...filters };
    if (OPTIONAL_FILTER_KEYS.includes(key)) {
      nextFilters[key] = (filters[key] || []).filter((item) => item !== valueToRemove);
      setModalFilters((prev) => ({ ...prev, [key]: nextFilters[key] }));
    } else {
      nextFilters[key] = '';
    }
    setFilters(nextFilters);
    loadStudents(nextFilters);
  };

  const handleClearFilters = () => {
    setFilters({ ...INITIAL_FILTERS });
    setModalFilters({ ...INITIAL_OPTIONAL_FILTERS });
    setSearchQuery('');
    loadStudents(INITIAL_FILTERS);
  };

  // View Academic History Handler
  const handleViewAcademicHistory = async (e, studentIdentifier) => {
    e.stopPropagation();
    setHistoryLoading(true);
    setHistoryError(null);
    setAcademicHistory(null);
    setActiveHistoryTab('completed');
    try {
      const token = getAuthToken();
      const response = await fetch(`/api/advisors/academic-history/${studentIdentifier}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || 'Failed to load academic history');
      }
      setAcademicHistory(result.data);
    } catch (err) {
      setHistoryError(err.message);
    } finally {
      setHistoryLoading(false);
    }
  };

  // View Transcript Handler (Req 55)
  const fetchTranscript = async (studentIdentifier, academicYear) => {
    setTranscriptLoading(true);
    setTranscriptError(null);
    try {
      const token = getAuthToken();
      const response = await fetch(`/api/students/transcript/${studentIdentifier}/${academicYear}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || 'Failed to load transcript');
      }
      setTranscriptData(result.data);
    } catch (err) {
      setTranscriptError(err.message);
    } finally {
      setTranscriptLoading(false);
    }
  };

  const handleOpenTranscriptModal = (e, studentIdentifier) => {
    e.stopPropagation();
    setSelectedStudentForTranscript(studentIdentifier);
    setTranscriptData(null);
    fetchTranscript(studentIdentifier, selectedAcademicYear);
  };

  const handleYearChange = (e) => {
    const newYear = e.target.value;
    setSelectedAcademicYear(newYear);
    if (selectedStudentForTranscript) {
      fetchTranscript(selectedStudentForTranscript, newYear);
    }
  };

  const handleOpenAdvisorModal = (event, student) => {
    event.stopPropagation();
    setAdvisorModalStudent(student);
    setAdvisorSearch('');
    setAdvisorAssignmentError('');
  };

  const handleAssignAdvisor = async (advisor) => {
    if (!advisorModalStudent) return;
    setAdvisorAssignmentBusyId(advisor._id);
    setAdvisorAssignmentError('');
    try {
      await studentService.assignAdvisor(advisorModalStudent._id, advisor._id);
      const advisorName = advisor.user?.fullName || 'Advisor';
      setStudents((currentStudents) =>
        currentStudents.map((student) =>
          student._id === advisorModalStudent._id
            ? { ...student, advisor: advisorName, advisorId: advisor._id }
            : student
        )
      );
      setAdvisorModalStudent((currentStudent) =>
        currentStudent
          ? { ...currentStudent, advisor: advisorName, advisorId: advisor._id }
          : currentStudent
      );
      showSuccess(`${advisorName} is now assigned to this student.`);
    } catch (error) {
      setAdvisorAssignmentError(
        error.response?.data?.message || error.message || 'Could not assign this advisor.'
      );
    } finally {
      setAdvisorAssignmentBusyId('');
    }
  };

  // Download Transcript PDF Handler (Req 56)
  const handleDownloadTranscriptPDF = async () => {
    if (!selectedStudentForTranscript) return;
    setDownloadingPdf(true);
    try {
      const token = getAuthToken();
      const response = await fetch(
        `/api/students/transcript/${selectedStudentForTranscript}/${selectedAcademicYear}/pdf`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );
      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.message || 'Failed to download transcript PDF');
      }
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Transcript_${selectedStudentForTranscript}_${selectedAcademicYear}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setTranscriptError(err.message);
    } finally {
      setDownloadingPdf(false);
    }
  };

  // --- REQ 58 & REQ 61 HANDLERS (COORDINATOR) ---

  // Open Scheduling Preferences Modal (Req 58)
  const handleOpenPreferences = async (e, studentIdentifier) => {
    e.stopPropagation();
    setActivePrefStudentId(studentIdentifier);
    setPreferenceLoading(true);
    setPreferenceError(null);
    setPreferenceData(null);
    try {
      const token = getAuthToken();
      const response = await fetch(`/api/advisors/scheduling-preferences/${studentIdentifier}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || 'Failed to fetch scheduling preferences');
      }
      setPreferenceData(result.data);
    } catch (err) {
      setPreferenceError(err.message);
    } finally {
      setPreferenceLoading(false);
    }
  };

  // Open Mandatory Candidates Modal (Req 61)
  const handleOpenMandatoryCandidates = async (e, studentIdentifier) => {
    e.stopPropagation();
    setActiveMandatoryStudentId(studentIdentifier);
    setMandatoryLoading(true);
    setMandatoryError(null);
    setMandatoryData(null);
    setActiveMandatoryTab('failed');
    try {
      const token = getAuthToken();
      const response = await fetch(`/api/advisors/mandatory-candidates/${studentIdentifier}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || 'Failed to fetch mandatory candidates');
      }
      setMandatoryData(result.data);
    } catch (err) {
      setMandatoryError(err.message);
    } finally {
      setMandatoryLoading(false);
    }
  };

  // Redirect to Coordinator Schedule Builder Page with Student ID (Req 58 & Req 61)
  const handleNavigateToScheduleBuilder = (studentId) => {
    navigate(`/coordinator/schedule-builder?studentId=${encodeURIComponent(studentId)}`);
  };

  const columns = [
    { key: 'fullName', title: 'Full Name'},
    { key: 'gucEmail', title: 'Email' },
    { key: 'studentId', title: 'Student ID' },
    { key: 'studentType', title: 'Student Type', render: (val) => formatStudentType(val) },
    { key: 'major', title: 'Major' },
    { key: 'currentSemester', title: 'Current Semester' },
    { key: 'advisor', title: 'Assigned Advisor', render: (val) => val || 'Not Assigned' },
    { key: 'workflowStatus', title: 'Workflow Status', render: (val) => <StatusBadge status={val}/> },
    { key: 'blockingStep', title: 'Blocking Step' },
    { key: 'academicStanding', title: 'Academic Standing', render: (val) => formatAcademicStanding(val) },
    { key: 'updatedAt', title: 'Last Update', render: (val) => (val ? new Date(val).toLocaleDateString() : 'N/A') },
    {
      key: 'actions',
      title: 'Actions',
      nowrap: true,
      minWidth: role === 'coordinator' ? 580 : 100,
      render: (_, row) => {
        const studentIdentifier = row.studentId || row._id;
        return (
          <div
            className="student-management__div-1"
          >
            <Link
              className="student-management-action-button student-management-action-button--details"
              to={`/${role === 'administrator' ? 'admin' : role}/students/${row._id}`}
            >
              Details
            </Link>

            {/* Coordinator Specific Actions (Reqs 54-56, Req 58, Req 61) */}
            {role === 'coordinator' && (
              <>
                <button
                  className="student-management-action-button student-management-action-button--history"
                  type="button"
                  onClick={(e) => handleViewAcademicHistory(e, studentIdentifier)}
                >
                  History
                </button>
                <button
                  className="student-management-action-button student-management-action-button--transcript"
                  type="button"
                  onClick={(e) => handleOpenTranscriptModal(e, studentIdentifier)}
                >
                  Transcript
                </button>
                <button
                  className="student-management-action-button student-management-action-button--advisor"
                  type="button"
                  onClick={(event) => handleOpenAdvisorModal(event, row)}
                >
                  Advisor
                </button>

                {/* Req 58 & Req 61 Action Triggers */}
                <button
                  className="student-management-action-button student-management-action-button--preferences"
                  type="button"
                  onClick={(e) => handleOpenPreferences(e, studentIdentifier)}
                >
                  Preferences
                </button>
                <button
                  className="student-management-action-button student-management-action-button--mandatory"
                  type="button"
                  onClick={(e) => handleOpenMandatoryCandidates(e, studentIdentifier)}
                >
                  Mandatory
                </button>
              </>
            )}
          </div>
        );
      },
    },
  ];

  const visibleStudents = useMemo(() => {
    if (!searchQuery.trim()) return students;
    const query = searchQuery.trim().toLowerCase();
    return students.filter((student) =>
      [student.fullName, student.gucEmail, student.studentId]
        .some((value) => String(value || '').toLowerCase().includes(query))
    );
  }, [searchQuery, students]);
  const displayedColumns = columns.slice(0, 4);

  const optionalFilterDefinitions = useMemo(() => {
    const workflowValues = [
      ...new Set([...DEFAULT_WORKFLOW_STATUSES, ...observedOptions.workflowStatus]),
    ];
    const blockingValues = [
      ...new Set([...DEFAULT_BLOCKING_STEPS, ...observedOptions.blockingStep]),
    ];

    return [
      {
        key: 'assignedAdvisor',
        label: 'Advisor',
        options: advisors.map((advisor) => ({
          label: advisor.user?.fullName || 'Unknown Advisor',
          value: String(advisor._id),
        })),
      },
      {
        key: 'currentSemester',
        label: 'Current Semester',
        options: [1, 3, 5, 7, 9].map((semester) => ({
          label: `Semester ${semester}`,
          value: String(semester),
        })),
      },
    {
      key: 'workflowStatus',
      label: 'Schedule Status',
      options: workflowValues.map((status) => ({ label: status, value: status })),
    },
      {
        key: 'academicStanding',
        label: 'Academic Standing',
        options: [
          { label: 'Good Academic Standing', value: 'GOOD_ACADEMIC_STANDING' },
          { label: 'Probation', value: 'PROBATION' },
        ],
      },
      {
        key: 'blockingStep',
        label: 'Blocking Step',
        options: blockingValues.map((step) => ({ label: step, value: step })),
      },
      {
        key: 'accountStatus',
        label: 'Account',
        options: [
          { label: 'Active', value: 'ACTIVE' },
          { label: 'Inactive', value: 'INACTIVE' },
        ],
      },
    ];
  }, [advisors, observedOptions]);

  const activeModalFiltersCount = OPTIONAL_FILTER_KEYS.reduce(
    (sum, key) => sum + (filters[key]?.length || 0),
    0
  );
  const hasAnyActiveFilter = Boolean(
    searchQuery.trim() ||
    filters.studentType ||
    filters.major ||
    activeModalFiltersCount > 0
  );

  const getOptionLabel = (key, value) => {
    const def = optionalFilterDefinitions.find((item) => item.key === key);
    return def?.options.find((opt) => opt.value === value)?.label || value;
  };

  return (
    <div className="admin-students">
      <div className="admin-students__filters admin-students__filters--students filter-bar">
        <div className="admin-students__search filter-bar__field filter-bar__field--grow">
          <label htmlFor="student-directory-search">Search Students</label>
          <SearchBar
            id="student-directory-search"
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search ID, name, or email"
          />
        </div>
        <Filter
          className="admin-students__type-filter filter-bar__field filter-bar__field--fixed"
          label="Type"
          options={[
            { label: 'All', value: '' },
            { label: 'Normal', value: 'NORMAL' },
            { label: 'Advising', value: 'ADVISING' },
          ]}
          selected={filters.studentType}
          onChange={(val) => handleMainFilterChange('studentType', val)}
        />
        <Filter
          className="admin-students__major-filter filter-bar__field filter-bar__field--fixed"
          label="Major"
          options={[
            { label: 'All', value: '' },
            { label: 'CS', value: 'CS' },
            { label: 'DMET', value: 'DMET' },
          ]}
          selected={filters.major}
          onChange={(value) => handleMainFilterChange('major', value)}
        />
        <div className="admin-students__filter-actions filter-bar__actions">
          <FilterTrigger
            count={activeModalFiltersCount}
            onClick={() => setIsFilterPanelOpen(true)}
          />
        </div>
      </div>

      {hasAnyActiveFilter && (
        <div className="admin-students__active-filters active-filters">
          {searchQuery.trim() && (
            <span className="admin-students__filter-chip active-filters__chip">
              Search: {searchQuery.trim()}
              <button
                type="button"
                aria-label="Remove search filter"
                onClick={() => handleRemoveSingleFilter('searchQuery')}
              >
                ×
              </button>
            </span>
          )}
          {filters.studentType && (
            <span className="admin-students__filter-chip active-filters__chip">
              Type: {formatStudentType(filters.studentType)}
              <button
                type="button"
                aria-label="Remove type filter"
                onClick={() => handleRemoveSingleFilter('studentType')}
              >
                ×
              </button>
            </span>
          )}
          {filters.major && (
            <span className="admin-students__filter-chip active-filters__chip">
              Major: {filters.major}
              <button
                type="button"
                aria-label="Remove major filter"
                onClick={() => handleRemoveSingleFilter('major')}
              >
                ×
              </button>
            </span>
          )}
          {optionalFilterDefinitions.flatMap(({ key, label }) =>
            (filters[key] || []).map((val) => (
              <span key={`${key}-${val}`} className="admin-students__filter-chip active-filters__chip">
                {label}: {getOptionLabel(key, val)}
                <button
                  type="button"
                  aria-label={`Remove ${label} filter ${getOptionLabel(key, val)}`}
                  onClick={() => handleRemoveSingleFilter(key, val)}
                >
                  ×
                </button>
              </span>
            ))
          )}
          <button type="button" className="admin-students__clear-all-chips active-filters__clear" onClick={handleClearFilters}>
            Clear All
          </button>
        </div>
      )}

      <FilterDrawer
        isOpen={isFilterPanelOpen}
        onClose={handleCloseFilterPanel}
        groups={optionalFilterDefinitions}
        selected={modalFilters}
        onToggle={toggleModalMultiSelect}
        onApply={handleApplyModalFilters}
        onClear={handleClearModalDraft}
        canApply={OPTIONAL_FILTER_KEYS.some(
          (key) =>
            JSON.stringify([...(modalFilters[key] || [])].sort()) !==
            JSON.stringify([...(filters[key] || [])].sort())
        )}
      />

      {listError ? (
        <div className="admin-students__error" role="alert">
          {listError}
        </div>
      ) : loading ? (
        <div className="admin-students__loading">
          Loading students...
        </div>
      ) : (
        <Table
          columns={displayedColumns}
          data={visibleStudents}
          keyField="studentId"
          className="admin-students__table"
          onRowClick={(row) => navigate(`/${role === 'administrator' ? 'admin' : role}/students/${row._id}`)}
        />
      )}

      {/* Advisor Assignment Modal */}
      {role === 'coordinator' && advisorModalStudent && (
        <div
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !advisorAssignmentBusyId) {
              setAdvisorModalStudent(null);
            }
          }}
          className="student-management__div-2"
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="student-advisor-dialog-title"
            className="student-management__section-1"
          >
            <header className="student-management__header-1">
              <div>
                <h2 id="student-advisor-dialog-title" className="student-management__h2-1">
                  Assign Advisor
                </h2>
                <p className="student-management__p-1">
                  {advisorModalStudent.fullName || 'Student'}{' '}
                  {advisorModalStudent.studentId && ` · ${advisorModalStudent.studentId}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdvisorModalStudent(null)}
                disabled={Boolean(advisorAssignmentBusyId)}
                aria-label="Close advisor assignment"
                className="student-management__button-1" style={{ '--cursor': advisorAssignmentBusyId ? 'default' : 'pointer' }}
              >
                &times;
              </button>
            </header>
            <div
              className="student-management__div-3"
            >
              <img src={searchIcon} alt="" aria-hidden="true" className="student-management__img-1"/>
              <input
                id="student-advisor-search"
                type="search"
                value={advisorSearch}
                onChange={(event) => setAdvisorSearch(event.target.value)}
                placeholder="Search advisors by name or email"
                className="student-management__input-1"
              />
            </div>
            {advisorAssignmentError && <p role="alert" className="student-management__p-2">{advisorAssignmentError}</p>}
            {advisorLoadError && <p role="alert" className="student-management__p-2">{advisorLoadError}</p>}
            <div className="student-management__div-4">
              {!advisorLoadError &&
                advisors
                  .filter(isActiveAdvisor)
                  .filter((advisor) => {
                    const term = advisorSearch.trim().toLocaleLowerCase();
                    return (
                      !term ||
                      advisor.user?.fullName?.toLocaleLowerCase().includes(term) ||
                      advisor.user?.email?.toLocaleLowerCase().includes(term)
                    );
                  })
                  .map((advisor) => {
                    const assigned = advisorModalStudent.advisorId === advisor._id;
                    const busy = advisorAssignmentBusyId === advisor._id;
                    return (
                      <article
                        key={advisor._id}
                        className="student-management__article-1"
                      >
                        <div className="student-management__div-5">
                          <strong className="student-management__strong-1">
                            {advisor.user?.fullName || 'Name unavailable'}
                          </strong>
                          <span className="student-management__span-1">
                            {advisor.user?.email || 'Email unavailable'}
                          </span>
                        </div>
                        <button
                          className="student-management-action-button student-management__button-2"
                          type="button"
                          disabled={assigned || Boolean(advisorAssignmentBusyId)}
                          onClick={() => handleAssignAdvisor(advisor)}
                          style={{ '--background': assigned ? '#000000' : '#FFCB05', '--cursor': assigned || advisorAssignmentBusyId ? 'default' : 'pointer', '--opacity': busy ? 0.65 : 1 }}
                        >
                          {busy ? 'Please wait' : assigned ? 'Assigned' : 'Assign'}
                        </button>
                      </article>
                    );
                  })}
            </div>
          </section>
        </div>
      )}

      {/* Academic History Modal */}
      {role === 'coordinator' && (academicHistory || historyLoading || historyError) && (
        <div
          className="student-management__div-6"
          onClick={closeHistoryModal}
        >
          <div
            className="student-management__div-7"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="student-management__div-8"
            >
              <h3 className="student-management__h3-1">ACADEMIC HISTORY</h3>
              <button
                type="button"
                className="student-management__button-3"
                onClick={closeHistoryModal}
              >
                ✕
              </button>
            </div>

            {historyLoading && <div className="student-management__div-9">Loading academic history...</div>}
            {historyError && <div className="student-management__div-10">{historyError}</div>}

            {academicHistory && !historyLoading && (
              <div>
                {/* Summary Grid - Formatted with Advisor & Current Semester */}
                <div
                  className="student-management__div-11"
                >
                  <div>
                    <span className="student-management__span-2">Student</span>
                    <strong>{academicHistory.summary.studentName}</strong>
                  </div>
                  <div>
                    <span className="student-management__span-2">ID / Major</span>
                    <strong>
                      {academicHistory.summary.studentId} ({academicHistory.summary.major})
                    </strong>
                  </div>
                  <div>
                    <span className="student-management__span-2">Advisor</span>
                    <strong>{academicHistory.summary.advisor || 'Unassigned'}</strong>
                  </div>
                  <div>
                    <span className="student-management__span-2">Current Semester</span>
                    <strong>Semester {academicHistory.summary.currentSemester}</strong>
                  </div>
                  <div>
                    <span className="student-management__span-2">GPA</span>
                    <strong>{academicHistory.summary.gpa}</strong>
                  </div>
                  <div>
                    <span className="student-management__span-2">Completed Hours</span>
                    <strong>{academicHistory.summary.completedHours} hrs</strong>
                  </div>
                </div>

                {/* Category Tabs */}
                <div className="student-management__div-12">
                  {['completed', 'current', 'remaining'].map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setActiveHistoryTab(tab)}
                      className="student-management__button-4" style={{ '--background': activeHistoryTab === tab ? '#1e3a8a' : '#f1f5f9', '--color': activeHistoryTab === tab ? '#fff' : '#334155' }}
                    >
                      {tab} ({academicHistory[`${tab}Courses`]?.length || 0})
                    </button>
                  ))}
                </div>

                {/* Tab Content */}
                <div className="student-management__div-13">
                  {activeHistoryTab === 'completed' &&
                    (academicHistory.completedCourses?.length === 0 ? (
                      <div className="student-management__div-14">No completed courses recorded.</div>
                    ) : (
                      academicHistory.completedCourses.map((c, i) => (
                        <div
                          key={i}
                          className="student-management__div-15"
                        >
                          <div>
                            <strong>
                              {c.courseCode} - {c.courseName}
                            </strong>
                            <div className="student-management__div-16">
                              Semester: {c.semesterTaken} | Hours: {c.creditHours}
                            </div>
                          </div>
                          <span
                            className="student-management__span-3" style={{ '--background-color': c.grade === 'F' ? '#fee2e2' : '#dcfce7', '--color': c.grade === 'F' ? '#991b1b' : '#166534' }}
                          >
                            {c.grade}
                          </span>
                        </div>
                      ))
                    ))}

                  {activeHistoryTab === 'current' &&
                    (academicHistory.currentCourses?.length === 0 ? (
                      <div className="student-management__div-14">No current courses enrolled.</div>
                    ) : (
                      academicHistory.currentCourses.map((c, i) => (
                        <div
                          key={i}
                          className="student-management__div-15"
                        >
                          <div>
                            <strong>
                              {c.courseCode} - {c.courseName}
                            </strong>
                            <div className="student-management__div-16">
                              Semester: {c.semester} | Hours: {c.creditHours}
                            </div>
                          </div>
                          <span
                            className="student-management__span-4"
                          >
                            IN PROGRESS
                          </span>
                        </div>
                      ))
                    ))}

                  {activeHistoryTab === 'remaining' &&
                    (academicHistory.remainingCourses?.length === 0 ? (
                      <div className="student-management__div-14">No remaining courses. All requirements met!</div>
                    ) : (
                      academicHistory.remainingCourses.map((c, i) => {
                        const prereqsText =
                          Array.isArray(c.prerequisites) && c.prerequisites.length > 0
                            ? c.prerequisites.join(', ')
                            : 'None';

                        const seasonText =
                          Array.isArray(c.offeringSeason) && c.offeringSeason.length > 0
                            ? c.offeringSeason.join(', ')
                            : c.offeringSeason || 'N/A';

                        return (
                          <div
                            key={i}
                            className="student-management__div-15"
                          >
                            <div>
                              <strong>
                                {c.courseCode} - {c.courseName}
                              </strong>
                              <div className="student-management__div-16">
                                Hours: {c.creditHours} | Season: {seasonText} | Prerequisites: {prereqsText}
                              </div>
                            </div>
                            <span
                              className="student-management__span-5"
                            >
                              REMAINING
                            </span>
                          </div>
                        );
                      })
                    ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Transcript Modal (Req 55 & Req 56) */}
      {role === 'coordinator' && (selectedStudentForTranscript || transcriptLoading || transcriptError) && (
        <div
          className="student-management__div-6"
          onClick={() => setSelectedStudentForTranscript(null)}
        >
          <div
            className="student-management__div-17"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="student-management__div-8"
            >
              <h3 className="student-management__h3-1">ACADEMIC TRANSCRIPT</h3>
              <button
                type="button"
                className="student-management__button-3"
                onClick={() => setSelectedStudentForTranscript(null)}
              >
                ✕
              </button>
            </div>
            <div
              className="student-management__div-18"
            >
              <div className="student-management__div-19">
                <label className="student-management__label-1">Academic Year:</label>
                <select
                  value={selectedAcademicYear}
                  onChange={handleYearChange}
                  className="student-management__select-1"
                >
                  <option value="2023-2024">2023-2024</option>
                  <option value="2022-2023">2022-2023</option>
                  <option value="2021-2022">2021-2022</option>
                </select>
              </div>
              <button
                type="button"
                onClick={handleDownloadTranscriptPDF}
                disabled={downloadingPdf || transcriptLoading}
                className="student-management__button-5" style={{ '--opacity': downloadingPdf ? 0.7 : 1 }}
              >
                {downloadingPdf ? 'Downloading PDF...' : 'Download PDF'}
              </button>
            </div>
            {transcriptLoading && <div className="student-management__div-9">Loading transcript...</div>}
            {transcriptError && <div className="student-management__div-10">{transcriptError}</div>}
            {transcriptData && (
              <div>
                <div className="student-management__div-20">
                  <div>
                    <span className="student-management__span-2">Student Name</span>
                    <strong>{transcriptData.studentName || transcriptData.student?.fullName || 'N/A'}</strong>
                  </div>
                  <div>
                    <span className="student-management__span-2">Student ID</span>
                    <strong>{transcriptData.studentId || selectedStudentForTranscript}</strong>
                  </div>
                  <div>
                    <span className="student-management__span-2">Major / Semester</span>
                    <strong>
                      {transcriptData.major} (Sem {transcriptData.currentSemester})
                    </strong>
                  </div>
                  <div>
                    <span className="student-management__span-2">Cumulative GPA</span>
                    <strong>{transcriptData.gpa || transcriptData.cgpa || 'N/A'}</strong>
                  </div>
                </div>
                <h4
                  className="student-management__h4-1"
                >
                  Courses for {selectedAcademicYear}
                </h4>
                <div className="student-management__div-13">
                  {TRANSCRIPT_TERMS.every(
                    ({ key }) => !transcriptData.transcript?.[key]?.length
                  ) ? (
                    <div className="student-management__div-14">No course records found for this academic year.</div>
                  ) : (
                    TRANSCRIPT_TERMS.map(({ key, label }) => {
                      const courses = transcriptData.transcript?.[key] || [];
                      if (courses.length === 0) return null;

                      return (
                        <section key={key}>
                          <h5 className="student-management__h5-1">{label}</h5>
                          <div className="student-management__div-13">
                            {courses.map((course, idx) => (
                              <div
                                key={`${course.courseCode}-${idx}`}
                                className="student-management__div-15"
                              >
                                <div>
                                  <strong>{course.courseCode} - {course.courseName}</strong>
                                  <div className="student-management__div-16">
                                    Credit Hours: {course.creditHours} | Semester: {course.semester}
                                  </div>
                                </div>
                                <span
                                  className="student-management__span-6"
                                >
                                  {course.grade || 'N/A'}
                                </span>
                              </div>
                            ))}
                          </div>
                        </section>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Scheduling Preferences Overlay Modal (Req 58 / Coordinator) */}
      {role === 'coordinator' && (activePrefStudentId || preferenceLoading || preferenceError) && (
        <div
          className="student-management__div-6"
          onClick={() => setActivePrefStudentId(null)}
        >
          <div
            className="student-management__div-7"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="student-management__div-8"
            >
              <h3 className="student-management__h3-1">SCHEDULING PREFERENCES</h3>
              <button
                type="button"
                className="student-management__button-3"
                onClick={() => setActivePrefStudentId(null)}
              >
                ✕
              </button>
            </div>

            {preferenceLoading && <div className="student-management__div-9">Loading preferences...</div>}
            {preferenceError && <div className="student-management__div-10">{preferenceError}</div>}

            {preferenceData && !preferenceLoading && (
              <div>
                <div
                  className="student-management__div-11"
                >
                  <div>
                    <span className="student-management__span-2">Student</span>
                    <strong>{preferenceData.studentDetails.studentName}</strong>
                  </div>
                  <div>
                    <span className="student-management__span-2">ID / Major</span>
                    <strong>
                      {preferenceData.studentDetails.studentId} ({preferenceData.studentDetails.major})
                    </strong>
                  </div>
                  <div>
                    <span className="student-management__span-2">Advisor</span>
                    <strong>{preferenceData.studentDetails.advisor}</strong>
                  </div>
                  <div>
                    <span className="student-management__span-2">Submission Status</span>
                    <strong>{preferenceData.hasSubmittedPreferences ? 'SUBMITTED' : 'NOT SUBMITTED'}</strong>
                  </div>
                  <div>
                    <span className="student-management__span-2">Last Updated</span>
                    <strong>
                      {preferenceData.lastUpdated
                        ? new Date(preferenceData.lastUpdated).toLocaleString()
                        : 'N/A'}
                    </strong>
                  </div>
                </div>

                {!preferenceData.hasSubmittedPreferences ? (
                  <div className="student-management__div-21">
                    <p className="student-management__p-3">
                      No scheduling preferences submitted by this student. Schedule can be created/updated using standard academic rules.
                    </p>
                  </div>
                ) : (
                  <div className="student-management__div-22">
                    <div>
                      <strong className="student-management__strong-2">Preferred Days Off:</strong>
                      <div className="student-management__div-23">
                        {preferenceData.preferences.preferredDaysOff.length > 0 ? (
                          preferenceData.preferences.preferredDaysOff.map((day, idx) => (
                            <span key={idx} className="student-management__span-7">
                              {day}
                            </span>
                          ))
                        ) : (
                          <span className="student-management__span-8">None specified</span>
                        )}
                      </div>
                    </div>
                    <div>
                      <strong className="student-management__strong-2">Preferred Time Slots:</strong>
                      <div className="student-management__div-23">
                        {preferenceData.preferences.preferredTimeSlots.length > 0 ? (
                          [...new Set(preferenceData.preferences.preferredTimeSlots.map(formatPreferredSlotLabel).filter(Boolean))].map((slot, idx) => (
                            <span key={idx} className="student-management__span-7">
                              {slot}
                            </span>
                          ))
                        ) : (
                          <span className="student-management__span-8">None specified</span>
                        )}
                      </div>
                    </div>
                    <div>
                      <strong className="student-management__strong-2">Priority Order:</strong>
                      <ol className="student-management__ol-1">
                        {preferenceData.preferences.priorityOrder.map((p, idx) => (
                          <li key={idx}>{p}</li>
                        ))}
                      </ol>
                    </div>
                    {preferenceData.preferences.notes && (
                      <div>
                        <strong className="student-management__strong-2">Notes:</strong>
                        <p className="student-management__p-4">
                          {preferenceData.preferences.notes}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                <div className="student-management__div-24">
                  <button
                    type="button"
                    onClick={() => handleNavigateToScheduleBuilder(preferenceData.studentDetails.studentId)}
                    className="student-management__button-6"
                  >
                    Open in Schedule Builder
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mandatory Course Candidates Overlay Modal (Req 61 / Coordinator) */}
      {role === 'coordinator' && (activeMandatoryStudentId || mandatoryLoading || mandatoryError) && (
        <div
          className="student-management__div-6"
          onClick={() => setActiveMandatoryStudentId(null)}
        >
          <div
            className="student-management__div-7"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="student-management__div-8"
            >
              <h3 className="student-management__h3-1">MANDATORY COURSE CANDIDATES</h3>
              <button
                type="button"
                className="student-management__button-3"
                onClick={() => setActiveMandatoryStudentId(null)}
              >
                ✕
              </button>
            </div>

            {mandatoryLoading && <div className="student-management__div-9">Loading mandatory candidates...</div>}
            {mandatoryError && <div className="student-management__div-10">{mandatoryError}</div>}

            {mandatoryData && !mandatoryLoading && (
              <div>
                <div
                  className="student-management__div-11"
                >
                  <div>
                    <span className="student-management__span-2">Student</span>
                    <strong>{mandatoryData.studentDetails.studentName}</strong>
                  </div>
                  <div>
                    <span className="student-management__span-2">ID / Major</span>
                    <strong>
                      {mandatoryData.studentDetails.studentId} ({mandatoryData.studentDetails.major})
                    </strong>
                  </div>
                  <div>
                    <span className="student-management__span-2">Failed Candidates</span>
                    <strong>{mandatoryData.summary.totalFailedCandidates}</strong>
                  </div>
                  <div>
                    <span className="student-management__span-2">Unattended Candidates</span>
                    <strong>{mandatoryData.summary.totalUnattendedCandidates}</strong>
                  </div>
                </div>

                {/* Navigation Tabs */}
                <div className="student-management__div-12">
                  <button
                    type="button"
                    onClick={() => setActiveMandatoryTab('failed')}
                    className="student-management__button-7" style={{ '--background': activeMandatoryTab === 'failed' ? '#1e3a8a' : '#f1f5f9', '--color': activeMandatoryTab === 'failed' ? '#fff' : '#334155' }}
                  >
                    Failed Courses ({mandatoryData.mandatoryCandidates.failedCourses.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveMandatoryTab('unattended')}
                    className="student-management__button-7" style={{ '--background': activeMandatoryTab === 'unattended' ? '#1e3a8a' : '#f1f5f9', '--color': activeMandatoryTab === 'unattended' ? '#fff' : '#334155' }}
                  >
                    Unattended Courses ({mandatoryData.mandatoryCandidates.unattendedCourses.length})
                  </button>
                </div>

                {/* Course List */}
                <div className="student-management__div-25">
                  {activeMandatoryTab === 'failed' &&
                    (mandatoryData.mandatoryCandidates.failedCourses.length === 0 ? (
                      <div className="student-management__div-14">No failed course candidates.</div>
                    ) : (
                      mandatoryData.mandatoryCandidates.failedCourses.map((c, i) => (
                        <div
                          key={i}
                          className="student-management__div-15"
                        >
                          <div>
                            <strong>
                              {c.courseCode} - {c.courseName}
                            </strong>
                            <div className="student-management__div-16">
                              Semester Failed: {c.failedSemester} | Credit Hours: {c.creditHours}
                            </div>
                            <small className="student-management__small-1">{c.reason}</small>
                          </div>
                          <span
                            className="student-management__span-9"
                          >
                            {c.grade}
                          </span>
                        </div>
                      ))
                    ))}

                  {activeMandatoryTab === 'unattended' &&
                    (mandatoryData.mandatoryCandidates.unattendedCourses.length === 0 ? (
                      <div className="student-management__div-14">No unattended core courses.</div>
                    ) : (
                      mandatoryData.mandatoryCandidates.unattendedCourses.map((c, i) => (
                        <div
                          key={i}
                          className="student-management__div-15"
                        >
                          <div>
                            <strong>
                              {c.courseCode} - {c.courseName}
                            </strong>
                            <div className="student-management__div-16">
                              Hours: {c.creditHours} | Recommended Semesters: {c.recommendedSemesters.join(', ') || 'N/A'}
                            </div>
                            <small className="student-management__small-2">{c.reason}</small>
                          </div>
                          <span
                            className="student-management__span-10"
                          >
                            UNATTENDED
                          </span>
                        </div>
                      ))
                    ))}
                </div>

                <div className="student-management__div-24">
                  <button
                    type="button"
                    onClick={() => handleNavigateToScheduleBuilder(mandatoryData.studentDetails.studentId)}
                    className="student-management__button-6"
                  >
                    Open in Schedule Builder
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}