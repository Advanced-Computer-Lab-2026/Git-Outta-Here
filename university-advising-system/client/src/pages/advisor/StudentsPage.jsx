import React, { useState, useEffect, useCallback, useRef } from 'react';
import { getAuthToken } from '../../services/authStorage';
import { useNavigate } from 'react-router-dom';
import { studentService } from '../../services/studentService';
import '../../components/common/ExtraHours/extraHours.css';

const AdvisingStudentsList = () => {
  const navigate = useNavigate();

  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Search & Filter states (using arrays for multi-select sections)
  const [searchQuery, setSearchQuery] = useState('');
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [openMenuStudentId, setOpenMenuStudentId] = useState(null);
  const menuRef = useRef(null);

  const [filterParams, setFilterParams] = useState({
    advisor: '',
    major: [],
    advisingReason: [],
    scheduleStatus: [],
    pendingRequestType: []
  });

  const [modalFilters, setModalFilters] = useState({
    advisor: '',
    major: [],
    advisingReason: [],
    scheduleStatus: [],
    pendingRequestType: []
  });

  const fetchAllStudents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = getAuthToken();
      const response = await fetch('/api/advisors/advising-students', {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || 'Failed to fetch advising students');
      }
      console.log('advisor list item keys:', result.data?.[0] ? Object.keys(result.data[0]) : 'EMPTY');
      console.log('advisor list item:', result.data?.[0]);
      console.log('students',result.data);

      setStudents(result.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const executeFilterRequest = async (currentFilters) => {
    setLoading(true);
    setError(null);
    try {
      const token = getAuthToken();
      const queryParams = new URLSearchParams();
      if (currentFilters.advisor) queryParams.append('advisor', currentFilters.advisor);
      if (currentFilters.major?.length > 0) queryParams.append('major', currentFilters.major.join(','));
      if (currentFilters.advisingReason?.length > 0) queryParams.append('advisingReason', currentFilters.advisingReason.join(','));
      if (currentFilters.scheduleStatus?.length > 0) queryParams.append('scheduleStatus', currentFilters.scheduleStatus.join(','));
      if (currentFilters.pendingRequestType?.length > 0) queryParams.append('pendingRequestType', currentFilters.pendingRequestType.join(','));

      const response = await fetch(`/api/advisors/advising-students/filter?${queryParams.toString()}`, {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || 'Failed to filter advising students');
      
      let dataList = result.data || [];

      // Client-side Union (OR) Filter Fallback to ensure any/all selected filters show up
      const hasAnyMultiFilter = 
        currentFilters.major.length > 0 || 
        currentFilters.advisingReason.length > 0 || 
        currentFilters.scheduleStatus.length > 0 || 
        currentFilters.pendingRequestType.length > 0;

      if (hasAnyMultiFilter) {
        dataList = dataList.filter(st => {
          const matchMajor = currentFilters.major.length === 0 || currentFilters.major.includes(st.major);
          const matchReason = currentFilters.advisingReason.length === 0 || currentFilters.advisingReason.includes(st.advisingReason);
          const matchStatus = currentFilters.scheduleStatus.length === 0 || currentFilters.scheduleStatus.includes(st.workflow || st.scheduleStatus);
          const matchReq = currentFilters.pendingRequestType.length === 0 || currentFilters.pendingRequestType.includes(st.pendingRequestType);

          return matchMajor || matchReason || matchStatus || matchReq;
        });
      }

      setStudents(dataList);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSearchSubmit = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      fetchAllStudents();
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const token = getAuthToken();
      const response = await fetch(
        `/api/advisors/advising-students/search?query=${encodeURIComponent(searchQuery.trim())}`,
        {
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          }
        }
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || 'Failed to search advising students');
      setStudents(result.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleToolbarAdvisorChange = (e) => {
    const newAdvisor = e.target.value;
    const updated = { ...filterParams, advisor: newAdvisor };
    setFilterParams(updated);
    setModalFilters(updated);
    executeFilterRequest(updated);
  };

  const toggleMultiSelect = (list, setList, item) => {
    if (list.includes(item)) {
      setList(list.filter((i) => i !== item));
    } else {
      setList([...list, item]);
    }
  };

  const handleApplyModalFilters = () => {
    setFilterParams(modalFilters);
    setIsFilterModalOpen(false);
    executeFilterRequest(modalFilters);
  };

  const handleResetAll = () => {
    const emptyFilters = { advisor: '', major: [], advisingReason: [], scheduleStatus: [], pendingRequestType: [] };
    setSearchQuery('');
    setFilterParams(emptyFilters);
    setModalFilters(emptyFilters);
    fetchAllStudents();
  };

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setOpenMenuStudentId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    fetchAllStudents();
  }, [fetchAllStudents]);

  const activeFiltersCount = 
    (filterParams.advisor ? 1 : 0) + 
    filterParams.major.length + 
    filterParams.advisingReason.length + 
    filterParams.scheduleStatus.length + 
    filterParams.pendingRequestType.length;

  return (
    <div className="extra-hours-container">
      <div className="extra-hours-header">
        <div>
          <h2>Assigned Advisee Roster</h2>
          <p>Review student records. Select actions from the row menu to view profiles, academic records, or manage schedules.</p>
        </div>
      </div>

      <form onSubmit={handleSearchSubmit} className="extra-hours-toolbar">
        <div className="search-input-group">
          <input
            type="text"
            placeholder="Search by student ID, name, or email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <button type="submit" className="btn-secondary">Search</button>
        </div>

        <div className="filter-group" style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          {/* Advisor Assignment Option placed beside the All Filters button */}
          <select
            className="filter-select"
            value={filterParams.advisor}
            onChange={handleToolbarAdvisorChange}
            style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid var(--admin-border)', background: 'var(--admin-surface)', fontSize: '13px' }}
          >
            <option value="">All Advisors</option>
            <option value="me">Assigned to Me</option>
          </select>

          <button
            type="button"
            className="btn-secondary all-filters-btn"
            onClick={() => { setModalFilters({ ...filterParams }); setIsFilterModalOpen(true); }}
          >
            All Filters {activeFiltersCount > 0 && <span className="filter-badge-count">{activeFiltersCount}</span>}
          </button>
        </div>
      </form>

      {/* Active Filter Chips Bar */}
      {(searchQuery || activeFiltersCount > 0) && (
        <div className="active-filters-bar">
          <span className="active-filters-label">Active Filters:</span>
          {searchQuery && (
            <span className="filter-chip">
              Search: {searchQuery}
              <button type="button" onClick={() => { setSearchQuery(''); fetchAllStudents(); }}>×</button>
            </span>
          )}
          {filterParams.advisor && (
            <span className="filter-chip">
              Advisor: {filterParams.advisor === 'me' ? 'Assigned to Me' : filterParams.advisor}
              <button type="button" onClick={() => {
                const updated = { ...filterParams, advisor: '' };
                setFilterParams(updated);
                setModalFilters(updated);
                executeFilterRequest(updated);
              }}>×</button>
            </span>
          )}
          {filterParams.major.map((m) => (
            <span key={m} className="filter-chip">
              Major: {m}
              <button type="button" onClick={() => {
                const updated = { ...filterParams, major: filterParams.major.filter(item => item !== m) };
                setFilterParams(updated);
                setModalFilters(updated);
                executeFilterRequest(updated);
              }}>×</button>
            </span>
          ))}
          {filterParams.advisingReason.map((reason) => (
            <span key={reason} className="filter-chip">
              Reason: {reason}
              <button type="button" onClick={() => {
                const updated = { ...filterParams, advisingReason: filterParams.advisingReason.filter(r => r !== reason) };
                setFilterParams(updated);
                setModalFilters(updated);
                executeFilterRequest(updated);
              }}>×</button>
            </span>
          ))}
          {filterParams.scheduleStatus.map((stat) => (
            <span key={stat} className="filter-chip">
              Status: {stat}
              <button type="button" onClick={() => {
                const updated = { ...filterParams, scheduleStatus: filterParams.scheduleStatus.filter(s => s !== stat) };
                setFilterParams(updated);
                setModalFilters(updated);
                executeFilterRequest(updated);
              }}>×</button>
            </span>
          ))}
          {filterParams.pendingRequestType.map((req) => (
            <span key={req} className="filter-chip">
              Request: {req}
              <button type="button" onClick={() => {
                const updated = { ...filterParams, pendingRequestType: filterParams.pendingRequestType.filter(r => r !== req) };
                setFilterParams(updated);
                setModalFilters(updated);
                executeFilterRequest(updated);
              }}>×</button>
            </span>
          ))}
          <button type="button" className="clear-all-filters" onClick={handleResetAll}>
            Clear All
          </button>
        </div>
      )}

      {error && <div className="admin-alert-error">{error}</div>}

      <div className="admin-table-wrapper">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Student</th>
              <th>Advisor</th>
              <th>Workflow Status</th>
              <th>Blocking Step</th>
              <th>Last Updated</th>
              <th className="text-right" style={{ width: '90px' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="6" className="text-center">Loading students...</td></tr>
            ) : students.length === 0 ? (
              <tr><td colSpan="6" className="text-center">No advising students found.</td></tr>
            ) : (
              students.map((student, index) => {
                const sName = student.studentName || 'N/A';
                const sEmail = student.gucEmail || 'N/A';
                const sId = student.studentID || index;
                const isMenuOpen = openMenuStudentId === sId;

                return (
                  <tr key={sId}>
                    <td onClick={() => navigate(`/advisor/students/${sId}?tab=overview`)} style={{ cursor: 'pointer' }}>
                      <strong>{sName}</strong>
                      <span className="sub-text">{sEmail} • ID: {sId}</span>
                    </td>
                    <td onClick={() => navigate(`/advisor/students/${sId}?tab=overview`)} style={{ cursor: 'pointer' }}>
                      {student.advisor || 'Unassigned'}
                    </td>
                    <td onClick={() => navigate(`/advisor/students/${sId}?tab=overview`)} style={{ cursor: 'pointer' }}>
                      <span className="status-badge status-submitted">{student.workflow || 'N/A'}</span>
                    </td>
                    <td onClick={() => navigate(`/advisor/students/${sId}?tab=overview`)} style={{ cursor: 'pointer' }}>
                      {student.blocking || 'None'}
                    </td>
                    <td onClick={() => navigate(`/advisor/students/${sId}?tab=overview`)} style={{ cursor: 'pointer' }}>
                      {student.lastUpdate ? new Date(student.lastUpdate).toLocaleDateString() : 'N/A'}
                    </td>
                    <td className="text-right" style={{ position: 'relative' }}>
                      <div className="kebab-menu-wrapper" ref={isMenuOpen ? menuRef : null}>
                        <button
                          type="button"
                          className="kebab-trigger-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMenuStudentId(isMenuOpen ? null : sId);
                          }}
                          title="Actions"
                        >
                          ⋮
                        </button>

                        {isMenuOpen && (
                          <div className="kebab-dropdown-panel">
                            <button
                              type="button"
                              className="kebab-dropdown-item"
                              onClick={() => navigate(`/advisor/students/${sId}?tab=overview`)}
                            >
                              View Profile
                            </button>
                            <button
                              type="button"
                              className="kebab-dropdown-item"
                              onClick={() => navigate(`/advisor/students/${sId}?tab=academic`)}
                            >
                              Academic Records
                            </button>
                            <button
                              type="button"
                              className="kebab-dropdown-item"
                              onClick={() => navigate(`/advisor/students/${sId}?tab=advising`)}
                            >
                              Preferences & Candidates
                            </button>
                            <div className="kebab-dropdown-divider"></div>
                            <button
                              type="button"
                              className="kebab-dropdown-item"
                              style={{ color: 'var(--admin-ink)', fontWeight: '600' }}
                              onClick={() => navigate(`/advisor/schedule-builder?studentId=${encodeURIComponent(sId)}`)}
                            >
                              Schedule Builder
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* All Filters Modal - Adjusted layout with grid columns to fit everything without vertical scrolling */}
      {isFilterModalOpen && (
        <div className="admin-modal-backdrop" onClick={() => setIsFilterModalOpen(false)}>
          <div className="admin-modal-card filter-popup-card" style={{ width: '680px', maxWidth: '95vw', padding: '16px 20px' }} onClick={(e) => e.stopPropagation()}>
            <div className="filter-modal-header" style={{ marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '16px' }}>Filter Advisee Roster</h3>
              <button type="button" className="close-modal-x" onClick={() => setIsFilterModalOpen(false)}>×</button>
            </div>

            <div className="filter-checklist-container" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px 16px', maxHeight: 'none', overflowY: 'visible', padding: 0 }}>
              {/* Major Section */}
              <div className="filter-section-block" style={{ margin: 0 }}>
                <span className="filter-section-heading" style={{ fontSize: '12px', marginBottom: '6px', display: 'block' }}>Major (Select any)</span>
                <div className="filter-checkbox-list" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {['CS', 'DMET'].map((maj) => (
                    <label key={maj} className="filter-checkbox-item" style={{ fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <input
                        type="checkbox"
                        checked={modalFilters.major.includes(maj)}
                        onChange={() => toggleMultiSelect(modalFilters.major, (newArr) => setModalFilters({ ...modalFilters, major: newArr }), maj)}
                      />
                      <span>{maj}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Advising Reason Section */}
              <div className="filter-section-block" style={{ margin: 0 }}>
                <span className="filter-section-heading" style={{ fontSize: '12px', marginBottom: '6px', display: 'block' }}>Advising Reason (Select any)</span>
                <div className="filter-checkbox-list" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {['PROBATION', 'LOW_GPA', 'FAILED_COURSES', 'REGULAR'].map((reason) => (
                    <label key={reason} className="filter-checkbox-item" style={{ fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <input
                        type="checkbox"
                        checked={modalFilters.advisingReason.includes(reason)}
                        onChange={() => toggleMultiSelect(modalFilters.advisingReason, (newArr) => setModalFilters({ ...modalFilters, advisingReason: newArr }), reason)}
                      />
                      <span>{reason}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Schedule Workflow Status Section */}
              <div className="filter-section-block" style={{ margin: 0 }}>
                <span className="filter-section-heading" style={{ fontSize: '12px', marginBottom: '6px', display: 'block' }}>Schedule Workflow Status (Select any)</span>
                <div className="filter-checkbox-list" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {['Processed', 'Ready for Student Review', 'SCHEDULE ASSIGNED', 'COMPLETED', 'DRAFT'].map((stat) => (
                    <label key={stat} className="filter-checkbox-item" style={{ fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <input
                        type="checkbox"
                        checked={modalFilters.scheduleStatus.includes(stat)}
                        onChange={() => toggleMultiSelect(modalFilters.scheduleStatus, (newArr) => setModalFilters({ ...modalFilters, scheduleStatus: newArr }), stat)}
                      />
                      <span>{stat}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Pending Request Type Section */}
              <div className="filter-section-block" style={{ margin: 0 }}>
                <span className="filter-section-heading" style={{ fontSize: '12px', marginBottom: '6px', display: 'block' }}>Pending Request Type (Select any)</span>
                <div className="filter-checkbox-list" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {['SWAP', 'SLOT_CHANGE', 'EXTRA_HOURS'].map((reqType) => (
                    <label key={reqType} className="filter-checkbox-item" style={{ fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <input
                        type="checkbox"
                        checked={modalFilters.pendingRequestType.includes(reqType)}
                        onChange={() => toggleMultiSelect(modalFilters.pendingRequestType, (newArr) => setModalFilters({ ...modalFilters, pendingRequestType: newArr }), reqType)}
                      />
                      <span>{reqType}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="admin-modal-actions" style={{ marginTop: '16px', paddingTop: '10px', borderTop: '1px solid var(--admin-border)' }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setModalFilters({ advisor: modalFilters.advisor, major: [], advisingReason: [], scheduleStatus: [], pendingRequestType: [] })}
              >
                Clear All
              </button>
              <button type="button" className="btn-primary" onClick={handleApplyModalFilters}>
                Apply Filters
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdvisingStudentsList;