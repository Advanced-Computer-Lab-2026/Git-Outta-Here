import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { studentService } from '../../../services/studentService';
import Table from '../Table/Table';
import SearchBar from '../SearchBar/SearchBar';
import Filter from '../Filter/Filter';
import FilterDrawer, { FilterTrigger } from '../../common/FilterDrawer/FilterDrawer';
import StatusBadge from '../StatusBadge/StatusBadge';
import { useSessionState } from '../../../hooks/useSessionState';
import {
  formatAcademicStanding,
  formatStudentType,
} from '../../../utils/formatUtils';
import '../../../pages/administrator/adminStudents.css';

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
  'Schedule Assigned',
  'Not Started',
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

// Advisors and coordinators only work with active accounts: a deactivated student or advisor is not listed for
// them. The administrator, who activates and deactivates accounts, still sees every student and can filter by
// Account status.
const isInactiveAccount = (status) => String(status || '').toUpperCase() === 'INACTIVE';

export default function StudentManagement({ role }) {
  const showsInactiveAccounts = role === 'administrator';
  const navigate = useNavigate();

  // A link can open the list already filtered, e.g. ?studentType=ADVISING&workflowStatus=Not%20Started
  // (used by the coordinator dashboard's status rows)
  const [searchParams] = useSearchParams();
  const [linkFilters] = useState(() => {
    const type = searchParams.get('studentType');
    const statuses = searchParams.getAll('workflowStatus').filter(Boolean);
    return {
      ...INITIAL_FILTERS,
      studentType: type === 'NORMAL' || type === 'ADVISING' ? type : '',
      workflowStatus: statuses,
    };
  });

  const [students, setStudents] = useState([]);
  const [advisors, setAdvisors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');
  // Search and applied filters are kept for this tab, so opening a student and coming back shows the same list.
  // A link with ?studentType= / ?workflowStatus= overrides the saved filters.
  const [searchQuery, setSearchQuery] = useSessionState(`students:${role}:search`, '');
  const [filters, setFilters] = useSessionState(
    `students:${role}:filters`,
    INITIAL_FILTERS,
    hasActiveServerFilters(linkFilters) ? linkFilters : undefined
  );
  const [modalFilters, setModalFilters] = useState(() =>
    OPTIONAL_FILTER_KEYS.reduce((acc, key) => ({ ...acc, [key]: [...(filters[key] || [])] }), {})
  );
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const [observedOptions, setObservedOptions] = useState({
    workflowStatus: [],
    blockingStep: [],
  });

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
        // Starts from the saved filters, if any.
        const [, advisorData] = await Promise.all([
          loadStudents(filters),
          studentService.getAllAdvisors(),
        ]);
        setAdvisors(advisorData || []);
      } catch (err) {
        console.error('Error initializing data:', err);
      }
    };
    initData();
  }, [loadStudents]); // eslint-disable-line react-hooks/exhaustive-deps -- load once with the saved filters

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

  const columns = [
    { key: 'fullName', title: 'Full Name'},
    { key: 'gucEmail', title: 'Email' },
    { key: 'studentId', title: 'Student ID' },
    { key: 'studentType', title: 'Student Type', render: (val) => formatStudentType(val) },
    { key: 'major', title: 'Major' },
    { key: 'currentSemester', title: 'Current Semester' },
    { key: 'advisor', title: 'Assigned Advisor', render: (val) => val || 'Not Assigned' },
    { key: 'workflowStatus', title: 'Workflow Status', render: (val) => (val ? <StatusBadge status={val}/> : '—') },
    { key: 'blockingStep', title: 'Blocking Step' },
    { key: 'academicStanding', title: 'Academic Standing', render: (val) => formatAcademicStanding(val) },
    { key: 'updatedAt', title: 'Last Update', render: (val) => (val ? new Date(val).toLocaleDateString() : 'N/A') },
  ];

  const visibleStudents = useMemo(() => {
    const listed = showsInactiveAccounts
      ? students
      : students.filter((student) => !isInactiveAccount(student.accountStatus));
    if (!searchQuery.trim()) return listed;
    const query = searchQuery.trim().toLowerCase();
    return listed.filter((student) =>
      [student.fullName, student.gucEmail, student.studentId]
        .some((value) => String(value || '').toLowerCase().includes(query))
    );
  }, [searchQuery, students, showsInactiveAccounts]);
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
        options: advisors
          .filter((advisor) => showsInactiveAccounts || !isInactiveAccount(advisor.user?.status))
          .map((advisor) => ({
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
      // Only the administrator sees deactivated students, so only they get the Account filter.
      ...(showsInactiveAccounts ? [{
        key: 'accountStatus',
        label: 'Account',
        options: [
          { label: 'Active', value: 'ACTIVE' },
          { label: 'Inactive', value: 'INACTIVE' },
        ],
      }] : []),
    ];
  }, [advisors, observedOptions, showsInactiveAccounts]);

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

    </div>
  );
}