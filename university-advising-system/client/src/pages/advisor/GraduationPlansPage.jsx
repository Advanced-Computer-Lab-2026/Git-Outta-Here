import React, { useEffect, useState, useRef, useCallback } from 'react';
import { advisorService } from '../../services/advisorService';
import '../../components/common/ExtraHours/extraHours.css';

export default function AdvisorGraduationPlansPage() {
  const [plans, setPlans] = useState([]);
  const [students, setStudents] = useState([]);
  const [courses, setCourses] = useState([]);
  const [academicTerms, setAcademicTerms] = useState([]);
  const [studentRecords, setStudentRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Search & Filter states (applied)
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatuses, setSelectedStatuses] = useState([]);

  // Modal temporary filter states (multi-select array)
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [modalStatuses, setModalStatuses] = useState([]);

  // Kebab Dropdown Menu state
  const [openMenuPlanId, setOpenMenuPlanId] = useState(null);
  const menuRef = useRef(null);

  // Modal State for Creation / Multi-Term Editing
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activePlan, setActivePlan] = useState(null);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  
  const [plannedTerms, setPlannedTerms] = useState([
    { termName: 'Winter 2026', termSeason: 'WINTER', academicYear: '2025-2026', courses: [] }
  ]);
  const [activeTermIndex, setActiveTermIndex] = useState(0);
  const [courseSearch, setCourseSearch] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const [dialogState, setDialogState] = useState({ isOpen: false, title: '', message: '', type: 'alert', onConfirm: null });

  const showAlert = (title, message) => {
    setDialogState({ isOpen: true, title, message, type: 'alert', onConfirm: null });
  };

  const showConfirm = (title, message, onConfirm) => {
    setDialogState({ isOpen: true, title, message, type: 'confirm', onConfirm });
  };

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [plansRes, studentsRes, coursesRes, termsRes] = await Promise.all([
        advisorService.getGraduationPlans(),
        advisorService.getAdvisorStudents(),
        advisorService.getCourses(),
        advisorService.getAcademicTerms ? advisorService.getAcademicTerms() : Promise.resolve([])
      ]);

      let dataList = Array.isArray(plansRes) ? plansRes : (plansRes?.data || []);
      setStudents(Array.isArray(studentsRes) ? studentsRes : (studentsRes?.data || []));
      setCourses(Array.isArray(coursesRes) ? coursesRes : (coursesRes?.data || []));
      setAcademicTerms(Array.isArray(termsRes) ? termsRes : (termsRes?.data || []));

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        dataList = dataList.filter(plan =>
          plan.student?.studentId?.toLowerCase().includes(q) ||
          plan.student?.user?.fullName?.toLowerCase().includes(q)
        );
      }

      if (selectedStatuses.length > 0) {
        dataList = dataList.filter(plan => selectedStatuses.includes(plan.status));
      }

      dataList.sort((a, b) => {
        const order = { DRAFT: 1, SUBMITTED: 2, REJECTED: 3, ACCEPTED: 3 };
        const rankA = order[a.status?.toUpperCase()] || 4;
        const rankB = order[b.status?.toUpperCase()] || 4;
        if (rankA !== rankB) return rankA - rankB;
        return new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt);
      });

      setPlans(dataList);
    } catch (err) {
      setError(err.message || 'Failed to fetch graduation plans');
      setPlans([]);
    } finally {
      setLoading(false);
    }
  }, [searchQuery, selectedStatuses]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Close kebab menu on outside click
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setOpenMenuPlanId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!selectedStudentId) {
      setStudentRecords([]);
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
  }, [selectedStudentId]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchData();
  };

  const handleOpenFilterModal = () => {
    setModalStatuses([...selectedStatuses]);
    setIsFilterModalOpen(true);
  };

  const handleSaveModalFilters = () => {
    setSelectedStatuses(modalStatuses);
    setIsFilterModalOpen(false);
  };

  const toggleMultiSelect = (list, setList, item) => {
    if (list.includes(item)) {
      setList(list.filter((i) => i !== item));
    } else {
      setList([...list, item]);
    }
  };

  const handleOpenCreateModal = () => {
    setActivePlan(null);
    setSelectedStudentId('');
    const defaultTermName = academicTerms.length > 0 ? (academicTerms[0].name || academicTerms[0].termName || 'Winter 2026') : 'Winter 2026';
    setPlannedTerms([
      { termName: defaultTermName, termSeason: 'WINTER', academicYear: '2025-2026', courses: [] }
    ]);
    setActiveTermIndex(0);
    setStudentRecords([]);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (plan) => {
    setOpenMenuPlanId(null);
    setActivePlan(plan);
    setSelectedStudentId(plan.student?._id || plan.student || '');
    if (plan.plannedTerms && plan.plannedTerms.length > 0) {
      const mappedTerms = plan.plannedTerms.map(t => ({
        termName: t.termName || 'Winter 2026',
        termSeason: t.termSeason || 'WINTER',
        academicYear: t.academicYear || '2025-2026',
        courses: (t.courses || []).map(c => ({
          courseId: c.course?._id || c.course || c.courseId,
          courseCode: c.courseCode,
          creditHours: c.creditHours || 4,
          isExitExam: c.isExitExam || false
        }))
      }));
      setPlannedTerms(mappedTerms);
    } else {
      setPlannedTerms([
        { termName: 'Winter 2026', termSeason: 'WINTER', academicYear: '2025-2026', courses: [] }
      ]);
    }
    setActiveTermIndex(0);
    setIsModalOpen(true);
  };

  const selectedStudentObj = students.find(s => s._id === selectedStudentId);
  const getStudentCreditAllowance = (student) => {
    if (!student) return 30;
    const sem = student.currentSemester || 5;
    const standing = student.academicStanding || 'GOOD_ACADEMIC_STANDING';
    let allowance = 30;
    if (sem <= 4) allowance = 34;
    else if (sem <= 6) allowance = 30;
    else if (sem === 7) allowance = 28;
    else allowance = 24;

    if (standing === 'PROBATION') {
      allowance = Math.ceil(allowance * 0.75);
    }
    return allowance;
  };

  const studentCreditLimit = getStudentCreditAllowance(selectedStudentObj);

  const allPossibleTermNames = [
    'Winter 2026', 'Spring 2026', 'Summer 2026',
    'Winter 2027', 'Spring 2027', 'Summer 2027',
    'Winter 2028', 'Spring 2028'
  ];

  const handleAddTermToRoadmap = () => {
    const usedTermNames = new Set(plannedTerms.map(t => t.termName));
    const nextAvailableTerm = allPossibleTermNames.find(t => !usedTermNames.has(t));

    if (!nextAvailableTerm) {
      showAlert('Limit Reached', 'Maximum roadmap term limit reached.');
      return;
    }

    let season = 'WINTER';
    if (nextAvailableTerm.toLowerCase().includes('spring')) season = 'SPRING';
    else if (nextAvailableTerm.toLowerCase().includes('summer')) season = 'SUMMER';

    setPlannedTerms([
      ...plannedTerms,
      { termName: nextAvailableTerm, termSeason: season, academicYear: '2025-2026', courses: [] }
    ]);
    setActiveTermIndex(plannedTerms.length);
  };

  const handleRemoveTerm = (index) => {
    if (plannedTerms.length === 1) {
      showAlert('Validation Error', 'A graduation plan must have at least one planned term.');
      return;
    }
    const updated = plannedTerms.filter((_, idx) => idx !== index);
    setPlannedTerms(updated);
    setActiveTermIndex(Math.max(0, index - 1));
  };

  const handleAddCourseToActiveTerm = (course) => {
    const currentTermCourses = plannedTerms[activeTermIndex].courses;
    if (currentTermCourses.some(tc => tc.courseId === course._id)) return;

    const currentCredits = currentTermCourses.reduce((sum, c) => sum + (c.creditHours || 4), 0);
    const courseCredits = course.creditHours || 4;

    if (currentCredits + courseCredits > studentCreditLimit) {
      showAlert(
        'Credit Limit Exceeded',
        `Adding ${course.courseCode} exceeds this student's calculated credit allowance of ${studentCreditLimit} hours for this term.`
      );
      return;
    }

    const updatedTerms = [...plannedTerms];
    updatedTerms[activeTermIndex].courses = [
      ...currentTermCourses,
      {
        courseId: course._id,
        courseCode: course.courseCode,
        courseName: course.courseName,
        creditHours: courseCredits,
        isExitExam: false
      }
    ];
    setPlannedTerms(updatedTerms);
  };

  const handleRemoveCourseFromTerm = (termIdx, courseId) => {
    const updatedTerms = [...plannedTerms];
    updatedTerms[termIdx].courses = updatedTerms[termIdx].courses.filter(tc => tc.courseId !== courseId);
    setPlannedTerms(updatedTerms);
  };

  const handleToggleExitExam = (termIdx, courseId) => {
    const updatedTerms = [...plannedTerms];
    updatedTerms[termIdx].courses = updatedTerms[termIdx].courses.map(tc => {
      if (tc.courseId === courseId) {
        return { ...tc, isExitExam: !tc.isExitExam };
      }
      return tc;
    });
    setPlannedTerms(updatedTerms);
  };

  const handleSaveDraft = async () => {
    if (!selectedStudentId || plannedTerms.every(t => t.courses.length === 0)) {
      showAlert('Validation Error', 'Please select an advising student and map at least one remaining course to the graduation roadmap.');
      return;
    }
    try {
      setActionLoading(true);
      const payload = {
        studentId: selectedStudentId,
        plannedTerms: plannedTerms.map(t => ({
          termName: t.termName,
          termSeason: t.termSeason,
          academicYear: t.academicYear,
          courses: t.courses.map(c => ({ courseId: c.courseId, isExitExam: c.isExitExam }))
        }))
      };

      if (activePlan) {
        await advisorService.updateGraduationPlan(activePlan._id, payload);
      } else {
        await advisorService.createGraduationPlan(payload);
      }

      setIsModalOpen(false);
      setActivePlan(null);
      fetchData();
    } catch (err) {
      showAlert('Error', err.response?.data?.message || err.message || 'Failed to save graduation plan draft');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSubmitPlan = (planId) => {
    setOpenMenuPlanId(null);
    showConfirm(
      'Submit Graduation Plan',
      'Are you sure you want to submit this graduation plan? Submission requires every remaining course to be assigned or covered by an approved exit exam request.',
      async () => {
        try {
          setActionLoading(true);
          await advisorService.submitGraduationPlan(planId);
          fetchData();
        } catch (err) {
          showAlert('Submission Blocked', err.response?.data?.message || err.message || 'Failed to submit plan. Ensure all remaining courses are assigned.');
        } finally {
          setActionLoading(false);
        }
      }
    );
  };

  const handleDeletePlan = (planId) => {
    setOpenMenuPlanId(null);
    showConfirm(
      'Delete Draft Plan',
      'Are you sure you want to delete this draft graduation plan?',
      async () => {
        try {
          setActionLoading(true);
          await advisorService.deleteGraduationPlan(planId);
          fetchData();
        } catch (err) {
          showAlert('Error', err.response?.data?.message || err.message || 'Failed to delete draft plan');
        } finally {
          setActionLoading(false);
        }
      }
    );
  };

  // Collect passed course codes from transcript records
  const passedCourseCodes = new Set(
    studentRecords
      .filter(r => (r.status === 'COMPLETED' || r.grade) && r.grade !== 'F' && r.grade !== 'FF')
      .map(r => r.courseCode || (typeof r.course === 'object' ? r.course?.courseCode : null))
      .filter(Boolean)
  );

  // Collect course codes already assigned in the current plan
  const assignedCourseCodesInPlan = new Set();
  plannedTerms.forEach(t => {
    t.courses.forEach(c => {
      if (c.courseCode) assignedCourseCodesInPlan.add(c.courseCode);
    });
  });

  // Inclusive catalog filter: matches student major/BOTH and strictly excludes passed or assigned courses
  const remainingCatalogCourses = courses.filter(c => {
    const code = c.courseCode;
    if (!code) return false;
    
    if (passedCourseCodes.has(code)) return false;
    if (assignedCourseCodesInPlan.has(code)) return false;

    if (selectedStudentObj && c.major && c.major !== 'BOTH' && c.major !== selectedStudentObj.major) {
      return false;
    }

    const matchesSearch =
      code.toLowerCase().includes(courseSearch.toLowerCase()) ||
      c.courseName?.toLowerCase().includes(courseSearch.toLowerCase());
    return matchesSearch;
  });

  const activeTerm = plannedTerms[activeTermIndex] || plannedTerms[0];
  const activeTermTotalCredits = activeTerm.courses.reduce((sum, c) => sum + (c.creditHours || 4), 0);
  const activeFiltersCount = selectedStatuses.length;

  return (
    <div className="extra-hours-container">
      <div className="extra-hours-header">
        <div>
          <h2>Student Graduation Plans</h2>
          <p>Create draft roadmaps, assign remaining required courses respecting term credit limits, and submit finalized plans.</p>
        </div>
        <button type="button" className="btn-primary" onClick={handleOpenCreateModal}>
          Create New Plan Draft
        </button>
      </div>

      <form onSubmit={handleSearchSubmit} className="extra-hours-toolbar">
        <div className="search-input-group">
          <input
            type="text"
            placeholder="Search by student ID or name..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <button type="submit" className="btn-secondary">Search</button>
        </div>

        <div className="filter-group">
          <button type="button" className="btn-secondary all-filters-btn" onClick={handleOpenFilterModal}>
            All Filters {activeFiltersCount > 0 && <span className="filter-badge-count">{activeFiltersCount}</span>}
          </button>
        </div>
      </form>

      {/* Active Filter Chips Bar */}
      {(searchQuery || selectedStatuses.length > 0) && (
        <div className="active-filters-bar">
          <span className="active-filters-label">Active Filters:</span>
          {searchQuery && (
            <span className="filter-chip">
              Search: {searchQuery}
              <button type="button" onClick={() => { setSearchQuery(''); fetchData(); }}>×</button>
            </span>
          )}
          {selectedStatuses.map((status) => (
            <span key={status} className="filter-chip">
              Status: {status}
              <button type="button" onClick={() => setSelectedStatuses(selectedStatuses.filter(s => s !== status))}>×</button>
            </span>
          ))}
          <button
            type="button"
            className="clear-all-filters"
            onClick={() => {
              setSearchQuery('');
              setSelectedStatuses([]);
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
              <th>Remaining Credits</th>
              <th>Planned Terms</th>
              <th>Status</th>
              <th className="text-right" style={{ width: '90px' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="5" className="text-center">Loading graduation plans...</td></tr>
            ) : plans.length === 0 ? (
              <tr><td colSpan="5" className="text-center">No graduation plans found.</td></tr>
            ) : (
              plans.map((plan) => {
                const isDraft = plan.status === 'DRAFT';
                const studentName = plan.student?.user?.fullName || 'N/A';
                const studentId = plan.student?.studentId || '';
                const isMenuOpen = openMenuPlanId === plan._id;

                return (
                  <tr
                    key={plan._id}
                    className={isDraft ? 'clickable-row' : 'disabled-row'}
                    onClick={() => {
                      if (isDraft) {
                        handleOpenEditModal(plan);
                      }
                    }}
                    title={isDraft ? "Click to Edit Draft Plan" : "Plan already submitted (Read-only)"}
                  >
                    <td>
                      <strong>{studentName}</strong>
                      <span className="sub-text">ID: {studentId}</span>
                      {isDraft ? (
                        <span className="click-review-hint">Click to Edit Draft Plan</span>
                      ) : (
                        <span className="processed-hint">Read-Only ({plan.status})</span>
                      )}
                    </td>
                    <td>
                      <span className="badge-hours">{plan.totalRemainingCredits} credits</span>
                    </td>
                    <td>{plan.plannedTerms?.length || 0} terms mapped</td>
                    <td>
                      <span className={`status-badge status-${plan.status?.toLowerCase()}`}>
                        {plan.status}
                      </span>
                    </td>
                    <td className="text-right" style={{ position: 'relative' }}>
                      {isDraft ? (
                        <div className="kebab-menu-wrapper" ref={isMenuOpen ? menuRef : null}>
                          <button
                            type="button"
                            className="kebab-trigger-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenMenuPlanId(isMenuOpen ? null : plan._id);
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
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenEditModal(plan);
                                }}
                              >
                                Edit Plan
                              </button>
                              <button
                                type="button"
                                className="kebab-dropdown-item"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSubmitPlan(plan._id);
                                }}
                              >
                                Submit Plan
                              </button>
                              <div className="kebab-dropdown-divider"></div>
                              <button
                                type="button"
                                className="kebab-dropdown-item"
                                style={{ color: 'var(--admin-danger, #e74c3c)', fontWeight: '600' }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeletePlan(plan._id);
                                }}
                              >
                                Delete Draft
                              </button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="processed-hint">Locked</span>
                      )}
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
          <div className="admin-modal-card filter-popup-card" onClick={(e) => e.stopPropagation()}>
            <div className="filter-modal-header">
              <h3>Filter Graduation Plans</h3>
              <button type="button" className="close-modal-x" onClick={() => setIsFilterModalOpen(false)}>×</button>
            </div>

            <div className="filter-checklist-container">
              <div className="filter-section-block">
                <span className="filter-section-heading">Plan Status</span>
                <div className="filter-checkbox-list">
                  {['DRAFT', 'SUBMITTED', 'REJECTED', 'ACCEPTED'].map((status) => (
                    <label key={status} className="filter-checkbox-item">
                      <input
                        type="checkbox"
                        checked={modalStatuses.includes(status)}
                        onChange={() => toggleMultiSelect(modalStatuses, setModalStatuses, status)}
                      />
                      <span>{status}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="admin-modal-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setModalStatuses([])}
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

      {isModalOpen && (
        <div className="admin-modal-backdrop" onClick={() => setIsModalOpen(false)}>
          <div className="admin-modal-card" style={{ width: '840px', maxWidth: '95vw', padding: '20px' }} onClick={(e) => e.stopPropagation()}>
            <div className="filter-modal-header" style={{ marginBottom: '14px' }}>
              <h3>{activePlan ? 'Edit Graduation Plan Draft' : 'Create Graduation Plan Draft'}</h3>
              <button type="button" className="close-modal-x" onClick={() => setIsModalOpen(false)}>×</button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '14px' }}>
              <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label className="review-meta-label">Advising Student</label>
                <select
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  style={{ padding: '8px 10px', borderRadius: '6px', border: '1px solid var(--admin-border)', fontSize: '13px' }}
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

              <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label className="review-meta-label">Roadmap Term Tabs</label>
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                  {plannedTerms.map((term, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setActiveTermIndex(idx)}
                      style={{
                        padding: '5px 10px',
                        borderRadius: '6px',
                        border: idx === activeTermIndex ? '2px solid var(--admin-ink)' : '1px solid var(--admin-border)',
                        background: idx === activeTermIndex ? 'var(--admin-surface-tint)' : '#fff',
                        cursor: 'pointer',
                        fontSize: '11px',
                        fontWeight: '600'
                      }}
                    >
                      {term.termName} ({term.courses.length})
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={handleAddTermToRoadmap}
                    className="btn-secondary"
                    style={{ padding: '5px 8px', fontSize: '11px' }}
                  >
                    + Term
                  </button>
                </div>
              </div>
            </div>

            {/* Active Term Configuration Header with Credit Limit Indicator */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f7f7f5', padding: '10px 14px', borderRadius: '6px', marginBottom: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span style={{ fontSize: '12px', fontWeight: '650' }}>Active Term:</span>
                <select
                  value={activeTerm.termName}
                  onChange={(e) => {
                    const val = e.target.value;
                    const usedTermNames = plannedTerms.map((t, i) => i === activeTermIndex ? null : t.termName);
                    if (usedTermNames.includes(val)) {
                      showAlert('Duplicate Term', 'This term is already selected in another tab.');
                      return;
                    }
                    const updated = [...plannedTerms];
                    let season = 'WINTER';
                    if (val.toLowerCase().includes('spring')) season = 'SPRING';
                    else if (val.toLowerCase().includes('summer')) season = 'SUMMER';
                    updated[activeTermIndex].termName = val;
                    updated[activeTermIndex].termSeason = season;
                    setPlannedTerms(updated);
                  }}
                  style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid var(--admin-border)', fontSize: '12px', background: '#fff' }}
                >
                  {allPossibleTermNames.map((tName) => (
                    <option key={tName} value={tName}>{tName}</option>
                  ))}
                </select>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span className="badge-hours" style={{ fontSize: '11px' }}>
                  {activeTermTotalCredits} / {studentCreditLimit} Credits limit
                </span>
                {plannedTerms.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveTerm(activeTermIndex)}
                    className="btn-danger"
                    style={{ padding: '4px 8px', fontSize: '11px' }}
                  >
                    Remove Term
                  </button>
                )}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', minHeight: '300px' }}>
              <div style={{ border: '1px solid var(--admin-border)', borderRadius: '8px', padding: '12px', background: '#fafaf8', display: 'flex', flexDirection: 'column' }}>
                <h4 style={{ margin: '0 0 8px 0', fontSize: '13px', fontWeight: '650' }}>Remaining Courses Bank</h4>
                <input
                  type="text"
                  placeholder="Search remaining courses..."
                  value={courseSearch}
                  onChange={(e) => setCourseSearch(e.target.value)}
                  style={{ padding: '6px 10px', borderRadius: '6px', border: '1px solid var(--admin-border)', marginBottom: '10px', fontSize: '12px', background: '#fff' }}
                />
                <div style={{ flex: 1, overflowY: 'auto', maxHeight: '210px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {!selectedStudentId ? (
                    <p style={{ fontSize: '11px', color: 'var(--admin-muted)', textAlign: 'center', marginTop: '30px' }}>Select an advising student above.</p>
                  ) : remainingCatalogCourses.length === 0 ? (
                    <p style={{ fontSize: '11px', color: 'var(--admin-muted)', textAlign: 'center', marginTop: '30px' }}>No remaining courses available.</p>
                  ) : (
                    remainingCatalogCourses.map((c) => (
                      <div key={c._id} style={{ padding: '8px 10px', background: '#fff', border: '1px solid var(--admin-border)', borderRadius: '6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <strong style={{ fontSize: '12px', display: 'block' }}>{c.courseCode}</strong>
                          <span style={{ fontSize: '10px', color: 'var(--admin-muted)' }}>{c.courseName} • {c.creditHours || 4} cr</span>
                        </div>
                        <button type="button" className="btn-secondary" style={{ padding: '3px 8px', fontSize: '10px' }} onClick={() => handleAddCourseToActiveTerm(c)}>+ Add</button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div style={{ border: '1px solid var(--admin-border)', borderRadius: '8px', padding: '12px', background: '#fff', display: 'flex', flexDirection: 'column' }}>
                <h4 style={{ margin: '0 0 8px 0', fontSize: '13px', fontWeight: '650' }}>Mapped in {activeTerm.termName}</h4>
                <div style={{ flex: 1, overflowY: 'auto', maxHeight: '240px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {activeTerm.courses.length === 0 ? (
                    <div style={{ border: '2px dashed var(--admin-border)', borderRadius: '6px', padding: '20px 10px', textAlign: 'center', color: 'var(--admin-muted)', fontSize: '11px', marginTop: '20px' }}>
                      Click <strong>+ Add</strong> from the left bank.
                    </div>
                  ) : (
                    activeTerm.courses.map((tc) => (
                      <div key={tc.courseId} style={{ padding: '8px 10px', background: 'var(--admin-surface-tint)', border: '1px solid var(--admin-border)', borderRadius: '6px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <strong style={{ fontSize: '12px' }}>{tc.courseCode} ({tc.creditHours || 4} cr)</strong>
                          <button type="button" onClick={() => handleRemoveCourseFromTerm(activeTermIndex, tc.courseId)} style={{ background: 'transparent', border: 'none', color: '#e74c3c', cursor: 'pointer', fontSize: '12px', fontWeight: '650' }}>Remove</button>
                        </div>
                        <label style={{ fontSize: '10px', display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
                          <input type="checkbox" checked={tc.isExitExam} onChange={() => handleToggleExitExam(activeTermIndex, tc.courseId)} />
                          Mark as Exit Exam Course
                        </label>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div className="admin-modal-actions" style={{ marginTop: '16px' }}>
              <button type="button" className="btn-secondary" onClick={() => setIsModalOpen(false)}>Cancel</button>
              <button type="button" className="btn-primary" onClick={handleSaveDraft} disabled={actionLoading}>
                {activePlan ? 'Update Draft' : 'Save Draft'}
              </button>
            </div>
          </div>
        </div>
      )}

      {dialogState.isOpen && (
        <div className="admin-modal-backdrop" onClick={() => setDialogState({ ...dialogState, isOpen: false })}>
          <div className="admin-modal-card" style={{ width: '380px', padding: '20px', textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '8px 0 6px 0', fontSize: '16px' }}>{dialogState.title}</h3>
            <p style={{ color: 'var(--admin-body)', fontSize: '13px', marginBottom: '16px' }}>{dialogState.message}</p>
            <div className="admin-modal-actions" style={{ justifyContent: 'center' }}>
              <button type="button" className="btn-primary" onClick={() => { const cb = dialogState.onConfirm; setDialogState({ ...dialogState, isOpen: false }); if (cb) cb(); }}>OK</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}