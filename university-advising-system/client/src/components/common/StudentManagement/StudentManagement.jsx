import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { getAuthToken } from '../../../services/authStorage';
import { Link, useNavigate } from 'react-router-dom';
import { studentService } from '../../../services/studentService';
import Table from '../Table/Table';
import SearchBar from '../SearchBar/SearchBar';
import Filter from '../Filter/Filter';
import Modal from '../Modal/Modal';
import StatusBadge from '../StatusBadge/StatusBadge';
import searchIcon from '../../../assets/icons/Search.png';
import {
  formatAcademicStanding,
  formatPreferredSlotLabel,
  formatStudentType,
} from '../../../utils/formatUtils';
import './StudentManagement.css';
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
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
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
  const [advisorModalStudent, setAdvisorModalStudent] = useState(null);
  const [advisorSearch, setAdvisorSearch] = useState('');
  const [advisorAssignmentBusyId, setAdvisorAssignmentBusyId] = useState('');
  const [advisorAssignmentError, setAdvisorAssignmentError] = useState('');
  const [advisorAssignmentNotice, setAdvisorAssignmentNotice] = useState('');
  const [advisorLoadError, setAdvisorLoadError] = useState('');

  const closeHistoryModal = () => {
  setAcademicHistory(null);
  setHistoryError(null);
  };

  useEffect(() => {
    if (!advisorAssignmentNotice) return undefined;
    const timeout = window.setTimeout(() => setAdvisorAssignmentNotice(''), 5000);
    return () => window.clearTimeout(timeout);
  }, [advisorAssignmentNotice]);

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
    setIsFilterModalOpen(false);
    loadStudents(nextFilters);
  };

  const handleClearModalDraft = () => {
    setModalFilters({ ...INITIAL_OPTIONAL_FILTERS });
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
    setAdvisorAssignmentNotice('');
  };

  const handleAssignAdvisor = async (advisor) => {
    if (!advisorModalStudent) return;
    setAdvisorAssignmentBusyId(advisor._id);
    setAdvisorAssignmentError('');
    setAdvisorAssignmentNotice('');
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
      setAdvisorAssignmentNotice(`${advisorName} is now assigned to this student.`);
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
    { key: 'fullName', title: 'Full Name', render: (val) => <span style={{ fontWeight: '500' }}>{val}</span> },
    { key: 'gucEmail', title: 'Email' },
    { key: 'studentId', title: 'Student ID' },
    { key: 'studentType', title: 'Student Type', render: (val) => formatStudentType(val) },
    { key: 'major', title: 'Major' },
    { key: 'currentSemester', title: 'Current Semester' },
    { key: 'advisor', title: 'Assigned Advisor', render: (val) => val || 'Not Assigned' },
    { key: 'workflowStatus', title: 'Workflow Status', render: (val) => <StatusBadge status={val} /> },
    { key: 'blockingStep', title: 'Blocking Step' },
    { key: 'academicStanding', title: 'Academic Standing', render: (val) => formatAcademicStanding(val) },
    { key: 'updatedAt', title: 'Last Update', render: (val) => (val ? new Date(val).toLocaleDateString() : 'N/A') },
    {
      key: 'actions',
      title: 'Actions',
      align: 'center',
      nowrap: true,
      minWidth: role === 'coordinator' ? 580 : 100,
      render: (_, row) => {
        const studentIdentifier = row.studentId || row._id;
        const actionStyle = (background, color) => ({
          minWidth: 76,
          height: 34,
          padding: '0 12px',
          border: background === '#FFFFFF' ? '1px solid #000000' : 'none',
          boxSizing: 'border-box',
          borderRadius: 50,
          background,
          color,
          fontSize: '0.8rem',
          fontWeight: 700,
          lineHeight: 1,
          whiteSpace: 'nowrap',
          textDecoration: 'none',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
        });

        return (
          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              gap: '0.4rem',
              flexWrap: 'nowrap',
              alignItems: 'center',
              whiteSpace: 'nowrap',
            }}
          >
            <Link
              className="student-management-action-button"
              to={`/${role === 'administrator' ? 'admin' : role}/students/${row._id}`}
              style={actionStyle('#000000', '#FFFFFF')}
            >
              Details
            </Link>

            {/* Coordinator Specific Actions (Reqs 54-56, Req 58, Req 61) */}
            {role === 'coordinator' && (
              <>
                <button
                  className="student-management-action-button"
                  type="button"
                  onClick={(e) => handleViewAcademicHistory(e, studentIdentifier)}
                  style={actionStyle('#D9534F', '#FFFFFF')}
                >
                  History
                </button>
                <button
                  className="student-management-action-button"
                  type="button"
                  onClick={(e) => handleOpenTranscriptModal(e, studentIdentifier)}
                  style={actionStyle('#FFCB05', '#FFFFFF')}
                >
                  Transcript
                </button>
                <button
                  className="student-management-action-button"
                  type="button"
                  onClick={(event) => handleOpenAdvisorModal(event, row)}
                  style={actionStyle('#FFFFFF', '#000000')}
                >
                  Advisor
                </button>

                {/* Req 58 & Req 61 Action Triggers */}
                <button
                  className="student-management-action-button"
                  type="button"
                  onClick={(e) => handleOpenPreferences(e, studentIdentifier)}
                  style={actionStyle('#10B981', '#FFFFFF')}
                >
                  Preferences
                </button>
                <button
                  className="student-management-action-button"
                  type="button"
                  onClick={(e) => handleOpenMandatoryCandidates(e, studentIdentifier)}
                  style={actionStyle('#6366F1', '#FFFFFF')}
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
        label: 'Status',
        options: workflowValues.map((status) => ({ label: status, value: status })),
      },
      {
        key: 'academicStanding',
        label: 'Standing',
        options: [
          { label: 'Good Standing', value: 'GOOD_ACADEMIC_STANDING' },
          { label: 'Warning', value: 'WARNING' },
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
      <header className="admin-students__heading">
        <h2>Students</h2>
      </header>
      <div className="admin-students__filters admin-students__filters--students">
        <div className="admin-students__search">
          <label htmlFor="student-directory-search">Search Students</label>
          <SearchBar
            id="student-directory-search"
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search ID, name, or email"
          />
        </div>
        <Filter
          className="admin-students__type-filter"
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
          className="admin-students__major-filter"
          label="Major"
          options={[
            { label: 'All', value: '' },
            { label: 'CS', value: 'CS' },
            { label: 'DMET', value: 'DMET' },
          ]}
          selected={filters.major}
          onChange={(value) => handleMainFilterChange('major', value)}
        />
        <div className="admin-students__filter-actions">
          <button
            type="button"
            className="admin-students__add-filters"
            onClick={() => {
              setModalFilters({
                assignedAdvisor: [...filters.assignedAdvisor],
                currentSemester: [...filters.currentSemester],
                workflowStatus: [...filters.workflowStatus],
                academicStanding: [...filters.academicStanding],
                blockingStep: [...filters.blockingStep],
                accountStatus: [...filters.accountStatus],
              });
              setIsFilterModalOpen(true);
            }}
          >
            <span>Add Filters</span>
            {activeModalFiltersCount > 0 && (
              <span className="admin-students__filter-badge">{activeModalFiltersCount}</span>
            )}
          </button>
          <button type="button" className="admin-students__clear" onClick={handleClearFilters}>
            Clear Filters
          </button>
        </div>
      </div>

      {hasAnyActiveFilter && (
        <div className="admin-students__active-filters">
          <span className="admin-students__active-filters-label">Active Filters:</span>
          {searchQuery.trim() && (
            <span className="admin-students__filter-chip">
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
            <span className="admin-students__filter-chip">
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
            <span className="admin-students__filter-chip">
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
              <span key={`${key}-${val}`} className="admin-students__filter-chip">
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
          <button type="button" className="admin-students__clear-all-chips" onClick={handleClearFilters}>
            Clear All
          </button>
        </div>
      )}

      <Modal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        title="Filter Students"
        className="admin-students__filter-modal"
      >
        <div className="admin-students__filter-grid">
          {optionalFilterDefinitions.map(({ key, label, options }) => (
            <div key={key} className="admin-students__filter-section">
              <span className="admin-students__filter-heading">{label} (Select any)</span>
              <div className="admin-students__filter-checklist">
                {options.length === 0 ? (
                  <span className="admin-students__filter-empty">No options available</span>
                ) : (
                  options.map((opt) => {
                    const isChecked = (modalFilters[key] || []).includes(opt.value);
                    return (
                      <label
                        key={opt.value}
                        className={`admin-students__filter-option${isChecked ? ' is-selected' : ''}`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleModalMultiSelect(key, opt.value)}
                        />
                        <span>{opt.label}</span>
                      </label>
                    );
                  })
                )}
              </div>
            </div>
          ))}
        </div>
        <div className="admin-students__filter-modal-actions">
          <button
            type="button"
            className="is-clear"
            onClick={handleClearModalDraft}
          >
            Clear All
          </button>
          <button type="button" className="is-apply" onClick={handleApplyModalFilters}>
            Apply Filters
          </button>
        </div>
      </Modal>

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
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
            background: 'rgba(0, 0, 0, 0.45)',
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="student-advisor-dialog-title"
            style={{
              width: 640,
              maxWidth: '100%',
              maxHeight: '85vh',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              padding: 24,
              border: '1px solid #D9D9D9',
              borderRadius: 20,
              background: '#FFFFFF',
              boxShadow: '0px 4px 4px 4px rgba(0, 0, 0, 0.25)',
            }}
          >
            <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, marginBottom: 18 }}>
              <div>
                <h2 id="student-advisor-dialog-title" style={{ margin: 0, fontSize: 24, fontWeight: 500 }}>
                  Assign Advisor
                </h2>
                <p style={{ margin: '6px 0 0', color: '#64748b' }}>
                  {advisorModalStudent.fullName || 'Student'}{' '}
                  {advisorModalStudent.studentId && ` · ${advisorModalStudent.studentId}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdvisorModalStudent(null)}
                disabled={Boolean(advisorAssignmentBusyId)}
                aria-label="Close advisor assignment"
                style={{ border: 0, background: 'transparent', fontSize: 28, cursor: advisorAssignmentBusyId ? 'default' : 'pointer' }}
              >
                &times;
              </button>
            </header>
            <div
              style={{
                height: 48,
                boxSizing: 'border-box',
                marginBottom: 16,
                padding: '0 18px',
                border: '1px solid #000000',
                borderRadius: 24,
                display: 'flex',
                alignItems: 'center',
                gap: 10,
              }}
            >
              <img src={searchIcon} alt="" aria-hidden="true" style={{ width: 18, height: 18, flexShrink: 0 }} />
              <input
                id="student-advisor-search"
                type="search"
                value={advisorSearch}
                onChange={(event) => setAdvisorSearch(event.target.value)}
                placeholder="Search advisors by name or email"
                style={{ flex: 1, minWidth: 0, height: '100%', padding: 0, border: 0, outline: 0, fontSize: 15 }}
              />
            </div>
            {advisorAssignmentError && <p role="alert" style={{ margin: '0 0 12px', color: '#B91C1C' }}>{advisorAssignmentError}</p>}
            {advisorAssignmentNotice && <p role="status" style={{ margin: '0 0 12px', color: '#15803D' }}>{advisorAssignmentNotice}</p>}
            {advisorLoadError && <p role="alert" style={{ margin: '0 0 12px', color: '#B91C1C' }}>{advisorLoadError}</p>}
            <div style={{ overflowY: 'auto', display: 'grid', gap: 12, padding: '4px 6px 8px 2px' }}>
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
                        style={{
                          minHeight: 78,
                          padding: '14px 18px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 16,
                          border: '1px solid #D9D9D9',
                          borderRadius: 18,
                          boxShadow: '0px 2px 4px rgba(0, 0, 0, 0.12)',
                        }}
                      >
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <strong style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 17, fontWeight: 500 }}>
                            {advisor.user?.fullName || 'Name unavailable'}
                          </strong>
                          <span style={{ display: 'block', marginTop: 4, color: '#848A95', fontSize: 13, overflowWrap: 'anywhere' }}>
                            {advisor.user?.email || 'Email unavailable'}
                          </span>
                        </div>
                        <button
                          className="student-management-action-button"
                          type="button"
                          disabled={assigned || Boolean(advisorAssignmentBusyId)}
                          onClick={() => handleAssignAdvisor(advisor)}
                          style={{
                            minWidth: 100,
                            height: 34,
                            border: 0,
                            borderRadius: 50,
                            background: assigned ? '#000000' : '#FFCB05',
                            color: '#FFFFFF',
                            fontSize: 14,
                            fontWeight: 500,
                            cursor: assigned || advisorAssignmentBusyId ? 'default' : 'pointer',
                            opacity: busy ? 0.65 : 1,
                          }}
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
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 1000,
          }}
          onClick={closeHistoryModal}
        >
          <div
            style={{
              backgroundColor: '#fff',
              borderRadius: '8px',
              padding: '1.5rem',
              width: '90%',
              maxWidth: '650px',
              maxHeight: '85vh',
              overflowY: 'auto',
              boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '1rem',
                borderBottom: '1px solid #e2e8f0',
                paddingBottom: '0.5rem',
              }}
            >
              <h3 style={{ margin: 0, color: '#1e3a8a' }}>ACADEMIC HISTORY</h3>
              <button
                type="button"
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#64748b' }}
                onClick={closeHistoryModal}
              >
                ✕
              </button>
            </div>

            {historyLoading && <div style={{ textAlign: 'center', padding: '1rem', color: '#64748b' }}>Loading academic history...</div>}
            {historyError && <div style={{ color: '#ef4444', textAlign: 'center', padding: '1rem' }}>{historyError}</div>}

            {academicHistory && !historyLoading && (
              <div>
                {/* Summary Grid - Formatted with Advisor & Current Semester */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '0.75rem',
                    backgroundColor: '#f8fafc',
                    padding: '1rem',
                    borderRadius: '6px',
                    marginBottom: '1rem',
                  }}
                >
                  <div>
                    <span style={{ fontSize: '0.8rem', color: '#64748b', display: 'block' }}>Student</span>
                    <strong>{academicHistory.summary.studentName}</strong>
                  </div>
                  <div>
                    <span style={{ fontSize: '0.8rem', color: '#64748b', display: 'block' }}>ID / Major</span>
                    <strong>
                      {academicHistory.summary.studentId} ({academicHistory.summary.major})
                    </strong>
                  </div>
                  <div>
                    <span style={{ fontSize: '0.8rem', color: '#64748b', display: 'block' }}>Advisor</span>
                    <strong>{academicHistory.summary.advisor || 'Unassigned'}</strong>
                  </div>
                  <div>
                    <span style={{ fontSize: '0.8rem', color: '#64748b', display: 'block' }}>Current Semester</span>
                    <strong>Semester {academicHistory.summary.currentSemester}</strong>
                  </div>
                  <div>
                    <span style={{ fontSize: '0.8rem', color: '#64748b', display: 'block' }}>GPA</span>
                    <strong>{academicHistory.summary.gpa}</strong>
                  </div>
                  <div>
                    <span style={{ fontSize: '0.8rem', color: '#64748b', display: 'block' }}>Completed Hours</span>
                    <strong>{academicHistory.summary.completedHours} hrs</strong>
                  </div>
                </div>

                {/* Category Tabs */}
                <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
                  {['completed', 'current', 'remaining'].map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setActiveHistoryTab(tab)}
                      style={{
                        padding: '0.4rem 0.8rem',
                        borderRadius: '4px',
                        border: '1px solid #cbd5e1',
                        background: activeHistoryTab === tab ? '#1e3a8a' : '#f1f5f9',
                        color: activeHistoryTab === tab ? '#fff' : '#334155',
                        cursor: 'pointer',
                        textTransform: 'capitalize',
                        fontSize: '0.85rem',
                        fontWeight: '500',
                      }}
                    >
                      {tab} ({academicHistory[`${tab}Courses`]?.length || 0})
                    </button>
                  ))}
                </div>

                {/* Tab Content */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {activeHistoryTab === 'completed' &&
                    (academicHistory.completedCourses?.length === 0 ? (
                      <div style={{ color: '#64748b' }}>No completed courses recorded.</div>
                    ) : (
                      academicHistory.completedCourses.map((c, i) => (
                        <div
                          key={i}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            padding: '0.5rem 0.75rem',
                            border: '1px solid #e2e8f0',
                            borderRadius: '4px',
                          }}
                        >
                          <div>
                            <strong>
                              {c.courseCode} - {c.courseName}
                            </strong>
                            <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                              Semester: {c.semesterTaken} | Hours: {c.creditHours}
                            </div>
                          </div>
                          <span
                            style={{
                              alignSelf: 'center',
                              padding: '0.2rem 0.5rem',
                              backgroundColor: c.grade === 'F' ? '#fee2e2' : '#dcfce7',
                              color: c.grade === 'F' ? '#991b1b' : '#166534',
                              borderRadius: '4px',
                              fontWeight: 'bold',
                              fontSize: '0.85rem',
                            }}
                          >
                            {c.grade}
                          </span>
                        </div>
                      ))
                    ))}

                  {activeHistoryTab === 'current' &&
                    (academicHistory.currentCourses?.length === 0 ? (
                      <div style={{ color: '#64748b' }}>No current courses enrolled.</div>
                    ) : (
                      academicHistory.currentCourses.map((c, i) => (
                        <div
                          key={i}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            padding: '0.5rem 0.75rem',
                            border: '1px solid #e2e8f0',
                            borderRadius: '4px',
                          }}
                        >
                          <div>
                            <strong>
                              {c.courseCode} - {c.courseName}
                            </strong>
                            <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                              Semester: {c.semester} | Hours: {c.creditHours}
                            </div>
                          </div>
                          <span
                            style={{
                              alignSelf: 'center',
                              padding: '0.2rem 0.5rem',
                              backgroundColor: '#dbeafe',
                              color: '#1e40af',
                              borderRadius: '4px',
                              fontWeight: 'bold',
                              fontSize: '0.75rem',
                            }}
                          >
                            IN PROGRESS
                          </span>
                        </div>
                      ))
                    ))}

                  {activeHistoryTab === 'remaining' &&
                    (academicHistory.remainingCourses?.length === 0 ? (
                      <div style={{ color: '#64748b' }}>No remaining courses. All requirements met!</div>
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
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              padding: '0.5rem 0.75rem',
                              border: '1px solid #e2e8f0',
                              borderRadius: '4px',
                            }}
                          >
                            <div>
                              <strong>
                                {c.courseCode} - {c.courseName}
                              </strong>
                              <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                                Hours: {c.creditHours} | Season: {seasonText} | Prerequisites: {prereqsText}
                              </div>
                            </div>
                            <span
                              style={{
                                alignSelf: 'center',
                                padding: '0.2rem 0.5rem',
                                backgroundColor: '#fef3c7',
                                color: '#92400e',
                                borderRadius: '4px',
                                fontWeight: 'bold',
                                fontSize: '0.75rem',
                              }}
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
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 1000,
          }}
          onClick={() => setSelectedStudentForTranscript(null)}
        >
          <div
            style={{
              backgroundColor: '#fff',
              borderRadius: '8px',
              padding: '1.5rem',
              width: '90%',
              maxWidth: '700px',
              maxHeight: '85vh',
              overflowY: 'auto',
              boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '1rem',
                borderBottom: '1px solid #e2e8f0',
                paddingBottom: '0.5rem',
              }}
            >
              <h3 style={{ margin: 0, color: '#1e3a8a' }}>ACADEMIC TRANSCRIPT</h3>
              <button
                type="button"
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#64748b' }}
                onClick={() => setSelectedStudentForTranscript(null)}
              >
                ✕
              </button>
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '1rem',
                marginBottom: '1rem',
                backgroundColor: '#f8fafc',
                padding: '0.75rem 1rem',
                borderRadius: '6px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <label style={{ fontSize: '0.85rem', fontWeight: '500', color: '#334155' }}>Academic Year:</label>
                <select
                  value={selectedAcademicYear}
                  onChange={handleYearChange}
                  style={{ padding: '0.3rem 0.6rem', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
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
                style={{
                  padding: '0.4rem 0.8rem',
                  fontSize: '0.85rem',
                  borderRadius: '4px',
                  background: '#15803d',
                  color: '#fff',
                  border: 'none',
                  cursor: 'pointer',
                  fontWeight: '500',
                  opacity: downloadingPdf ? 0.7 : 1,
                }}
              >
                {downloadingPdf ? 'Downloading PDF...' : 'Download PDF'}
              </button>
            </div>
            {transcriptLoading && <div style={{ textAlign: 'center', padding: '1rem', color: '#64748b' }}>Loading transcript...</div>}
            {transcriptError && <div style={{ color: '#ef4444', textAlign: 'center', padding: '1rem' }}>{transcriptError}</div>}
            {transcriptData && (
              <div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1rem' }}>
                  <div>
                    <span style={{ fontSize: '0.8rem', color: '#64748b', display: 'block' }}>Student Name</span>
                    <strong>{transcriptData.studentName || transcriptData.student?.fullName || 'N/A'}</strong>
                  </div>
                  <div>
                    <span style={{ fontSize: '0.8rem', color: '#64748b', display: 'block' }}>Student ID</span>
                    <strong>{transcriptData.studentId || selectedStudentForTranscript}</strong>
                  </div>
                  <div>
                    <span style={{ fontSize: '0.8rem', color: '#64748b', display: 'block' }}>Major / Semester</span>
                    <strong>
                      {transcriptData.major} (Sem {transcriptData.currentSemester})
                    </strong>
                  </div>
                  <div>
                    <span style={{ fontSize: '0.8rem', color: '#64748b', display: 'block' }}>Cumulative GPA</span>
                    <strong>{transcriptData.gpa || transcriptData.cgpa || 'N/A'}</strong>
                  </div>
                </div>
                <h4
                  style={{
                    color: '#1e3a8a',
                    marginBottom: '0.5rem',
                    borderBottom: '1px solid #e2e8f0',
                    paddingBottom: '0.25rem',
                  }}
                >
                  Courses for {selectedAcademicYear}
                </h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {TRANSCRIPT_TERMS.every(
                    ({ key }) => !transcriptData.transcript?.[key]?.length
                  ) ? (
                    <div style={{ color: '#64748b' }}>No course records found for this academic year.</div>
                  ) : (
                    TRANSCRIPT_TERMS.map(({ key, label }) => {
                      const courses = transcriptData.transcript?.[key] || [];
                      if (courses.length === 0) return null;

                      return (
                        <section key={key}>
                          <h5 style={{ margin: '0.75rem 0 0.5rem', color: '#334155' }}>{label}</h5>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                            {courses.map((course, idx) => (
                              <div
                                key={`${course.courseCode}-${idx}`}
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  padding: '0.5rem 0.75rem',
                                  border: '1px solid #e2e8f0',
                                  borderRadius: '4px',
                                }}
                              >
                                <div>
                                  <strong>{course.courseCode} - {course.courseName}</strong>
                                  <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                                    Credit Hours: {course.creditHours} | Semester: {course.semester}
                                  </div>
                                </div>
                                <span
                                  style={{
                                    alignSelf: 'center',
                                    padding: '0.2rem 0.5rem',
                                    backgroundColor: '#e0f2fe',
                                    color: '#0369a1',
                                    borderRadius: '4px',
                                    fontWeight: 'bold',
                                    fontSize: '0.85rem',
                                  }}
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
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 1000,
          }}
          onClick={() => setActivePrefStudentId(null)}
        >
          <div
            style={{
              backgroundColor: '#fff',
              borderRadius: '8px',
              padding: '1.5rem',
              width: '90%',
              maxWidth: '650px',
              maxHeight: '85vh',
              overflowY: 'auto',
              boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '1rem',
                borderBottom: '1px solid #e2e8f0',
                paddingBottom: '0.5rem',
              }}
            >
              <h3 style={{ margin: 0, color: '#1e3a8a' }}>SCHEDULING PREFERENCES</h3>
              <button
                type="button"
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#64748b' }}
                onClick={() => setActivePrefStudentId(null)}
              >
                ✕
              </button>
            </div>

            {preferenceLoading && <div style={{ textAlign: 'center', padding: '1rem', color: '#64748b' }}>Loading preferences...</div>}
            {preferenceError && <div style={{ color: '#ef4444', textAlign: 'center', padding: '1rem' }}>{preferenceError}</div>}

            {preferenceData && !preferenceLoading && (
              <div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '0.75rem',
                    backgroundColor: '#f8fafc',
                    padding: '1rem',
                    borderRadius: '6px',
                    marginBottom: '1rem',
                  }}
                >
                  <div>
                    <span style={{ fontSize: '0.8rem', color: '#64748b', display: 'block' }}>Student</span>
                    <strong>{preferenceData.studentDetails.studentName}</strong>
                  </div>
                  <div>
                    <span style={{ fontSize: '0.8rem', color: '#64748b', display: 'block' }}>ID / Major</span>
                    <strong>
                      {preferenceData.studentDetails.studentId} ({preferenceData.studentDetails.major})
                    </strong>
                  </div>
                  <div>
                    <span style={{ fontSize: '0.8rem', color: '#64748b', display: 'block' }}>Advisor</span>
                    <strong>{preferenceData.studentDetails.advisor}</strong>
                  </div>
                  <div>
                    <span style={{ fontSize: '0.8rem', color: '#64748b', display: 'block' }}>Submission Status</span>
                    <strong>{preferenceData.hasSubmittedPreferences ? 'SUBMITTED' : 'NOT SUBMITTED'}</strong>
                  </div>
                  <div>
                    <span style={{ fontSize: '0.8rem', color: '#64748b', display: 'block' }}>Last Updated</span>
                    <strong>
                      {preferenceData.lastUpdated
                        ? new Date(preferenceData.lastUpdated).toLocaleString()
                        : 'N/A'}
                    </strong>
                  </div>
                </div>

                {!preferenceData.hasSubmittedPreferences ? (
                  <div style={{ backgroundColor: '#fffbe3', color: '#856404', padding: '1rem', borderRadius: '6px', marginBottom: '1rem' }}>
                    <p style={{ margin: 0 }}>
                      No scheduling preferences submitted by this student. Schedule can be created/updated using standard academic rules.
                    </p>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1rem' }}>
                    <div>
                      <strong style={{ display: 'block', fontSize: '0.85rem', color: '#334155' }}>Preferred Days Off:</strong>
                      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.25rem' }}>
                        {preferenceData.preferences.preferredDaysOff.length > 0 ? (
                          preferenceData.preferences.preferredDaysOff.map((day, idx) => (
                            <span key={idx} style={{ padding: '0.2rem 0.5rem', background: '#e2e8f0', borderRadius: '4px', fontSize: '0.8rem' }}>
                              {day}
                            </span>
                          ))
                        ) : (
                          <span style={{ color: '#64748b', fontSize: '0.85rem' }}>None specified</span>
                        )}
                      </div>
                    </div>
                    <div>
                      <strong style={{ display: 'block', fontSize: '0.85rem', color: '#334155' }}>Preferred Time Slots:</strong>
                      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.25rem' }}>
                        {preferenceData.preferences.preferredTimeSlots.length > 0 ? (
                          [...new Set(preferenceData.preferences.preferredTimeSlots.map(formatPreferredSlotLabel).filter(Boolean))].map((slot, idx) => (
                            <span key={idx} style={{ padding: '0.2rem 0.5rem', background: '#e2e8f0', borderRadius: '4px', fontSize: '0.8rem' }}>
                              {slot}
                            </span>
                          ))
                        ) : (
                          <span style={{ color: '#64748b', fontSize: '0.85rem' }}>None specified</span>
                        )}
                      </div>
                    </div>
                    <div>
                      <strong style={{ display: 'block', fontSize: '0.85rem', color: '#334155' }}>Priority Order:</strong>
                      <ol style={{ margin: '0.25rem 0 0 1.2rem', padding: 0, fontSize: '0.85rem' }}>
                        {preferenceData.preferences.priorityOrder.map((p, idx) => (
                          <li key={idx}>{p}</li>
                        ))}
                      </ol>
                    </div>
                    {preferenceData.preferences.notes && (
                      <div>
                        <strong style={{ display: 'block', fontSize: '0.85rem', color: '#334155' }}>Notes:</strong>
                        <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: '#475569' }}>
                          {preferenceData.preferences.notes}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                <div style={{ marginTop: '1.5rem' }}>
                  <button
                    type="button"
                    onClick={() => handleNavigateToScheduleBuilder(preferenceData.studentDetails.studentId)}
                    style={{
                      width: '100%',
                      padding: '0.75rem',
                      borderRadius: '6px',
                      background: '#FFCB05',
                      color: '#000',
                      border: 'none',
                      fontWeight: 'bold',
                      cursor: 'pointer',
                      fontSize: '0.9rem',
                    }}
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
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 1000,
          }}
          onClick={() => setActiveMandatoryStudentId(null)}
        >
          <div
            style={{
              backgroundColor: '#fff',
              borderRadius: '8px',
              padding: '1.5rem',
              width: '90%',
              maxWidth: '650px',
              maxHeight: '85vh',
              overflowY: 'auto',
              boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '1rem',
                borderBottom: '1px solid #e2e8f0',
                paddingBottom: '0.5rem',
              }}
            >
              <h3 style={{ margin: 0, color: '#1e3a8a' }}>MANDATORY COURSE CANDIDATES</h3>
              <button
                type="button"
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#64748b' }}
                onClick={() => setActiveMandatoryStudentId(null)}
              >
                ✕
              </button>
            </div>

            {mandatoryLoading && <div style={{ textAlign: 'center', padding: '1rem', color: '#64748b' }}>Loading mandatory candidates...</div>}
            {mandatoryError && <div style={{ color: '#ef4444', textAlign: 'center', padding: '1rem' }}>{mandatoryError}</div>}

            {mandatoryData && !mandatoryLoading && (
              <div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '0.75rem',
                    backgroundColor: '#f8fafc',
                    padding: '1rem',
                    borderRadius: '6px',
                    marginBottom: '1rem',
                  }}
                >
                  <div>
                    <span style={{ fontSize: '0.8rem', color: '#64748b', display: 'block' }}>Student</span>
                    <strong>{mandatoryData.studentDetails.studentName}</strong>
                  </div>
                  <div>
                    <span style={{ fontSize: '0.8rem', color: '#64748b', display: 'block' }}>ID / Major</span>
                    <strong>
                      {mandatoryData.studentDetails.studentId} ({mandatoryData.studentDetails.major})
                    </strong>
                  </div>
                  <div>
                    <span style={{ fontSize: '0.8rem', color: '#64748b', display: 'block' }}>Failed Candidates</span>
                    <strong>{mandatoryData.summary.totalFailedCandidates}</strong>
                  </div>
                  <div>
                    <span style={{ fontSize: '0.8rem', color: '#64748b', display: 'block' }}>Unattended Candidates</span>
                    <strong>{mandatoryData.summary.totalUnattendedCandidates}</strong>
                  </div>
                </div>

                {/* Navigation Tabs */}
                <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
                  <button
                    type="button"
                    onClick={() => setActiveMandatoryTab('failed')}
                    style={{
                      padding: '0.4rem 0.8rem',
                      borderRadius: '4px',
                      border: '1px solid #cbd5e1',
                      background: activeMandatoryTab === 'failed' ? '#1e3a8a' : '#f1f5f9',
                      color: activeMandatoryTab === 'failed' ? '#fff' : '#334155',
                      cursor: 'pointer',
                      fontSize: '0.85rem',
                      fontWeight: '500',
                    }}
                  >
                    Failed Courses ({mandatoryData.mandatoryCandidates.failedCourses.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveMandatoryTab('unattended')}
                    style={{
                      padding: '0.4rem 0.8rem',
                      borderRadius: '4px',
                      border: '1px solid #cbd5e1',
                      background: activeMandatoryTab === 'unattended' ? '#1e3a8a' : '#f1f5f9',
                      color: activeMandatoryTab === 'unattended' ? '#fff' : '#334155',
                      cursor: 'pointer',
                      fontSize: '0.85rem',
                      fontWeight: '500',
                    }}
                  >
                    Unattended Courses ({mandatoryData.mandatoryCandidates.unattendedCourses.length})
                  </button>
                </div>

                {/* Course List */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1rem' }}>
                  {activeMandatoryTab === 'failed' &&
                    (mandatoryData.mandatoryCandidates.failedCourses.length === 0 ? (
                      <div style={{ color: '#64748b' }}>No failed course candidates.</div>
                    ) : (
                      mandatoryData.mandatoryCandidates.failedCourses.map((c, i) => (
                        <div
                          key={i}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            padding: '0.5rem 0.75rem',
                            border: '1px solid #e2e8f0',
                            borderRadius: '4px',
                          }}
                        >
                          <div>
                            <strong>
                              {c.courseCode} - {c.courseName}
                            </strong>
                            <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                              Semester Failed: {c.failedSemester} | Credit Hours: {c.creditHours}
                            </div>
                            <small style={{ color: '#dc2626', display: 'block', marginTop: '0.2rem' }}>{c.reason}</small>
                          </div>
                          <span
                            style={{
                              alignSelf: 'center',
                              padding: '0.2rem 0.5rem',
                              backgroundColor: '#fee2e2',
                              color: '#991b1b',
                              borderRadius: '4px',
                              fontWeight: 'bold',
                              fontSize: '0.85rem',
                            }}
                          >
                            {c.grade}
                          </span>
                        </div>
                      ))
                    ))}

                  {activeMandatoryTab === 'unattended' &&
                    (mandatoryData.mandatoryCandidates.unattendedCourses.length === 0 ? (
                      <div style={{ color: '#64748b' }}>No unattended core courses.</div>
                    ) : (
                      mandatoryData.mandatoryCandidates.unattendedCourses.map((c, i) => (
                        <div
                          key={i}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            padding: '0.5rem 0.75rem',
                            border: '1px solid #e2e8f0',
                            borderRadius: '4px',
                          }}
                        >
                          <div>
                            <strong>
                              {c.courseCode} - {c.courseName}
                            </strong>
                            <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                              Hours: {c.creditHours} | Recommended Semesters: {c.recommendedSemesters.join(', ') || 'N/A'}
                            </div>
                            <small style={{ color: '#d97706', display: 'block', marginTop: '0.2rem' }}>{c.reason}</small>
                          </div>
                          <span
                            style={{
                              alignSelf: 'center',
                              padding: '0.2rem 0.5rem',
                              backgroundColor: '#fe2e2',
                              color: '#991b1b',
                              borderRadius: '4px',
                              fontWeight: 'bold',
                              fontSize: '0.75rem',
                            }}
                          >
                            UNATTENDED
                          </span>
                        </div>
                      ))
                    ))}
                </div>

                <div style={{ marginTop: '1.5rem' }}>
                  <button
                    type="button"
                    onClick={() => handleNavigateToScheduleBuilder(mandatoryData.studentDetails.studentId)}
                    style={{
                      width: '100%',
                      padding: '0.75rem',
                      borderRadius: '6px',
                      background: '#FFCB05',
                      color: '#000',
                      border: 'none',
                      fontWeight: 'bold',
                      cursor: 'pointer',
                      fontSize: '0.9rem',
                    }}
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