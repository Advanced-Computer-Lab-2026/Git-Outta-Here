import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { getAuthToken } from '../../services/authStorage';
import SearchBar from '../../components/common/SearchBar/SearchBar';
import Filter from '../../components/common/Filter/Filter';
import FilterDrawer, { FilterTrigger } from '../../components/common/FilterDrawer/FilterDrawer';
import Table from '../../components/common/Table/Table';
import { useSessionState } from '../../hooks/useSessionState';
import '../administrator/adminStudents.css';

const ADVISING_REASONS = ['PROBATION', 'LOW_GPA', 'FAILED_COURSES', 'REGULAR'];
const SCHEDULE_STATUSES = ['Not Started', 'DRAFT', 'Ready for Student Review', 'SCHEDULE ASSIGNED', 'Processed', 'COMPLETED'];
const PENDING_REQUEST_OPTIONS = ['None', 'Available'];

const initialModalFilters = {
  advisingReason: [],
  scheduleStatus: [],
  pendingRequest: [],
  academicStanding: [],
};

function formatFilterLabel(value) {
  if (value == null || value === '') return value;
  const normalized = String(value).replace(/_/g, ' ').toLowerCase();
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

function getStudentId(student) {
  return student.studentID || student.studentId || student.id || '';
}

export default function AdvisorStudentsPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // "View all" from the advisor profile passes ?advisor=<id>; a plain sidebar visit has no parameter.
  const advisorParam = searchParams.get('advisor') || '';

  const [students, setStudents] = useState([]);
  const [advisors, setAdvisors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Search and applied filters are kept for this tab, so opening a student and coming back shows the same list.
  const [searchQuery, setSearchQuery] = useSessionState('students:advisor:search', '');
  const [filters, setFilters] = useSessionState('students:advisor:filters', { major: '', advisor: '' });
  const [modalFilters, setModalFilters] = useSessionState('students:advisor:drawer', initialModalFilters);
  const [draftModalFilters, setDraftModalFilters] = useState(modalFilters);
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);

  const fetchJson = async (path) => {
    const token = getAuthToken();
    const response = await fetch(path, {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(result.message || `Failed request: ${path}`);
    }
    return result.data || [];
  };

  const normalizeAdvisorList = (list) =>
    (Array.isArray(list) ? list : [])
      .map((a) => {
        const name = a.user?.fullName || a.fullName || a.name || '';
        const id = String(a._id || a.id || '');
        return name && id ? { id, name } : null;
      })
      .filter(Boolean);

  const normalizeStudents = useCallback((list) => {
    return (Array.isArray(list) ? list : []).map((s) => {
      const id = getStudentId(s);
      return {
        ...s,
        _rowId: id || String(s._id || Math.random()),
        studentID: id,
        fullName: s.studentName || s.fullName || s.user?.fullName || 'N/A',
        gucEmail: s.gucEmail || s.email || s.user?.email || 'N/A',
        major: s.major || '',
        advisor: s.advisor || s.assignedAdvisor?.name || s.advisorName || 'Not Assigned',
      };
    });
  }, []);

  const loadBaseData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [studentData, advisorData] = await Promise.all([
        fetchJson('/api/advisors/advising-students'),
        fetchJson('/api/advisors'),
      ]);
      setAdvisors(normalizeAdvisorList(advisorData));
      setStudents(normalizeStudents(studentData));
    } catch (err) {
      setError(err.message || 'Failed to load advising students');
      setStudents([]);
    } finally {
      setLoading(false);
    }
  }, [normalizeStudents]);

  const hasServerFilters = useMemo(
    () =>
      Boolean(filters.advisor) ||
      modalFilters.advisingReason.length > 0 ||
      modalFilters.scheduleStatus.length > 0 ||
      modalFilters.pendingRequest.length > 0,
    [filters.advisor, modalFilters]
  );

  const loadFiltered = useCallback(
    async (nextFilters, nextModal, queryOverride = searchQuery) => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams();
        if (nextFilters.advisor) params.append('advisor', nextFilters.advisor);
        if (nextModal.advisingReason.length > 0) params.append('advisingReason', nextModal.advisingReason.join(','));
        if (nextModal.scheduleStatus.length > 0) params.append('scheduleStatus', nextModal.scheduleStatus.join(','));
        if (nextModal.pendingRequest.includes('Available') && !nextModal.pendingRequest.includes('None')) {
          params.append('pendingRequestType', 'SLOT_CHANGE');
        }

        let data = [];
        if (params.toString()) {
          data = await fetchJson(`/api/advisors/advising-students/filter?${params.toString()}`);
        } else if (queryOverride.trim()) {
          data = await fetchJson(`/api/advisors/advising-students/search?query=${encodeURIComponent(queryOverride.trim())}`);
        } else {
          data = await fetchJson('/api/advisors/advising-students');
        }

        setStudents(normalizeStudents(data));
      } catch (err) {
        setError(err.message || 'Failed to load advising students');
        setStudents([]);
      } finally {
        setLoading(false);
      }
    },
    [normalizeStudents, searchQuery]
  );

  // The advisor dropdown needs its options even when the page opens already filtered from the URL.
  useEffect(() => {
    fetchJson('/api/advisors')
      .then((data) => setAdvisors(normalizeAdvisorList(data)))
      .catch(() => setAdvisors([]));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // "View all" from an advisor profile (?advisor=<id>) opens a fresh list for that advisor. Otherwise the page
  // starts from the filters saved for this tab, so coming back from a student keeps them.
  useEffect(() => {
    if (advisorParam) {
      const fresh = { major: '', advisor: advisorParam };
      setFilters(fresh);
      setModalFilters(initialModalFilters);
      setDraftModalFilters(initialModalFilters);
      setSearchQuery('');
      loadFiltered(fresh, initialModalFilters, '');
      return;
    }
    const hasSaved = Boolean(searchQuery.trim()) || Boolean(filters.advisor)
      || modalFilters.advisingReason.length > 0 || modalFilters.scheduleStatus.length > 0 || modalFilters.pendingRequest.length > 0;
    if (hasSaved) loadFiltered(filters, modalFilters, searchQuery);
    else loadBaseData();
  }, [advisorParam]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSearchSubmit = async (e) => {
    e?.preventDefault?.();
    const q = searchQuery.trim();
    if (!q && !hasServerFilters) {
      loadBaseData();
      return;
    }
    await loadFiltered(filters, modalFilters, q);
  };

  const handleMainFilterChange = async (key, value) => {
    const next = { ...filters, [key]: value };
    setFilters(next);
    if (!searchQuery.trim() && !value && modalFilters.advisingReason.length === 0 && modalFilters.scheduleStatus.length === 0 && modalFilters.pendingRequest.length === 0) {
      loadBaseData();
      return;
    }
    await loadFiltered(next, modalFilters, searchQuery);
  };

  const toggleDraftMulti = (key, value) => {
    setDraftModalFilters((prev) => {
      const list = prev[key] || [];
      return {
        ...prev,
        [key]: list.includes(value) ? list.filter((v) => v !== value) : [...list, value],
      };
    });
  };

  const applyModalFilters = async () => {
    const nextModal = {
      advisingReason: [...draftModalFilters.advisingReason],
      scheduleStatus: [...draftModalFilters.scheduleStatus],
      pendingRequest: [...draftModalFilters.pendingRequest],
      academicStanding: [...draftModalFilters.academicStanding],
    };
    setModalFilters(nextModal);
    setIsFilterPanelOpen(false);
    if (!searchQuery.trim() && !filters.advisor && nextModal.advisingReason.length === 0 && nextModal.scheduleStatus.length === 0 && nextModal.pendingRequest.length === 0) {
      loadBaseData();
      return;
    }
    await loadFiltered(filters, nextModal, searchQuery);
  };

  const clearAll = () => {
    setSearchQuery('');
    setFilters({ major: '', advisor: '' });
    setModalFilters(initialModalFilters);
    setDraftModalFilters(initialModalFilters);
    loadBaseData();
  };

  const removeSingle = async (type, value) => {
    if (type === 'search') {
      setSearchQuery('');
      await loadFiltered(filters, modalFilters, '');
      return;
    }
    if (type === 'major') {
      setFilters((prev) => ({ ...prev, major: '' }));
      return;
    }
    if (type === 'advisor') {
      const next = { ...filters, advisor: '' };
      setFilters(next);
      await loadFiltered(next, modalFilters, searchQuery);
      return;
    }
    const nextModal = { ...modalFilters, [type]: modalFilters[type].filter((v) => v !== value) };
    setModalFilters(nextModal);
    setDraftModalFilters(nextModal);
    await loadFiltered(filters, nextModal, searchQuery);
  };

  const displayedStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((s) => {
      if (filters.major && String(s.major || '').toUpperCase() !== filters.major) return false;
      if (modalFilters.academicStanding.length && !modalFilters.academicStanding.includes(s.blocking === 'PROBATION' ? 'PROBATION' : 'GOOD')) return false;
      if (!q) return true;
      return [s.studentID, s.fullName, s.gucEmail]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [students, filters.major, searchQuery, modalFilters.academicStanding]);

  const advisorOptions = useMemo(
    () => [{ label: 'All', value: '' }, ...advisors.map((a) => ({ label: a.name, value: a.id }))],
    [advisors]
  );

  const activeFilters = [
    ...(searchQuery.trim() ? [{ type: 'search', label: `Search: ${searchQuery.trim()}` }] : []),
    ...(filters.major ? [{ type: 'major', label: `Major: ${filters.major}` }] : []),
    ...(filters.advisor
      ? [{ type: 'advisor', label: `Advisor: ${advisorOptions.find((o) => o.value === filters.advisor)?.label || filters.advisor}` }]
      : []),
    ...modalFilters.advisingReason.map((v) => ({ type: 'advisingReason', value: v, label: `Advising reason: ${formatFilterLabel(v)}` })),
    ...modalFilters.scheduleStatus.map((v) => ({ type: 'scheduleStatus', value: v, label: `Schedule status: ${formatFilterLabel(v)}` })),
    ...modalFilters.pendingRequest.map((v) => ({ type: 'pendingRequest', value: v, label: `Pending request: ${formatFilterLabel(v)}` })),
    ...modalFilters.academicStanding.map((v) => ({ type: 'academicStanding', value: v, label: `Academic standing: ${v === 'GOOD' ? 'Good Academic Standing' : 'Probation'}` })),
  ];

  const advisorFilterGroups = [
    { key: 'academicStanding', label: 'Academic Standing', options: [{ label: 'Good Academic Standing', value: 'GOOD' }, { label: 'Probation', value: 'PROBATION' }] },
    {
      key: 'advisingReason',
      label: 'Advising Reason',
      options: ADVISING_REASONS.map((opt) => ({ label: formatFilterLabel(opt), value: opt })),
    },
    {
      key: 'scheduleStatus',
      label: 'Schedule Status',
      options: SCHEDULE_STATUSES.map((opt) => ({ label: formatFilterLabel(opt), value: opt })),
    },
    {
      key: 'pendingRequest',
      label: 'Pending Request',
      options: PENDING_REQUEST_OPTIONS.map((opt) => ({ label: formatFilterLabel(opt), value: opt })),
    },
  ];

  // The sidebar's Apply button stays disabled until the draft differs from the applied filters.
  const advisorFiltersDirty = ['advisingReason', 'scheduleStatus', 'pendingRequest', 'academicStanding'].some(
    (key) =>
      JSON.stringify([...draftModalFilters[key]].sort()) !==
      JSON.stringify([...modalFilters[key]].sort())
  );

  // Closing without applying discards the draft and goes back to the applied filters.
  const closeFilterPanel = () => {
    setIsFilterPanelOpen(false);
    setDraftModalFilters({
      advisingReason: [...modalFilters.advisingReason],
      scheduleStatus: [...modalFilters.scheduleStatus],
      pendingRequest: [...modalFilters.pendingRequest],
      academicStanding: [...modalFilters.academicStanding],
    });
  };

  const advisorFilterCount =
    modalFilters.advisingReason.length +
    modalFilters.scheduleStatus.length +
    modalFilters.pendingRequest.length + modalFilters.academicStanding.length;

  const columns = [
    { key: 'fullName', title: 'Full Name', render: (val) => val || 'N/A' },
    { key: 'gucEmail', title: 'Email' },
    { key: 'studentID', title: 'Student ID' },
    { key: 'major', title: 'Major', render: (val) => val || 'N/A' },
    { key: 'workflow', title: 'Workflow Status', render: (val) => val || 'Not Started' },
  ];

  return (
    <div className="admin-students">

      <form className="admin-students__filters admin-students__filters--students filter-bar" onSubmit={handleSearchSubmit}>
        <div className="admin-students__search filter-bar__field filter-bar__field--grow">
          <label htmlFor="advisor-student-search">Search Students</label>
          <SearchBar
            id="advisor-student-search"
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search ID, name, or email"
          />
        </div>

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

        <Filter
          className="admin-students__type-filter filter-bar__field filter-bar__field--fixed"
          label="Advisor"
          options={advisorOptions}
          selected={filters.advisor}
          onChange={(value) => handleMainFilterChange('advisor', value)}
        />

        <div className="admin-students__filter-actions filter-bar__actions">
          <FilterTrigger count={advisorFilterCount} onClick={() => setIsFilterPanelOpen(true)} />
        </div>
      </form>

      {activeFilters.length > 0 && (
        <div className="admin-students__active-filters active-filters">
          {activeFilters.map((f) => (
            <span key={`${f.type}-${f.value || f.label}`} className="admin-students__filter-chip active-filters__chip">
              {f.label}
              <button type="button" aria-label={`Remove ${f.label}`} onClick={() => removeSingle(f.type, f.value)}>
                ×
              </button>
            </span>
          ))}
          <button type="button" className="admin-students__clear-all-chips active-filters__clear" onClick={clearAll}>
            Clear All
          </button>
        </div>
      )}

      <FilterDrawer
        isOpen={isFilterPanelOpen}
        onClose={closeFilterPanel}
        groups={advisorFilterGroups}
        selected={draftModalFilters}
        onToggle={toggleDraftMulti}
        onApply={applyModalFilters}
        onClear={() => setDraftModalFilters(initialModalFilters)}
        canApply={advisorFiltersDirty}
      />

      {error ? (
        <div className="admin-students__error" role="alert">{error}</div>
      ) : loading ? (
        <div className="admin-students__loading">Loading students...</div>
      ) : (
        <Table
          columns={columns}
          data={displayedStudents}
          keyField="_rowId"
          className="admin-students__table"
          onRowClick={(row) => navigate(`/advisor/students/${row.studentID}?tab=overview`)}
        />
      )}
    </div>
  );
}

