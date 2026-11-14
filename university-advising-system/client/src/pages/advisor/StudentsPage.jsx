import React, { useState, useEffect, useCallback, useRef } from 'react';
import { getAuthToken } from '../../services/authStorage';
import { useNavigate } from 'react-router-dom';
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
      if (!response.ok) throw new Error(result.message || 'Failed to fetch advising students');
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

        <div className="filter-group">
          <select
            className="filter-select grad-select-control"
            value={filterParams.advisor}
            onChange={handleToolbarAdvisorChange}
            style={{ width: '170px' }}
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
              <tr>
                <td colSpan="6">
                  <div className="empty-state-box">
                    <p>No advising students found matching your criteria.</p>
                    <button type="button" className="btn-secondary" onClick={handleResetAll}>
                      Reset Filters
                    </button>
                  </div>
                </td>
              </tr>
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

      {/* All Filters Modal */}
      {isFilterModalOpen && (
        <div className="admin-modal-backdrop" onClick={() => setIsFilterModalOpen(false)}>
          <div className="admin-modal-card filter-popup-card roster-filter-card" onClick={(e) => e.stopPropagation()}>
            <div className="filter-modal-header">
              <h3>Filter Advisee Roster</h3>
              <button type="button" className="close-modal-x" onClick={() => setIsFilterModalOpen(false)}>×</button>
            </div>

            <div className="roster-filter-grid">
              <div className="filter-section-block">
                <span className="filter-section-heading">Major (Select any)</span>
                <div className="filter-checkbox-list roster-checkbox-col">
                  {['CS', 'DMET'].map((maj) => (
                    <label key={maj} className="filter-checkbox-item">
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

              <div className="filter-section-block">
                <span className="filter-section-heading">Advising Reason (Select any)</span>
                <div className="filter-checkbox-list roster-checkbox-col">
                  {['PROBATION', 'LOW_GPA', 'FAILED_COURSES', 'REGULAR'].map((reason) => (
                    <label key={reason} className="filter-checkbox-item">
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

              <div className="filter-section-block">
                <span className="filter-section-heading">Schedule Workflow Status (Select any)</span>
                <div className="filter-checkbox-list roster-checkbox-col">
                  {['Processed', 'Ready for Student Review', 'SCHEDULE ASSIGNED', 'COMPLETED', 'DRAFT'].map((stat) => (
                    <label key={stat} className="filter-checkbox-item">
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

              <div className="filter-section-block">
                <span className="filter-section-heading">Pending Request Type (Select any)</span>
                <div className="filter-checkbox-list roster-checkbox-col">
                  {['SWAP', 'SLOT_CHANGE', 'EXTRA_HOURS'].map((reqType) => (
                    <label key={reqType} className="filter-checkbox-item">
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

            <div className="admin-modal-actions roster-modal-actions">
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


// Student page with Mic search


// import React, { useState, useEffect, useCallback, useRef } from 'react';
// import { getAuthToken } from '../../services/authStorage';
// import { useNavigate } from 'react-router-dom';
// import '../../components/common/ExtraHours/extraHours.css';

// const AdvisingStudentsList = () => {
//   const navigate = useNavigate();

//   const [students, setStudents] = useState([]);
//   const [loading, setLoading] = useState(true);
//   const [error, setError] = useState(null);

//   // Search & Filter states
//   const [searchQuery, setSearchQuery] = useState('');
//   const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
//   const [openMenuStudentId, setOpenMenuStudentId] = useState(null);
//   const menuRef = useRef(null);

//   // Voice Recognition states
//   const [isListening, setIsListening] = useState(false);
//   const speechRecognitionRef = useRef(null);

//   const [filterParams, setFilterParams] = useState({
//     advisor: '',
//     major: [],
//     advisingReason: [],
//     scheduleStatus: [],
//     pendingRequestType: []
//   });

//   const [modalFilters, setModalFilters] = useState({
//     advisor: '',
//     major: [],
//     advisingReason: [],
//     scheduleStatus: [],
//     pendingRequestType: []
//   });

//   const fetchAllStudents = useCallback(async () => {
//     setLoading(true);
//     setError(null);
//     try {
//       const token = getAuthToken();
//       const response = await fetch('/api/advisors/advising-students', {
//         headers: {
//           'Content-Type': 'application/json',
//           'Authorization': `Bearer ${token}`
//         }
//       });
//       const result = await response.json();
//       if (!response.ok) throw new Error(result.message || 'Failed to fetch advising students');
//       setStudents(result.data || []);
//     } catch (err) {
//       setError(err.message);
//     } finally {
//       setLoading(false);
//     }
//   }, []);

//   const executeFilterRequest = async (currentFilters) => {
//     setLoading(true);
//     setError(null);
//     try {
//       const token = getAuthToken();
//       const queryParams = new URLSearchParams();
//       if (currentFilters.advisor) queryParams.append('advisor', currentFilters.advisor);
//       if (currentFilters.major?.length > 0) queryParams.append('major', currentFilters.major.join(','));
//       if (currentFilters.advisingReason?.length > 0) queryParams.append('advisingReason', currentFilters.advisingReason.join(','));
//       if (currentFilters.scheduleStatus?.length > 0) queryParams.append('scheduleStatus', currentFilters.scheduleStatus.join(','));
//       if (currentFilters.pendingRequestType?.length > 0) queryParams.append('pendingRequestType', currentFilters.pendingRequestType.join(','));

//       const response = await fetch(`/api/advisors/advising-students/filter?${queryParams.toString()}`, {
//         headers: {
//           'Content-Type': 'application/json',
//           'Authorization': `Bearer ${token}`
//         }
//       });
//       const result = await response.json();
//       if (!response.ok) throw new Error(result.message || 'Failed to filter advising students');
      
//       let dataList = result.data || [];

//       const hasAnyMultiFilter = 
//         currentFilters.major.length > 0 || 
//         currentFilters.advisingReason.length > 0 || 
//         currentFilters.scheduleStatus.length > 0 || 
//         currentFilters.pendingRequestType.length > 0;

//       if (hasAnyMultiFilter) {
//         dataList = dataList.filter(st => {
//           const matchMajor = currentFilters.major.length === 0 || currentFilters.major.includes(st.major);
//           const matchReason = currentFilters.advisingReason.length === 0 || currentFilters.advisingReason.includes(st.advisingReason);
//           const matchStatus = currentFilters.scheduleStatus.length === 0 || currentFilters.scheduleStatus.includes(st.workflow || st.scheduleStatus);
//           const matchReq = currentFilters.pendingRequestType.length === 0 || currentFilters.pendingRequestType.includes(st.pendingRequestType);

//           return matchMajor || matchReason || matchStatus || matchReq;
//         });
//       }

//       setStudents(dataList);
//     } catch (err) {
//       setError(err.message);
//     } finally {
//       setLoading(false);
//     }
//   };

//   const handleSearchSubmit = async (queryText = searchQuery) => {
//     if (!queryText.trim()) {
//       fetchAllStudents();
//       return;
//     }
//     setLoading(true);
//     setError(null);
//     try {
//       const token = getAuthToken();
//       const response = await fetch(
//         `/api/advisors/advising-students/search?query=${encodeURIComponent(queryText.trim())}`,
//         {
//           headers: {
//             'Content-Type': 'application/json',
//             'Authorization': `Bearer ${token}`
//           }
//         }
//       );
//       const result = await response.json();
//       if (!response.ok) throw new Error(result.message || 'Failed to search advising students');
//       setStudents(result.data || []);
//     } catch (err) {
//       setError(err.message);
//     } finally {
//       setLoading(false);
//     }
//   };

//   // Smart Intent Recognition Parser for Speech Transcript
//   const parseAndExecuteVoiceIntent = (transcript) => {
//     const lower = transcript.toLowerCase();
    
//     // 1. Check for Major Intent
//     let detectedMajor = [];
//     if (lower.includes('computer science') || lower.includes(' cs ')) detectedMajor.push('CS');
//     if (lower.includes('dmet') || lower.includes('digital media')) detectedMajor.push('DMET');

//     // 2. Check for Advising Reason / Standing Intent
//     let detectedReason = [];
//     if (lower.includes('probation')) detectedReason.push('PROBATION');
//     if (lower.includes('low gpa') || lower.includes('gpa')) detectedReason.push('LOW_GPA');
//     if (lower.includes('failed') || lower.includes('failed course')) detectedReason.push('FAILED_COURSES');

//     if (detectedMajor.length > 0 || detectedReason.length > 0) {
//       const updatedFilters = {
//         ...filterParams,
//         major: detectedMajor.length > 0 ? detectedMajor : filterParams.major,
//         advisingReason: detectedReason.length > 0 ? detectedReason : filterParams.advisingReason
//       };
//       setFilterParams(updatedFilters);
//       setModalFilters(updatedFilters);
//       executeFilterRequest(updatedFilters);
//       return;
//     }

//     // 3. General Search Query Intent
//     let cleanQuery = transcript
//       .replace(/search for student|find student|search|find|show me|student/gi, '')
//       .trim();

//     const finalQuery = cleanQuery || transcript;
//     setSearchQuery(finalQuery);
//     handleSearchSubmit(finalQuery);
//   };

//   // Initialize Web Speech API
//   useEffect(() => {
//     const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
//     if (SpeechRecognition) {
//       const recognition = new SpeechRecognition();
//       recognition.continuous = true;
//       recognition.interimResults = true;
//       recognition.lang = 'en-US';

//       recognition.onstart = () => {
//         setIsListening(true);
//       };

//       recognition.onresult = (event) => {
//         let interim = '';
//         let final = '';
//         for (let i = event.resultIndex; i < event.results.length; ++i) {
//           if (event.results[i].isFinal) {
//             final += event.results[i][0].transcript;
//           } else {
//             interim += event.results[i][0].transcript;
//           }
//         }
//         const currentText = final || interim;
//         if (currentText) {
//           setSearchQuery(currentText);
//         }
//         if (final) {
//           parseAndExecuteVoiceIntent(final);
//         }
//       };

//       recognition.onerror = (event) => {
//         console.error('Speech recognition error', event.error);
//         setIsListening(false);
//       };

//       recognition.onend = () => {
//         setIsListening(false);
//       };

//       speechRecognitionRef.current = recognition;
//     }
//   }, [filterParams]);

//   const toggleListening = () => {
//     const recognition = speechRecognitionRef.current;
//     if (!recognition) {
//       alert('Speech Recognition is not supported in your browser.');
//       return;
//     }
//     if (isListening) {
//       recognition.stop();
//     } else {
//       setSearchQuery('');
//       try {
//         recognition.start();
//       } catch (e) {
//         console.error('Recognition already started', e);
//       }
//     }
//   };

//   const handleToolbarAdvisorChange = (e) => {
//     const newAdvisor = e.target.value;
//     const updated = { ...filterParams, advisor: newAdvisor };
//     setFilterParams(updated);
//     setModalFilters(updated);
//     executeFilterRequest(updated);
//   };

//   const toggleMultiSelect = (list, setList, item) => {
//     if (list.includes(item)) {
//       setList(list.filter((i) => i !== item));
//     } else {
//       setList([...list, item]);
//     }
//   };

//   const handleApplyModalFilters = () => {
//     setFilterParams(modalFilters);
//     setIsFilterModalOpen(false);
//     executeFilterRequest(modalFilters);
//   };

//   const handleResetAll = () => {
//     const emptyFilters = { advisor: '', major: [], advisingReason: [], scheduleStatus: [], pendingRequestType: [] };
//     setSearchQuery('');
//     setFilterParams(emptyFilters);
//     setModalFilters(emptyFilters);
//     fetchAllStudents();
//   };

//   useEffect(() => {
//     const handleClickOutside = (event) => {
//       if (menuRef.current && !menuRef.current.contains(event.target)) {
//         setOpenMenuStudentId(null);
//       }
//     };
//     document.addEventListener('mousedown', handleClickOutside);
//     return () => document.removeEventListener('mousedown', handleClickOutside);
//   }, []);

//   useEffect(() => {
//     fetchAllStudents();
//   }, [fetchAllStudents]);

//   const activeFiltersCount = 
//     (filterParams.advisor ? 1 : 0) + 
//     filterParams.major.length + 
//     filterParams.advisingReason.length + 
//     filterParams.scheduleStatus.length + 
//     filterParams.pendingRequestType.length;

//   return (
//     <div className="extra-hours-container">
//       <div className="extra-hours-header">
//         <div>
//           <h2>Assigned Advisee Roster</h2>
//           <p>Review student records. Select actions from the row menu to view profiles, academic records, or manage schedules.</p>
//         </div>
//       </div>

//       <form onSubmit={(e) => { e.preventDefault(); handleSearchSubmit(searchQuery); }} className="extra-hours-toolbar">
//         <div className="search-input-group" style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
//           <input
//             type="text"
//             placeholder={isListening ? "Listening... Speak now..." : "Search by student ID, name, or email..."}
//             value={searchQuery}
//             onChange={(e) => setSearchQuery(e.target.value)}
//             style={{ paddingRight: '38px', width: '100%' }}
//           />
//           <button
//             type="button"
//             onClick={toggleListening}
//             title={isListening ? "Stop listening" : "Start voice search"}
//             style={{
//               position: 'absolute',
//               right: '10px',
//               background: 'transparent',
//               border: 'none',
//               cursor: 'pointer',
//               display: 'flex',
//               alignItem: 'center',
//               justifyContent: 'center',
//               padding: '4px',
//               color: isListening ? '#e74c3c' : 'var(--admin-muted)',
//               transition: 'color 0.2s ease'
//             }}
//           >
//             {/* Minimal Line Art Microphone SVG Icon */}
//             <svg
//               width="18"
//               height="18"
//               viewBox="0 0 24 24"
//               fill="none"
//               stroke="currentColor"
//               strokeWidth="1.75"
//               strokeLinecap="round"
//               strokeLinejoin="round"
//               style={{
//                 animation: isListening ? 'pulse 1.2s infinite ease-in-out' : 'none'
//               }}
//             >
//               <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"></path>
//               <path d="M19 10v1a7 7 0 0 1-14 0v-1"></path>
//               <line x1="12" y1="19" x2="12" y2="22"></line>
//             </svg>
//           </button>
//           <button type="submit" className="btn-secondary" style={{ marginLeft: '8px' }}>Search</button>
//         </div>

//         <div className="filter-group">
//           <select
//             className="filter-select grad-select-control"
//             value={filterParams.advisor}
//             onChange={handleToolbarAdvisorChange}
//             style={{ width: '170px' }}
//           >
//             <option value="">All Advisors</option>
//             <option value="me">Assigned to Me</option>
//           </select>

//           <button
//             type="button"
//             className="btn-secondary all-filters-btn"
//             onClick={() => { setModalFilters({ ...filterParams }); setIsFilterModalOpen(true); }}
//           >
//             All Filters {activeFiltersCount > 0 && <span className="filter-badge-count">{activeFiltersCount}</span>}
//           </button>
//         </div>
//       </form>

//       {/* Active Filter Chips Bar */}
//       {(searchQuery || activeFiltersCount > 0) && (
//         <div className="active-filters-bar">
//           <span className="active-filters-label">Active Filters:</span>
//           {searchQuery && (
//             <span className="filter-chip">
//               Search: {searchQuery}
//               <button type="button" onClick={() => { setSearchQuery(''); fetchAllStudents(); }}>×</button>
//             </span>
//           )}
//           {filterParams.advisor && (
//             <span className="filter-chip">
//               Advisor: {filterParams.advisor === 'me' ? 'Assigned to Me' : filterParams.advisor}
//               <button type="button" onClick={() => {
//                 const updated = { ...filterParams, advisor: '' };
//                 setFilterParams(updated);
//                 setModalFilters(updated);
//                 executeFilterRequest(updated);
//               }}>×</button>
//             </span>
//           )}
//           {filterParams.major.map((m) => (
//             <span key={m} className="filter-chip">
//               Major: {m}
//               <button type="button" onClick={() => {
//                 const updated = { ...filterParams, major: filterParams.major.filter(item => item !== m) };
//                 setFilterParams(updated);
//                 setModalFilters(updated);
//                 executeFilterRequest(updated);
//               }}>×</button>
//             </span>
//           ))}
//           {filterParams.advisingReason.map((reason) => (
//             <span key={reason} className="filter-chip">
//               Reason: {reason}
//               <button type="button" onClick={() => {
//                 const updated = { ...filterParams, advisingReason: filterParams.advisingReason.filter(r => r !== reason) };
//                 setFilterParams(updated);
//                 setModalFilters(updated);
//                 executeFilterRequest(updated);
//               }}>×</button>
//             </span>
//           ))}
//           {filterParams.scheduleStatus.map((stat) => (
//             <span key={stat} className="filter-chip">
//               Status: {stat}
//               <button type="button" onClick={() => {
//                 const updated = { ...filterParams, scheduleStatus: filterParams.scheduleStatus.filter(s => s !== stat) };
//                 setFilterParams(updated);
//                 setModalFilters(updated);
//                 executeFilterRequest(updated);
//               }}>×</button>
//             </span>
//           ))}
//           {filterParams.pendingRequestType.map((req) => (
//             <span key={req} className="filter-chip">
//               Request: {req}
//               <button type="button" onClick={() => {
//                 const updated = { ...filterParams, pendingRequestType: filterParams.pendingRequestType.filter(r => r !== req) };
//                 setFilterParams(updated);
//                 setModalFilters(updated);
//                 executeFilterRequest(updated);
//               }}>×</button>
//             </span>
//           ))}
//           <button type="button" className="clear-all-filters" onClick={handleResetAll}>
//             Clear All
//           </button>
//         </div>
//       )}

//       {error && <div className="admin-alert-error">{error}</div>}

//       <div className="admin-table-wrapper">
//         <table className="admin-table">
//           <thead>
//             <tr>
//               <th>Student</th>
//               <th>Advisor</th>
//               <th>Workflow Status</th>
//               <th>Blocking Step</th>
//               <th>Last Updated</th>
//               <th className="text-right" style={{ width: '90px' }}>Actions</th>
//             </tr>
//           </thead>
//           <tbody>
//             {loading ? (
//               <tr><td colSpan="6" className="text-center">Loading students...</td></tr>
//             ) : students.length === 0 ? (
//               <tr>
//                 <td colSpan="6">
//                   <div className="empty-state-box">
//                     <p>No advising students found matching your criteria.</p>
//                     <button type="button" className="btn-secondary" onClick={handleResetAll}>
//                       Reset Filters
//                     </button>
//                   </div>
//                 </td>
//               </tr>
//             ) : (
//               students.map((student, index) => {
//                 const sName = student.studentName || 'N/A';
//                 const sEmail = student.gucEmail || 'N/A';
//                 const sId = student.studentID || index;
//                 const isMenuOpen = openMenuStudentId === sId;

//                 return (
//                   <tr key={sId}>
//                     <td onClick={() => navigate(`/advisor/students/${sId}?tab=overview`)} style={{ cursor: 'pointer' }}>
//                       <strong>{sName}</strong>
//                       <span className="sub-text">{sEmail} • ID: {sId}</span>
//                     </td>
//                     <td onClick={() => navigate(`/advisor/students/${sId}?tab=overview`)} style={{ cursor: 'pointer' }}>
//                       {student.advisor || 'Unassigned'}
//                     </td>
//                     <td onClick={() => navigate(`/advisor/students/${sId}?tab=overview`)} style={{ cursor: 'pointer' }}>
//                       <span className="status-badge status-submitted">{student.workflow || 'N/A'}</span>
//                     </td>
//                     <td onClick={() => navigate(`/advisor/students/${sId}?tab=overview`)} style={{ cursor: 'pointer' }}>
//                       {student.blocking || 'None'}
//                     </td>
//                     <td onClick={() => navigate(`/advisor/students/${sId}?tab=overview`)} style={{ cursor: 'pointer' }}>
//                       {student.lastUpdate ? new Date(student.lastUpdate).toLocaleDateString() : 'N/A'}
//                     </td>
//                     <td className="text-right" style={{ position: 'relative' }}>
//                       <div className="kebab-menu-wrapper" ref={isMenuOpen ? menuRef : null}>
//                         <button
//                           type="button"
//                           className="kebab-trigger-btn"
//                           onClick={(e) => {
//                             e.stopPropagation();
//                             setOpenMenuStudentId(isMenuOpen ? null : sId);
//                           }}
//                           title="Actions"
//                         >
//                           ⋮
//                         </button>

//                         {isMenuOpen && (
//                           <div className="kebab-dropdown-panel">
//                             <button
//                               type="button"
//                               className="kebab-dropdown-item"
//                               onClick={() => navigate(`/advisor/students/${sId}?tab=overview`)}
//                             >
//                               View Profile
//                             </button>
//                             <button
//                               type="button"
//                               className="kebab-dropdown-item"
//                               onClick={() => navigate(`/advisor/students/${sId}?tab=academic`)}
//                             >
//                               Academic Records
//                             </button>
//                             <button
//                               type="button"
//                               className="kebab-dropdown-item"
//                               onClick={() => navigate(`/advisor/students/${sId}?tab=advising`)}
//                             >
//                               Preferences & Candidates
//                             </button>
//                             <div className="kebab-dropdown-divider"></div>
//                             <button
//                               type="button"
//                               className="kebab-dropdown-item"
//                               style={{ color: 'var(--admin-ink)', fontWeight: '600' }}
//                               onClick={() => navigate(`/advisor/schedule-builder?studentId=${encodeURIComponent(sId)}`)}
//                             >
//                               Schedule Builder
//                             </button>
//                           </div>
//                         )}
//                       </div>
//                     </td>
//                   </tr>
//                 );
//               })
//             )}
//           </tbody>
//         </table>
//       </div>

//       {/* All Filters Modal */}
//       {isFilterModalOpen && (
//         <div className="admin-modal-backdrop" onClick={() => setIsFilterModalOpen(false)}>
//           <div className="admin-modal-card filter-popup-card roster-filter-card" onClick={(e) => e.stopPropagation()}>
//             <div className="filter-modal-header">
//               <h3>Filter Advisee Roster</h3>
//               <button type="button" className="close-modal-x" onClick={() => setIsFilterModalOpen(false)}>×</button>
//             </div>

//             <div className="roster-filter-grid">
//               <div className="filter-section-block">
//                 <span className="filter-section-heading">Major (Select any)</span>
//                 <div className="filter-checkbox-list roster-checkbox-col">
//                   {['CS', 'DMET'].map((maj) => (
//                     <label key={maj} className="filter-checkbox-item">
//                       <input
//                         type="checkbox"
//                         checked={modalFilters.major.includes(maj)}
//                         onChange={() => toggleMultiSelect(modalFilters.major, (newArr) => setModalFilters({ ...modalFilters, major: newArr }), maj)}
//                       />
//                       <span>{maj}</span>
//                     </label>
//                   ))}
//                 </div>
//               </div>

//               <div className="filter-section-block">
//                 <span className="filter-section-heading">Advising Reason (Select any)</span>
//                 <div className="filter-checkbox-list roster-checkbox-col">
//                   {['PROBATION', 'LOW_GPA', 'FAILED_COURSES', 'REGULAR'].map((reason) => (
//                     <label key={reason} className="filter-checkbox-item">
//                       <input
//                         type="checkbox"
//                         checked={modalFilters.advisingReason.includes(reason)}
//                         onChange={() => toggleMultiSelect(modalFilters.advisingReason, (newArr) => setModalFilters({ ...modalFilters, advisingReason: newArr }), reason)}
//                       />
//                       <span>{reason}</span>
//                     </label>
//                   ))}
//                 </div>
//               </div>

//               <div className="filter-section-block">
//                 <span className="filter-section-heading">Schedule Workflow Status (Select any)</span>
//                 <div className="filter-checkbox-list roster-checkbox-col">
//                   {['Processed', 'Ready for Student Review', 'SCHEDULE ASSIGNED', 'COMPLETED', 'DRAFT'].map((stat) => (
//                     <label key={stat} className="filter-checkbox-item">
//                       <input
//                         type="checkbox"
//                         checked={modalFilters.scheduleStatus.includes(stat)}
//                         onChange={() => toggleMultiSelect(modalFilters.scheduleStatus, (newArr) => setModalFilters({ ...modalFilters, scheduleStatus: newArr }), stat)}
//                       />
//                       <span>{stat}</span>
//                     </label>
//                   ))}
//                 </div>
//               </div>

//               <div className="filter-section-block">
//                 <span className="filter-section-heading">Pending Request Type (Select any)</span>
//                 <div className="filter-checkbox-list roster-checkbox-col">
//                   {['SWAP', 'SLOT_CHANGE', 'EXTRA_HOURS'].map((reqType) => (
//                     <label key={reqType} className="filter-checkbox-item">
//                       <input
//                         type="checkbox"
//                         checked={modalFilters.pendingRequestType.includes(reqType)}
//                         onChange={() => toggleMultiSelect(modalFilters.pendingRequestType, (newArr) => setModalFilters({ ...modalFilters, pendingRequestType: newArr }), reqType)}
//                       />
//                       <span>{reqType}</span>
//                     </label>
//                   ))}
//                 </div>
//               </div>
//             </div>

//             <div className="admin-modal-actions roster-modal-actions">
//               <button
//                 type="button"
//                 className="btn-secondary"
//                 onClick={() => setModalFilters({ advisor: modalFilters.advisor, major: [], advisingReason: [], scheduleStatus: [], pendingRequestType: [] })}
//               >
//                 Clear All
//               </button>
//               <button type="button" className="btn-primary" onClick={handleApplyModalFilters}>
//                 Apply Filters
//               </button>
//             </div>
//           </div>
//         </div>
//       )}
//     </div>
//   );
// };

// export default AdvisingStudentsList;