import React, { useEffect, useState, useCallback } from 'react';
import { advisorService } from '../../services/advisorService';
import '../../components/common/ExtraHours/extraHours.css';

export default function AdvisorGraduationPlansPage() {
  const [students, setStudents] = useState([]);
  const [plans, setPlans] = useState([]);
  const [courses, setCourses] = useState([]);
  const [academicTerms, setAcademicTerms] = useState([]);
  const [studentRecords, setStudentRecords] = useState([]);
  const [approvedExitExams, setApprovedExitExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Search & Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatuses, setSelectedStatuses] = useState([]);
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [modalStatuses, setModalStatuses] = useState([]);

  // Workspace View Mode: 'ROSTER' vs 'BUILDER'
  const [viewMode, setViewMode] = useState('ROSTER'); // 'ROSTER' | 'BUILDER'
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
      const [studentsRes, plansRes, coursesRes, termsRes, exitExamsRes] = await Promise.all([
        advisorService.getAdvisorStudents ? advisorService.getAdvisorStudents() : (advisorService.getAdvisees ? advisorService.getAdvisees() : Promise.resolve([])),
        advisorService.getGraduationPlans ? advisorService.getGraduationPlans() : Promise.resolve([]),
        advisorService.getCourses ? advisorService.getCourses() : Promise.resolve([]),
        advisorService.getAcademicTerms ? advisorService.getAcademicTerms() : Promise.resolve([]),
        advisorService.getExitExamRequests ? advisorService.getExitExamRequests() : Promise.resolve([])
      ]);

      const rawStudents = Array.isArray(studentsRes) ? studentsRes : (studentsRes?.data || []);
      const rawPlans = Array.isArray(plansRes) ? plansRes : (plansRes?.data || []);
      const rawCourses = Array.isArray(coursesRes) ? coursesRes : (coursesRes?.data || []);
      const rawTerms = Array.isArray(termsRes) ? termsRes : (termsRes?.data || []);
      const rawExitExams = Array.isArray(exitExamsRes) ? exitExamsRes : (exitExamsRes?.data || []);

      setStudents(rawStudents);
      setCourses(rawCourses);
      setAcademicTerms(rawTerms);
      setApprovedExitExams(rawExitExams.filter(e => e.status === 'APPROVED'));

      const adviseeStudentIds = new Set(rawStudents.map(s => String(s._id)));
      const visiblePlans = rawPlans.filter(p => {
        const status = p.status?.toUpperCase();
        if (status && status !== 'DRAFT') {
          return true;
        }
        const pStudId = String(p.student?._id || p.student);
        return adviseeStudentIds.has(pStudId) || p.isCreatedByMe === true;
      });

      setPlans(visiblePlans);
    } catch (err) {
      setError(err.message || 'Failed to fetch graduation plans data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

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

  // Dynamic available terms from database AcademicTerms collection
  const availableTermNames = academicTerms.length > 0 
    ? academicTerms.map(t => t.name) 
    : ['Winter 2026', 'Spring 2026', 'Summer 2026', 'Winter 2027', 'Spring 2027', 'Summer 2027'];

  const handleOpenBuilderForStudent = (student, existingPlan = null) => {
    setSelectedStudentId(student._id || student);
    setActivePlan(existingPlan);

    if (existingPlan && existingPlan.plannedTerms && existingPlan.plannedTerms.length > 0) {
      const mappedTerms = existingPlan.plannedTerms.map(t => ({
        termName: t.termName || availableTermNames[0],
        termSeason: t.termSeason || 'WINTER',
        academicYear: t.academicYear || '2025-2026',
        courses: (t.courses || []).map(c => ({
          courseId: c.course?._id || c.course || c.courseId,
          courseCode: c.courseCode,
          creditHours: c.creditHours || 4
        }))
      }));
      setPlannedTerms(mappedTerms);
    } else {
      const defaultTermName = availableTermNames[0];
      setPlannedTerms([
        { termName: defaultTermName, termSeason: 'WINTER', academicYear: '2025-2026', courses: [] }
      ]);
    }
    setActiveTermIndex(0);
    setViewMode('BUILDER');
  };

  const selectedStudentObj = students.find(s => s._id === selectedStudentId) || activePlan?.student;
  const getStudentCreditAllowance = (student) => {
    if (!student) return 28;
    const sem = student.currentSemester;
    const standing = student.academicStanding || 'GOOD_ACADEMIC_STANDING';
    let allowance = sem >= 8 ? 24 : 28;
    if (standing === 'PROBATION') {
      allowance = Math.ceil(allowance * 0.75);
    }
    return allowance;
  };

  const studentCreditLimit = getStudentCreditAllowance(selectedStudentObj);

  const handleAddTermToRoadmap = () => {
    const usedTermNames = new Set(plannedTerms.map(t => t.termName));
    const nextAvailableTerm = availableTermNames.find(t => !usedTermNames.has(t));

    if (!nextAvailableTerm) {
      showAlert('Limit Reached', 'All available academic terms from the database have been added.');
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

  const passedCourseCodes = new Set(
    studentRecords
      .filter(r => (r.status === 'COMPLETED' || r.grade) && !['F', 'FF'].includes(r.grade?.toUpperCase()))
      .map(r => r.courseCode || (typeof r.course === 'object' ? r.course?.courseCode : null))
      .filter(Boolean)
  );

  const handleAddCourseToActiveTerm = (course) => {
    const activeTerm = plannedTerms[activeTermIndex];
    
    // Offering Season check
    const allowedSeasons = (course.offeringSeason || []).map(s => s.toUpperCase());
    const termSeason = (activeTerm.termSeason || '').toUpperCase();
    if (allowedSeasons.length > 0 && !allowedSeasons.includes(termSeason)) {
      showAlert('Offering Season Violation', `Course ${course.courseCode} cannot be assigned to a ${termSeason} term. Allowed seasons: ${course.offeringSeason.join(', ')}.`);
      return;
    }

    // Prerequisite check
    const prereqs = course.prerequisites || [];
    for (const prereqCode of prereqs) {
      const isPassedBefore = passedCourseCodes.has(prereqCode);
      let isScheduledEarlier = false;
      for (let i = 0; i < activeTermIndex; i++) {
        if (plannedTerms[i].courses.some(c => c.courseCode === prereqCode)) {
          isScheduledEarlier = true;
          break;
        }
      }
      if (!isPassedBefore && !isScheduledEarlier) {
        showAlert('Prerequisite Violation', `Prerequisite "${prereqCode}" for course ${course.courseCode} must be completed in prior terms or scheduled in an earlier term tab.`);
        return;
      }
    }

    const currentTermCourses = activeTerm.courses;
    if (currentTermCourses.some(tc => tc.courseId === course._id)) return;

    const currentCredits = currentTermCourses.reduce((sum, c) => sum + (c.creditHours || 4), 0);
    const courseCredits = course.creditHours || 4;

    if (currentCredits + courseCredits > studentCreditLimit) {
      showAlert('Credit Limit Exceeded', `Adding ${course.courseCode} exceeds this student's credit allowance of ${studentCreditLimit} hours for this term.`);
      return;
    }

    const updatedTerms = [...plannedTerms];
    updatedTerms[activeTermIndex].courses = [
      ...currentTermCourses,
      {
        courseId: course._id,
        courseCode: course.courseCode,
        courseName: course.courseName,
        creditHours: courseCredits
      }
    ];
    setPlannedTerms(updatedTerms);
  };

  const handleRemoveCourseFromTerm = (termIdx, courseId) => {
    const updatedTerms = [...plannedTerms];
    updatedTerms[termIdx].courses = updatedTerms[termIdx].courses.filter(tc => tc.courseId !== courseId);
    setPlannedTerms(updatedTerms);
  };

  const handleSaveDraft = async () => {
    if (!selectedStudentId || plannedTerms.every(t => t.courses.length === 0)) {
      showAlert('Validation Error', 'Please select an advising student and map at least one course.');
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
          courses: t.courses.map(c => ({ courseId: c.courseId }))
        }))
      };

      if (activePlan) {
        await advisorService.updateGraduationPlan(activePlan._id, payload);
      } else {
        await advisorService.createGraduationPlan(payload);
      }

      setViewMode('ROSTER');
      setActivePlan(null);
      fetchData();
    } catch (err) {
      showAlert('Error', err.response?.data?.message || err.message || 'Failed to save graduation plan draft');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSaveAndSubmit = async () => {
    if (!selectedStudentId || plannedTerms.every(t => t.courses.length === 0)) {
      showAlert('Validation Error', 'Please select an advising student and map courses.');
      return;
    }

    showConfirm(
      'Save & Submit Graduation Plan',
      'Are you sure you want to submit this plan? All remaining courses must be assigned or covered by approved exit exam requests.',
      async () => {
        try {
          setActionLoading(true);
          const payload = {
            studentId: selectedStudentId,
            plannedTerms: plannedTerms.map(t => ({
              termName: t.termName,
              termSeason: t.termSeason,
              academicYear: t.academicYear,
              courses: t.courses.map(c => ({ courseId: c.courseId }))
            }))
          };

          let targetPlanId = activePlan?._id;
          if (targetPlanId) {
            await advisorService.updateGraduationPlan(targetPlanId, payload);
          } else {
            const createRes = await advisorService.createGraduationPlan(payload);
            targetPlanId = createRes?.data?._id || createRes?._id;
          }

          if (targetPlanId) {
            await advisorService.submitGraduationPlan(targetPlanId);
          }

          setViewMode('ROSTER');
          setActivePlan(null);
          fetchData();
        } catch (err) {
          showAlert('Submission Blocked', err.response?.data?.message || err.message || 'Failed to submit plan.');
        } finally {
          setActionLoading(false);
        }
      }
    );
  };

  const handleDeletePlan = (planId) => {
    showConfirm(
      'Delete Draft Plan',
      'Are you sure you want to delete this draft graduation plan?',
      async () => {
        try {
          setActionLoading(true);
          await advisorService.deleteGraduationPlan(planId);
          fetchData();
        } catch (err) {
          showAlert('Error', err.response?.data?.message || err.message || 'Failed to delete plan');
        } finally {
          setActionLoading(false);
        }
      }
    );
  };

  const assignedCourseCodesInPlan = new Set();
  plannedTerms.forEach(t => {
    t.courses.forEach(c => {
      if (c.courseCode) assignedCourseCodesInPlan.add(c.courseCode);
    });
  });

  const studentApprovedExitCourseIds = new Set(
    approvedExitExams
      .filter(e => {
        const eStudId = e.student?._id || e.student;
        return String(eStudId) === String(selectedStudentId);
      })
      .map(e => String(e.course?._id || e.course))
  );

  const remainingCatalogCourses = courses.filter(c => {
    const code = c.courseCode;
    if (!code) return false;
    if (passedCourseCodes.has(code)) return false;
    if (assignedCourseCodesInPlan.has(code)) return false;
    if (studentApprovedExitCourseIds.has(String(c._id))) return false; // Exclude courses with approved exit exam
    if (selectedStudentObj && c.major && c.major !== 'BOTH' && c.major !== selectedStudentObj.major) {
      return false;
    }
    return code.toLowerCase().includes(courseSearch.toLowerCase()) || c.courseName?.toLowerCase().includes(courseSearch.toLowerCase());
  });

  const activeTerm = plannedTerms[activeTermIndex] || plannedTerms[0];
  const activeTermTotalCredits = activeTerm.courses.reduce((sum, c) => sum + (c.creditHours || 4), 0);
  const activeFiltersCount = selectedStatuses.length;

  let adviseeRows = students
    .filter(student => (student.currentSemester) >= 9 || student.advisingReason === 'Graduation')
    .map(student => {
      const plan = plans.find(p => {
        const pStudId = p.student?._id || p.student?.studentId || p.student;
        return pStudId === student._id || pStudId === student.studentId;
      });
      return {
        studentId: student._id,
        studentObj: student,
        studentName: student.user?.fullName || student.fullName || 'N/A',
        studentCode: student.studentId || 'N/A',
        major: student.major || 'CS',
        semester: student.currentSemester,
        plan: plan || null,
        planStatus: plan ? plan.status : 'NO_PLAN'
      };
    });

  let submittedRows = plans
    .filter(p => p.status && p.status !== 'DRAFT')
    .map(plan => {
      const sObj = plan.student;
      const sId = sObj?._id || sObj;
      return {
        planId: plan._id,
        studentId: sId,
        studentObj: typeof sObj === 'object' ? sObj : { _id: sId, studentId: plan.studentId },
        studentName: sObj?.user?.fullName || sObj?.fullName || plan.studentName || 'Submitted Student',
        studentCode: sObj?.studentId || plan.studentId || 'N/A',
        major: sObj?.major || 'CS',
        semester: sObj?.currentSemester,
        plan: plan,
        planStatus: plan.status
      };
    });

  if (searchQuery.trim()) {
    const q = searchQuery.trim().toLowerCase();
    adviseeRows = adviseeRows.filter(row => row.studentCode.toLowerCase().includes(q) || row.studentName.toLowerCase().includes(q));
    submittedRows = submittedRows.filter(row => row.studentCode.toLowerCase().includes(q) || row.studentName.toLowerCase().includes(q));
  }

  if (selectedStatuses.length > 0) {
    adviseeRows = adviseeRows.filter(row => selectedStatuses.includes(row.planStatus));
    submittedRows = submittedRows.filter(row => selectedStatuses.includes(row.planStatus));
  }

  const tableActionButtonStyle = { width: '110px', minWidth: '110px', textAlign: 'center', justifyContent: 'center' };
  const trashIconSvg = (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ verticalAlign: 'middle' }}>
      <polyline points="3 6 5 6 21 6"></polyline>
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
    </svg>
  );

  // BUILDER VIEW
  if (viewMode === 'BUILDER') {
    const isReadOnly = activePlan && activePlan.status !== 'DRAFT';

    return (
      <div className="extra-hours-container" style={{ gap: '12px' }}>
        <div className="extra-hours-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '4px' }}>
          <div>
            <h2 style={{ fontSize: '18px', margin: '0 0 2px 0' }}>
              {activePlan ? (isReadOnly ? 'View Graduation Plan (Read-Only)' : 'Edit Graduation Plan Draft') : 'Create Graduation Plan Workspace'}
            </h2>
            <p style={{ fontSize: '12px', margin: 0 }}>
              {isReadOnly ? `Plan status: ${activePlan.status}.` : 'Map remaining courses across terms. Courses with approved exit exam requests are automatically excluded.'}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button type="button" className="btn-secondary" onClick={() => setViewMode('ROSTER')}>Close</button>
            {!isReadOnly && (
              <>
                <button type="button" className="btn-secondary" onClick={handleSaveDraft} disabled={actionLoading}>Save Draft</button>
                <button type="button" className="btn-primary" onClick={handleSaveAndSubmit} disabled={actionLoading}>Submit Plan</button>
              </>
            )}
            {activePlan && activePlan.status === 'DRAFT' && (
              <button type="button" className="btn-secondary" style={{ color: '#e74c3c', borderColor: '#f1caca', background: '#fff8f8', padding: '0 10px' }} onClick={() => { setViewMode('ROSTER'); handleDeletePlan(activePlan._id); }}>
                {trashIconSvg}
              </button>
            )}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '12px', marginBottom: '8px' }}>
          <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: '2px', margin: 0 }}>
            <label className="review-meta-label" style={{ fontSize: '11px' }}>Selected Senior Student</label>
            <input type="text" readOnly value={selectedStudentObj ? `${selectedStudentObj.user?.fullName || selectedStudentObj.fullName || 'Student'} (ID: ${selectedStudentObj.studentId || selectedStudentObj._id})` : selectedStudentId} style={{ padding: '8px 10px', borderRadius: '6px', border: '1px solid var(--admin-border)', fontSize: '12px', background: '#f7f7f5' }} />
          </div>

          <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: '2px', margin: 0 }}>
            <label className="review-meta-label" style={{ fontSize: '11px' }}>Roadmap Term Tabs</label>
            <div className="term-tabs-row">
              {plannedTerms.map((term, idx) => (
                <button key={idx} type="button" onClick={() => setActiveTermIndex(idx)} className={`term-tab-btn ${idx === activeTermIndex ? 'active' : ''}`}>
                  {term.termName} ({term.courses.length})
                </button>
              ))}
              {!isReadOnly && (
                <button type="button" onClick={handleAddTermToRoadmap} className="btn-secondary term-add-btn">+ Add Term</button>
              )}
            </div>
          </div>
        </div>

        <div className="active-term-bar">
          <div className="active-term-selector">
            <span className="active-term-label">Active Term:</span>
            <select
              className="grad-select-control"
              style={{ padding: '4px 8px', fontSize: '12px' }}
              value={activeTerm.termName}
              disabled={isReadOnly}
              onChange={(e) => {
                const val = e.target.value;
                const usedTermNames = plannedTerms.map((t, i) => i === activeTermIndex ? null : t.termName);
                if (usedTermNames.includes(val)) {
                  showAlert('Duplicate Term', 'This term is already selected.');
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
            >
              {availableTermNames.map((tName) => (
                <option key={tName} value={tName}>{tName}</option>
              ))}
            </select>
          </div>
          <div className="active-term-metrics">
            <span className="badge-hours">{activeTermTotalCredits} / {studentCreditLimit} Credits limit</span>
            {!isReadOnly && plannedTerms.length > 1 && (
              <button type="button" onClick={() => handleRemoveTerm(activeTermIndex)} className="btn-danger term-remove-btn">Remove Term</button>
            )}
          </div>
        </div>

        <div className="grad-modal-split-grid" style={{ minHeight: '320px' }}>
          {!isReadOnly && (
            <div className="course-bank-panel">
              <h4>Remaining Courses Bank</h4>
              <input type="text" placeholder="Search remaining courses..." value={courseSearch} onChange={(e) => setCourseSearch(e.target.value)} className="grad-search-input" />
              <div className="course-list-scroll" style={{ maxHeight: '240px' }}>
                {remainingCatalogCourses.length === 0 ? (
                  <p className="bank-placeholder" style={{ marginTop: '40px' }}>No remaining courses available.</p>
                ) : (
                  remainingCatalogCourses.map((c) => (
                    <div key={c._id} className="catalog-course-card">
                      <div>
                        <strong>{c.courseCode}</strong>
                        <span className="sub-text">{c.courseName} • {c.creditHours || 4} cr | Seasons: {(c.offeringSeason || []).join(', ') || 'Any'}</span>
                      </div>
                      <button type="button" className="btn-secondary btn-sm-action" onClick={() => handleAddCourseToActiveTerm(c)}>+ Add</button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          <div className="mapped-term-panel" style={{ gridColumn: isReadOnly ? '1 / span 2' : 'auto' }}>
            <h4>Mapped in {activeTerm.termName} ({activeTerm.termSeason})</h4>
            <div className="course-list-scroll" style={{ maxHeight: '260px' }}>
              {activeTerm.courses.length === 0 ? (
                <div className="mapped-empty-box" style={{ padding: '30px 16px', marginTop: '10px' }}>No courses mapped to this term.</div>
              ) : (
                activeTerm.courses.map((tc) => (
                  <div key={tc.courseId} className="mapped-course-card">
                    <div className="mapped-course-header">
                      <strong>{tc.courseCode}</strong>
                      {!isReadOnly && (
                        <button
                          type="button"
                          onClick={() => handleRemoveCourseFromTerm(activeTermIndex, tc.courseId)}
                          className="remove-course-btn"
                          title="Remove course"
                        >
                          {trashIconSvg}
                        </button>
                      )}
                    </div>
                    <span className="sub-text" style={{ fontSize: '11px', color: 'var(--admin-muted)' }}>{tc.creditHours || 4} credits</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {dialogState.isOpen && (
          <div className="admin-modal-backdrop" onClick={() => setDialogState({ ...dialogState, isOpen: false })}>
            <div className="admin-modal-card alert-modal-card" onClick={(e) => e.stopPropagation()}>
              <h3>{dialogState.title}</h3>
              <p>{dialogState.message}</p>
              <div className="admin-modal-actions" style={{ justifyContent: 'center' }}>
                <button type="button" className="btn-primary" onClick={() => { const cb = dialogState.onConfirm; setDialogState({ ...dialogState, isOpen: false }); if (cb) cb(); }}>OK</button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ROSTER VIEW
  return (
    <div className="extra-hours-container" style={{ gap: '14px' }}>
      <div className="extra-hours-header" style={{ marginBottom: '0' }}>
        <h2>Student Graduation Plans Dashboard</h2>
        <p>Manage senior advising students eligible for graduation plans (Table 1) and view submitted institutional plans (Table 2).</p>
      </div>

      <form onSubmit={(e) => { e.preventDefault(); fetchData(); }} className="extra-hours-toolbar">
        <div className="search-input-group">
          <input type="text" placeholder="Search by student ID or name..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
          <button type="submit" className="btn-secondary">Search</button>
        </div>
        <div className="filter-group">
          <button type="button" className="btn-secondary all-filters-btn" onClick={() => { setModalStatuses([...selectedStatuses]); setIsFilterModalOpen(true); }}>
            All Filters {activeFiltersCount > 0 && <span className="filter-badge-count">{activeFiltersCount}</span>}
          </button>
        </div>
      </form>

      {(searchQuery || selectedStatuses.length > 0) && (
        <div className="active-filters-bar">
          <span className="active-filters-label">Active Filters:</span>
          {searchQuery && <span className="filter-chip">Search: {searchQuery}<button type="button" onClick={() => setSearchQuery('')}>×</button></span>}
          {selectedStatuses.map((status) => (
            <span key={status} className="filter-chip">Status: {status}<button type="button" onClick={() => setSelectedStatuses(selectedStatuses.filter(s => s !== status))}>×</button></span>
          ))}
          <button type="button" className="clear-all-filters" onClick={() => { setSearchQuery(''); setSelectedStatuses([]); }}>Clear All</button>
        </div>
      )}

      {error && <div className="admin-alert-error">{error}</div>}

      {/* TABLE 1: Eligible Advising Students Roster */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', margin: 0 }}>
        <h3 style={{ margin: 0, fontSize: '14px', fontWeight: '650', color: 'var(--admin-ink)' }}>
          Eligible Senior Advising Students Roster ({adviseeRows.length})
        </h3>
        <div className="admin-table-wrapper">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Student</th>
                <th>Major & Semester</th>
                <th>Plan Status</th>
                <th>Remaining Credits</th>
                <th className="text-right" style={{ width: '150px' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="5" className="text-center">Loading eligible seniors roster...</td></tr>
              ) : adviseeRows.length === 0 ? (
                <tr>
                  <td colSpan="5">
                    <div className="empty-state-box">
                      <p style={{ margin: 0 }}>No eligible senior advising students found.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                adviseeRows.map((row) => {
                  const planStatus = row.planStatus;
                  const hasDraft = planStatus === 'DRAFT';
                  const isSubmittedOrLocked = planStatus && planStatus !== 'NO_PLAN' && !hasDraft;
                  let actionLabel = 'Create Plan';
                  let actionClassName = 'btn-primary';
                  if (hasDraft) { actionLabel = 'Edit Plan'; actionClassName = 'btn-secondary'; }
                  else if (isSubmittedOrLocked) { actionLabel = 'View Plan'; actionClassName = 'btn-secondary'; }

                  return (
                    <tr key={row.studentId} className="clickable-row" onClick={() => handleOpenBuilderForStudent(row.studentObj, row.plan)} title={`Click to ${actionLabel.toLowerCase()}`}>
                      <td>
                        <strong>{row.studentName}</strong>
                        <span className="sub-text">ID: {row.studentCode}</span>
                      </td>
                      <td>{row.major} • Sem {row.semester}</td>
                      <td><span className={`status-badge status-${planStatus.toLowerCase()}`}>{planStatus}</span></td>
                      <td><span className="badge-hours">{row.plan ? `${row.plan.totalRemainingCredits} credits` : 'Unassigned'}</span></td>
                      <td className="text-right" onClick={(e) => e.stopPropagation()}>
                        <button type="button" className={actionClassName} style={tableActionButtonStyle} onClick={() => handleOpenBuilderForStudent(row.studentObj, row.plan)}>
                          {actionLabel}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* TABLE 2: Submitted Graduation Plans Across Institution */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', margin: 0 }}>
        <h3 style={{ margin: 0, fontSize: '14px', fontWeight: '650', color: 'var(--admin-ink)' }}>
          All Submitted Graduation Plans ({submittedRows.length})
        </h3>
        <div className="admin-table-wrapper">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Student</th>
                <th>Major & Semester</th>
                <th>Plan Status</th>
                <th>Remaining Credits</th>
                <th className="text-right" style={{ width: '150px' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="5" className="text-center">Loading submitted plans...</td></tr>
              ) : submittedRows.length === 0 ? (
                <tr>
                  <td colSpan="5">
                    <div className="empty-state-box">
                      <p style={{ margin: 0 }}>No submitted graduation plans found.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                submittedRows.map((row) => (
                  <tr key={row.planId} className="clickable-row" onClick={() => handleOpenBuilderForStudent(row.studentObj, row.plan)} title="View submitted plan">
                    <td>
                      <strong>{row.studentName}</strong>
                      <span className="sub-text">ID: {row.studentCode}</span>
                    </td>
                    <td>{row.major} • Sem {row.semester}</td>
                    <td><span className={`status-badge status-${row.planStatus.toLowerCase()}`}>{row.planStatus}</span></td>
                    <td><span className="badge-hours">{row.plan ? `${row.plan.totalRemainingCredits} credits` : 'N/A'}</span></td>
                    <td className="text-right" onClick={(e) => e.stopPropagation()}>
                      <button type="button" className="btn-secondary" style={tableActionButtonStyle} onClick={() => handleOpenBuilderForStudent(row.studentObj, row.plan)}>
                        View Plan
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Filters Modal */}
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
                  {['NO_PLAN', 'DRAFT', 'SUBMITTED', 'REJECTED', 'ACCEPTED'].map((status) => (
                    <label key={status} className="filter-checkbox-item">
                      <input type="checkbox" checked={modalStatuses.includes(status)} onChange={() => {
                        if (modalStatuses.includes(status)) setModalStatuses(modalStatuses.filter(s => s !== status));
                        else setModalStatuses([...modalStatuses, status]);
                      }} />
                      <span>{status}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
            <div className="admin-modal-actions">
              <button type="button" className="btn-secondary" onClick={() => setModalStatuses([])}>Clear All</button>
              <button type="button" className="btn-primary" onClick={() => { setSelectedStatuses(modalStatuses); setIsFilterModalOpen(false); }}>Apply Filters</button>
            </div>
          </div>
        </div>
      )}

      {dialogState.isOpen && (
        <div className="admin-modal-backdrop" onClick={() => setDialogState({ ...dialogState, isOpen: false })}>
          <div className="admin-modal-card alert-modal-card" onClick={(e) => e.stopPropagation()}>
            <h3>{dialogState.title}</h3>
            <p>{dialogState.message}</p>
            <div className="admin-modal-actions" style={{ justifyContent: 'center' }}>
              <button type="button" className="btn-primary" onClick={() => { const cb = dialogState.onConfirm; setDialogState({ ...dialogState, isOpen: false }); if (cb) cb(); }}>OK</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}