import React, { useEffect, useState } from 'react';
import { advisorService } from '../../services/advisorService';
import '../../components/common/ExtraHours/extraHours.css';

export default function AdvisorExitExamRequestsPage() {
  const [requests, setRequests] = useState([]);
  const [students, setStudents] = useState([]);
  const [courses, setCourses] = useState([]);
  const [studentRecords, setStudentRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Search & Filter states (applied)
  const [searchStudentId, setSearchStudentId] = useState('');
  const [selectedDecisions, setSelectedDecisions] = useState([]);

  // Modal temporary filter states
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [modalDecisions, setModalDecisions] = useState([]);

  // Modal State for New Exit Exam Request
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [studentId, setStudentId] = useState('');
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [courseSearch, setCourseSearch] = useState('');
  const [reason, setReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const fetchRequests = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await advisorService.getExitExamRequests();
      let dataList = Array.isArray(res) ? res : (res?.data || []);

      if (searchStudentId.trim()) {
        dataList = dataList.filter(req => 
          req.student?.studentId?.toLowerCase().includes(searchStudentId.trim().toLowerCase()) ||
          req.student?.user?.fullName?.toLowerCase().includes(searchStudentId.trim().toLowerCase())
        );
      }

      if (selectedDecisions.length > 0) {
        dataList = dataList.filter(req => selectedDecisions.includes(req.status));
      }

      dataList.sort((a, b) => {
        if (a.status === 'PENDING' && b.status !== 'PENDING') return -1;
        if (a.status !== 'PENDING' && b.status === 'PENDING') return 1;
        return new Date(b.createdAt) - new Date(a.createdAt);
      });

      setRequests(dataList);
    } catch (err) {
      setError(err.message || 'Failed to fetch exit exam requests');
      setRequests([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchModalDropdownData = async () => {
    try {
      const [studentsRes, coursesRes] = await Promise.all([
        advisorService.getAdvisorStudents ? advisorService.getAdvisorStudents() : advisorService.getAdvisees(),
        advisorService.getCourses ? advisorService.getCourses() : Promise.resolve([])
      ]);
      setStudents(Array.isArray(studentsRes) ? studentsRes : (studentsRes?.data || []));
      setCourses(Array.isArray(coursesRes) ? coursesRes : (coursesRes?.data || []));
    } catch (err) {
      console.error('Failed to load modal dropdown options', err);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, [selectedDecisions]);

  useEffect(() => {
    fetchModalDropdownData();
  }, []);

  useEffect(() => {
    if (!studentId) {
      setStudentRecords([]);
      setSelectedCourse(null);
      return;
    }
    const fetchStudentTranscript = async () => {
      try {
        const res = advisorService.getStudentTranscript ? await advisorService.getStudentTranscript(studentId) : { data: [] };
        setStudentRecords(Array.isArray(res) ? res : (res?.data || []));
      } catch (err) {
        console.error('Failed to load student transcript', err);
        setStudentRecords([]);
      }
    };
    fetchStudentTranscript();
    setSelectedCourse(null);
  }, [studentId]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchRequests();
  };

  const handleOpenFilterModal = () => {
    setModalDecisions([...selectedDecisions]);
    setIsFilterModalOpen(true);
  };

  const handleSaveModalFilters = () => {
    setSelectedDecisions(modalDecisions);
    setIsFilterModalOpen(false);
  };

  const toggleMultiSelect = (list, setList, item) => {
    if (list.includes(item)) {
      setList(list.filter((i) => i !== item));
    } else {
      setList([...list, item]);
    }
  };

  const handleCreateRequest = async (e) => {
    e.preventDefault();
    if (!studentId || !selectedCourse || !reason.trim()) {
      alert('Please select an advising student, pick the failed course, and provide justification.');
      return;
    }
    try {
      setActionLoading(true);
      await advisorService.createExitExamRequest({ 
        studentId, 
        courseId: selectedCourse._id || selectedCourse.courseId, 
        reason 
      });
      setIsModalOpen(false);
      setStudentId('');
      setSelectedCourse(null);
      setReason('');
      fetchRequests();
    } catch (err) {
      alert(err.message || 'Failed to create exit exam request');
    } finally {
      setActionLoading(false);
    }
  };

  const failedCoursesList = studentRecords
    .filter(r => r.grade === 'F' || r.grade === 'FF' || r.status === 'FAILED')
    .map(r => {
      const cCode = r.courseCode || (typeof r.course === 'object' ? r.course?.courseCode : null);
      const matchedCatalogCourse = courses.find(c => c.courseCode === cCode) || (typeof r.course === 'object' ? r.course : null);
      return {
        _id: matchedCatalogCourse?._id || r.courseId || r._id,
        courseCode: cCode || 'UNKNOWN',
        courseName: matchedCatalogCourse?.courseName || r.courseName || 'Failed Course',
        creditHours: matchedCatalogCourse?.creditHours || r.creditHours || 4
      };
    })
    .filter(c => c.courseCode !== 'UNKNOWN');

  const filteredFailedCourses = failedCoursesList.filter(c =>
    c.courseCode.toLowerCase().includes(courseSearch.toLowerCase()) ||
    c.courseName.toLowerCase().includes(courseSearch.toLowerCase())
  );

  const activeFiltersCount = selectedDecisions.length;

  return (
    <div className="extra-hours-container">
      <div className="extra-hours-header">
        <div>
          <h2>Senior Exit Exam Requests</h2>
          <p>Submit and track exit exam registration petitions for advising students with exactly one remaining failed course that cannot be repeated before graduation.</p>
        </div>
        <button
          type="button"
          className="btn-primary"
          onClick={() => setIsModalOpen(true)}
        >
          + Request Exit Exam
        </button>
      </div>

      <form onSubmit={handleSearchSubmit} className="extra-hours-toolbar">
        <div className="search-input-group">
          <input
            type="text"
            placeholder="Search by Student ID or Name..."
            value={searchStudentId}
            onChange={(e) => setSearchStudentId(e.target.value)}
          />
          <button type="submit" className="btn-secondary">Search</button>
        </div>

        <div className="filter-group">
          <button type="button" className="btn-secondary all-filters-btn" onClick={handleOpenFilterModal}>
            All Filters {activeFiltersCount > 0 && <span className="filter-badge-count">{activeFiltersCount}</span>}
          </button>
        </div>
      </form>

      {(searchStudentId || selectedDecisions.length > 0) && (
        <div className="active-filters-bar">
          <span className="active-filters-label">Active Filters:</span>
          {searchStudentId && (
            <span className="filter-chip">
              Search: {searchStudentId}
              <button type="button" onClick={() => { setSearchStudentId(''); fetchRequests(); }}>×</button>
            </span>
          )}
          {selectedDecisions.map((dec) => (
            <span key={dec} className="filter-chip">
              Status: {dec}
              <button type="button" onClick={() => setSelectedDecisions(selectedDecisions.filter(d => d !== dec))}>×</button>
            </span>
          ))}
          <button
            type="button"
            className="clear-all-filters"
            onClick={() => {
              setSearchStudentId('');
              setSelectedDecisions([]);
            }}
          >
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
              <th>Course Code</th>
              <th>Reason</th>
              <th>Status</th>
              <th>Coordinator Response</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="5" className="text-center">Loading requests...</td></tr>
            ) : requests.length === 0 ? (
              <tr><td colSpan="5" className="text-center">No exit exam requests found.</td></tr>
            ) : (
              requests.map((req) => {
                const isPending = req.status === 'PENDING';
                return (
                  <tr key={req._id} className={!isPending ? 'disabled-row' : ''} title={!isPending ? "Request already processed" : ""}>
                    <td>
                      <strong>{req.student?.user?.fullName || req.student?.fullName || 'N/A'}</strong>
                      <span className="sub-text">{req.student?.studentId}</span>
                      {!isPending && <span className="processed-hint">Processed ({req.status})</span>}
                    </td>
                    <td><strong>{req.courseCode || req.course?.courseCode}</strong></td>
                    <td>{req.reason}</td>
                    <td>
                      <span className={`status-badge status-${req.status?.toLowerCase()}`}>
                        {req.status}
                      </span>
                    </td>
                    <td>{req.coordinatorResponse || 'Pending review'}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {isFilterModalOpen && (
        <div className="admin-modal-backdrop" onClick={() => setIsFilterModalOpen(false)}>
          <div className="admin-modal-card filter-popup-card" onClick={(e) => e.stopPropagation()}>
            <div className="filter-modal-header">
              <h3>Filter Exit Exam Requests</h3>
              <button type="button" className="close-modal-x" onClick={() => setIsFilterModalOpen(false)}>×</button>
            </div>

            <div className="filter-checklist-container">
              <div className="filter-section-block">
                <span className="filter-section-heading">Request Status</span>
                <div className="filter-checkbox-list">
                  {['PENDING', 'APPROVED', 'REJECTED'].map((dec) => (
                    <label key={dec} className="filter-checkbox-item">
                      <input
                        type="checkbox"
                        checked={modalDecisions.includes(dec)}
                        onChange={() => toggleMultiSelect(modalDecisions, setModalDecisions, dec)}
                      />
                      <span>{dec}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="admin-modal-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setModalDecisions([])}
              >
                Clear All
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={handleSaveModalFilters}
              >
                Apply Filters
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Compact Non-Scrolling Create Interactive Modal */}
      {isModalOpen && (
        <div className="admin-modal-backdrop" onClick={() => setIsModalOpen(false)}>
          <div className="admin-modal-card" style={{ width: '740px', maxWidth: '95vw', padding: '16px 20px' }} onClick={(e) => e.stopPropagation()}>
            <div className="filter-modal-header" style={{ marginBottom: '10px' }}>
              <h3 style={{ margin: 0, fontSize: '15px' }}>New Senior Exit Exam Request</h3>
              <button type="button" className="close-modal-x" onClick={() => setIsModalOpen(false)}>×</button>
            </div>

            <form onSubmit={handleCreateRequest} className="review-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              
              {/* Student Dropdown */}
              <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                <label className="review-meta-label" style={{ fontSize: '11px', margin: 0 }}>Advising Student</label>
                <select
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid var(--admin-border)', fontSize: '12px' }}
                  required
                >
                  <option value="">-- Choose Advising Student --</option>
                  {students.map((st) => {
                    const fullName = st.user?.fullName || st.fullName || 'Unknown Student';
                    const sId = st.studentId || '';
                    return (
                      <option key={st._id} value={st._id}>
                        {fullName} (ID: {sId}) {st.major ? `- ${st.major}` : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Course Bank Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                
                {/* Left Bank */}
                <div style={{ border: '1px solid var(--admin-border)', borderRadius: '6px', padding: '8px 10px', background: '#fafaf8', display: 'flex', flexDirection: 'column', height: '145px' }}>
                  <h4 style={{ margin: '0 0 4px 0', fontSize: '12px', fontWeight: '650' }}>Failed Courses Bank</h4>
                  <input
                    type="text"
                    placeholder="Search failed courses..."
                    value={courseSearch}
                    onChange={(e) => setCourseSearch(e.target.value)}
                    style={{ padding: '4px 8px', borderRadius: '4px', border: '1px solid var(--admin-border)', marginBottom: '6px', fontSize: '11px', background: '#fff' }}
                  />
                  <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    {!studentId ? (
                      <p style={{ fontSize: '10px', color: 'var(--admin-muted)', textAlign: 'center', marginTop: '30px' }}>Select an advising student above.</p>
                    ) : filteredFailedCourses.length === 0 ? (
                      <p style={{ fontSize: '10px', color: 'var(--admin-muted)', textAlign: 'center', marginTop: '30px' }}>No failed courses found.</p>
                    ) : (
                      filteredFailedCourses.map((c) => (
                        <div key={c._id} style={{ padding: '4px 8px', background: '#fff', border: '1px solid var(--admin-border)', borderRadius: '4px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <div>
                            <strong style={{ fontSize: '11px', display: 'block' }}>{c.courseCode}</strong>
                            <span style={{ fontSize: '9px', color: 'var(--admin-muted)' }}>{c.courseName}</span>
                          </div>
                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ padding: '2px 6px', fontSize: '10px', height: '22px' }}
                            onClick={() => setSelectedCourse(c)}
                          >
                            Select
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Right Selection Box */}
                <div style={{ border: '1px solid var(--admin-border)', borderRadius: '6px', padding: '8px 10px', background: '#fff', display: 'flex', flexDirection: 'column', height: '145px' }}>
                  <h4 style={{ margin: '0 0 4px 0', fontSize: '12px', fontWeight: '650' }}>Selected Course</h4>
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                    {!selectedCourse ? (
                      <div style={{ border: '2px dashed var(--admin-border)', borderRadius: '6px', padding: '10px', textAlign: 'center', color: 'var(--admin-muted)', fontSize: '10px' }}>
                        Click <strong>Select</strong> from the left bank.
                      </div>
                    ) : (
                      <div style={{ padding: '8px 10px', background: 'var(--admin-surface-tint)', border: '1px solid var(--admin-border)', borderRadius: '6px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <strong style={{ fontSize: '11px', color: 'var(--admin-ink)' }}>{selectedCourse.courseCode}</strong>
                          <button
                            type="button"
                            onClick={() => setSelectedCourse(null)}
                            style={{ background: 'transparent', border: 'none', color: '#e74c3c', cursor: 'pointer', fontSize: '10px', fontWeight: '650' }}
                          >
                            Change
                          </button>
                        </div>
                        <span style={{ fontSize: '10px', color: 'var(--admin-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{selectedCourse.courseName}</span>
                        <span className="badge-hours" style={{ width: 'fit-content', fontSize: '9px', padding: '1px 6px' }}>{selectedCourse.creditHours} Credits</span>
                      </div>
                    )}
                  </div>
                </div>

              </div>

              {/* Justification Textarea */}
              <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                <label className="review-meta-label" style={{ fontSize: '11px', margin: 0 }}>Justification (Why it cannot be placed in next Winter, Spring or Summer terms)</label>
                <textarea
                  rows="2"
                  placeholder="Explain why placement is impossible before graduation..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid var(--admin-border)', fontSize: '12px', resize: 'none' }}
                  required
                />
              </div>

              <div className="admin-modal-actions" style={{ marginTop: '4px', paddingTop: '8px', borderTop: '1px solid var(--admin-border)' }}>
                <button type="button" className="btn-secondary" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={() => setIsModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn-primary" style={{ padding: '6px 14px', fontSize: '12px' }} disabled={actionLoading}>
                  {actionLoading ? 'Submitting...' : 'Submit Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}