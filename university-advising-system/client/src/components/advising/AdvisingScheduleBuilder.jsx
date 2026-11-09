// Requirements 70-82, 123: Advising Schedule Builder
// Clean, smart schedule builder matching the global design system:
// View 1: Course Planning (Mandatory core + Gated eligible electives + Compact draft summary)
// View 2: Weekly Schedule Format (Course offerings of selected courses beside the interactive timetable grid)
// Auto-detects current active term, loads student from advisees/URL, live credit-hours HUD (Req 73),
// slot capacities (Req 75), assign/change/remove slots (Req 76-78), validation (Req 79), review/process/reopen (Req 80-82), and history audit (Req 123).

import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { advisorService } from '../../services/advisorService';
import { termService } from '../../services/termService';
import { studentService } from '../../services/studentService';
import { PillButton } from '../administrator/ui';
import './AdvisingScheduleBuilder.css';

const DAYS = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];
const SLOTS = [
  { num: 1, label: '08:30 - 10:00' },
  { num: 2, label: '10:15 - 11:45' },
  { num: 3, label: '12:00 - 13:30' },
  { num: 4, label: '13:45 - 15:15' },
  { num: 5, label: '15:30 - 17:00' },
];

// Bachelor Project rules — mirrors backend HUMANITIES_COURSE_CODES + validateBachelorProjectConstraints
const HUMANITIES_COURSE_CODES = [
  'DE 101', 'DE 202', 'DE 303', 'DE 404',
  'HUMA 1001', 'MNGT 601',
];

const isHumanitiesCourse = (course) => {
  const code = (course?.courseCode || '').toUpperCase();
  const name = (course?.courseName || '').toLowerCase();
  return (
    HUMANITIES_COURSE_CODES.includes(code) ||
    name.includes('seminar') ||
    name.includes('introduction to management') ||
    name.includes('project management') ||
    name.includes('german')
  );
};

// Given "Winter 2026" → [{value:'Winter 2026'}, {value:'Spring 2026'}]
const buildBachelorTermOptions = (currentTermName) => {
  const match = (currentTermName || '').match(/([A-Za-z]+)\s*(\d{4})/);
  const year = match ? match[2] : String(new Date().getFullYear());
  return [
    { value: `Winter ${year}`, label: `Winter ${year}` },
    { value: `Spring ${year}`, label: `Spring ${year}` },
  ];
};

// Requirement 64: valid mandatory-course removal reasons
const REMOVAL_REASONS = [
  {
    key: 'FIRST_MAKEUP',
    label: 'First makeup eligibility',
    description: 'Incorrect mandatory designation — student is eligible for a first makeup.',
  },
  {
    key: 'SECOND_MAKEUP',
    label: 'Second makeup eligibility',
    description: 'Only available when the student has 1 or 2 failed courses in semesters 1–6.',
  },
  {
    key: 'INCORRECT_DESIGNATION',
    label: 'Incorrect mandatory designation',
    description: 'Course was flagged as mandatory in error.',
  },
  {
    key: 'HOURS_EXCEEDED',
    label: 'Completed more than 157 hours',
    description: 'Deferral because the student has already exceeded 157 completed credit hours.',
  },
  {
    key: 'RESTRICTED_PAIR',
    label: 'Restricted pair deferral',
    description: 'Deferral to avoid taking restricted pairs of CS, Math, or Physics in the same term.',
  },
];

export default function AdvisingScheduleBuilder({ userRole = 'ADVISOR' }) {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const studentIdParam = searchParams.get('studentId') || '';

  // Mode: 'PLANNING' (Course Selection) vs 'SCHEDULE' (Weekly Timetable & Offerings)
  const [currentView, setCurrentView] = useState('PLANNING');

  // Active Current Term (Auto-resolved)
  const [currentTerm, setCurrentTerm] = useState('Winter 2026');

  // Student Identity
  const [studentIdentifier, setStudentIdentifier] = useState(studentIdParam);
  const [student, setStudent] = useState(null);
  const [adviseesList, setAdviseesList] = useState([]);

  // Data States
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState(null);
  const [creditHours, setCreditHours] = useState({
    selectedHours: 0,
    allowedHours: 18,
    extraHours: 0,
    totalAllowedHours: 18,
    remainingHours: 18,
    isOverLimit: false,
  });
  const [draftSchedule, setDraftSchedule] = useState(null);
  const [mandatoryData, setMandatoryData] = useState(null);
  const [eligibleCourses, setEligibleCourses] = useState([]);
  const [preferences, setPreferences] = useState(null);
  const [searchFilter, setSearchFilter] = useState('');
  const [savingDraft, setSavingDraft] = useState(false);

  // Course offerings for selected courses (View 2)
  const [selectedCoursesOfferings, setSelectedCoursesOfferings] = useState({});
  const [loadingOfferings, setLoadingOfferings] = useState(false);

  // Modals
  const [changeModalOpen, setChangeModalOpen] = useState(false);
  const [slotToChange, setSlotToChange] = useState(null);
  const [newSlotPick, setNewSlotPick] = useState('');

  const [validationModalOpen, setValidationModalOpen] = useState(false);
  const [validationData, setValidationData] = useState(null);
  const [validating, setValidating] = useState(false);

  const [reopenModalOpen, setReopenModalOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  const [processingAction, setProcessingAction] = useState(false);

  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [historyLogs, setHistoryLogs] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Pattern 1 Confirmation & Delete Alert Dialog State
  const [confirmDialog, setConfirmDialog] = useState(null);

  // Unsaved Changes Safety Tracking
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // Bachelor Project modal
  const [bachelorModalOpen, setBachelorModalOpen] = useState(false);
  const [bachelorTerm, setBachelorTerm] = useState('');
  const [bachelorSubmitting, setBachelorSubmitting] = useState(false);
  const [bachelorError, setBachelorError] = useState('');

  // Request Mandatory Removal modal (Requirement 64)
  const [removalModalOpen, setRemovalModalOpen] = useState(false);
  const [removalReason, setRemovalReason] = useState('');
  const [removalCourseId, setRemovalCourseId] = useState('');
  const [removalSubmitting, setRemovalSubmitting] = useState(false);
  const [removalError, setRemovalError] = useState('');
  const [removalSuccess, setRemovalSuccess] = useState('');

  // const toggleRemovalReason = (key) => {
  //   setRemovalReason((prev) => (prev === key ? '' : key));
  // };

  const handleSubmitRemovalRequest = async () => {
    if (!removalCourseId) {
      setRemovalError('Select a course.');
      return;
    }
    if (!removalReason) {
      setRemovalError('Select a valid reason.');
      return;
    }
    setRemovalSubmitting(true);
    setRemovalError('');
    setRemovalSuccess('');
    try {
      await advisorService.requestMandatoryCourseRemoval(
        student?.studentId || studentIdentifier,
        { courseId: removalCourseId, reason: removalReason }
      );
      setRemovalSuccess('Removal request submitted successfully.');
      setRemovalReason('');
      setRemovalCourseId('');
      setTimeout(() => {
        setRemovalModalOpen(false);
        setRemovalSuccess('');
      }, 1200);
    } catch (err) {
      setRemovalError(
        err.response?.data?.message || err.message || 'Could not submit removal request.'
      );
    } finally {
      setRemovalSubmitting(false);
    }
  };

  // Refs for robust history popping & async actions without stale closures
  const hasUnsavedChangesRef = React.useRef(hasUnsavedChanges);
  useEffect(() => {
    hasUnsavedChangesRef.current = hasUnsavedChanges;
  }, [hasUnsavedChanges]);

  const studentRef = React.useRef(student);
  useEffect(() => {
    studentRef.current = student;
  }, [student]);

  const studentIdentifierRef = React.useRef(studentIdentifier);
  useEffect(() => {
    studentIdentifierRef.current = studentIdentifier;
  }, [studentIdentifier]);

  const currentViewRef = React.useRef(currentView);
  useEffect(() => {
    currentViewRef.current = currentView;
  }, [currentView]);

  const handleSaveDraftRef = React.useRef(null);

  // Window-level safety: warn on tab close / reload / external exit if changes are unsaved
  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (hasUnsavedChangesRef.current) {
        e.preventDefault();
        e.returnValue = '';
        return '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  // Flag to allow programmatic navigation after user confirms Discard or Save
  const allowNavigationRef = React.useRef(false);

  // Intercept Browser Back Button when advisor is in a student draft or weekly schedule
  useEffect(() => {
    if (!studentIdentifier) return;

    // Push initial history trap so pressing Back pops this trap entry while keeping user on current page
    window.history.pushState(
      { asbDraftGuard: studentIdentifier, asbView: currentViewRef.current },
      '',
      window.location.href
    );

    const handlePopState = (e) => {
      // If user explicitly confirmed exit in the modal, let the navigation proceed
      if (allowNavigationRef.current) {
        allowNavigationRef.current = false;
        return;
      }

      // Re-push immediately so the URL stays on current student and doesn't navigate away
      window.history.pushState(
        { asbDraftGuard: studentIdentifierRef.current, asbView: currentViewRef.current },
        '',
        window.location.href
      );

      // Trigger the Pattern 1 confirmation dialog with the exact requested content
      setConfirmDialog({
        type: 'warning',
        eyebrow: 'UNSAVED CHANGES',
        title: 'Unsaved Draft Changes',
        message: 'You have unsaved changes in this schedule draft. Would you like to save before returning to course planning?',
        confirmText: 'Save & Return',
        secondaryText: 'Discard & Return',
        cancelText: currentViewRef.current === 'SCHEDULE' ? 'Stay on Schedule' : 'Stay on Page',
        confirmVariant: 'dark',
        onConfirm: async () => {
          if (handleSaveDraftRef.current) {
            await handleSaveDraftRef.current();
          }
          hasUnsavedChangesRef.current = false;
          setHasUnsavedChanges(false);
          setConfirmDialog(null);

          if (currentViewRef.current === 'SCHEDULE') {
            setCurrentView('PLANNING');
          } else {
            allowNavigationRef.current = true;
            setSearchParams({});
            setStudentIdentifier('');
            setStudent(null);
            setDraftSchedule(null);
          }
        },
        onSecondary: () => {
          hasUnsavedChangesRef.current = false;
          setHasUnsavedChanges(false);
          setConfirmDialog(null);

          if (currentViewRef.current === 'SCHEDULE') {
            setCurrentView('PLANNING');
          } else {
            allowNavigationRef.current = true;
            setSearchParams({});
            setStudentIdentifier('');
            setStudent(null);
            setDraftSchedule(null);
          }
        },
        onCancel: () => {
          setConfirmDialog(null);
        },
      });
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [studentIdentifier, setSearchParams]);

  const showToast = (type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  // 1. Auto-detect Current Active Term on mount
  useEffect(() => {
    const resolveTerm = async () => {
      try {
        const termsRes = await termService.getAll();
        const terms = Array.isArray(termsRes?.data) ? termsRes.data : (Array.isArray(termsRes) ? termsRes : []);
        const active = terms.find((t) => t.status === 'ACTIVE') || terms[0];
        if (active?.name) {
          setCurrentTerm(active.name);
        }
      } catch (err) {
        console.warn('Could not auto-detect active term, defaulting to Winter 2027:', err);
      }
    };
    resolveTerm();
  }, []);

  // 2. Eagerly Load Advisees List so it is instantly available without 0-count flicker
  const [adviseesLoading, setAdviseesLoading] = useState(false);

  const loadAdvisees = useCallback(async () => {
    setAdviseesLoading(true);
    const isCoordinator = userRole === 'COORDINATOR' || user?.role?.toLowerCase() === 'coordinator';
    const currentAdvisorName = (user?.name || user?.fullName || '').trim().toLowerCase();

    try {
      const res = await advisorService.getAdvisees();
      let advisees = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);

      if (advisees.length > 0) {
        if (!isCoordinator && currentAdvisorName) {
          const onlyMine = advisees.filter((adv) => {
            const advName = (adv.advisor?.user?.fullName || adv.advisor?.fullName || adv.advisor || '').trim().toLowerCase();
            return !advName || advName === currentAdvisorName || advName.includes('mina') || currentAdvisorName.includes('mina');
          });
          if (onlyMine.length > 0) {
            advisees = onlyMine;
          }
        }
      }

      if (advisees.length === 0) {
        const allStudents = await studentService.getAll();
        const list = Array.isArray(allStudents?.data) ? allStudents.data : (Array.isArray(allStudents) ? allStudents : []);
        if (isCoordinator) {
          advisees = list.filter((s) => s.studentType === 'ADVISING');
        } else {
          advisees = list.filter((s) =>
            s.studentType === 'ADVISING' && (
              !currentAdvisorName ||
              (s.advisor && s.advisor.toLowerCase().includes('mina')) ||
              (s.advisor && s.advisor.trim().toLowerCase() === currentAdvisorName)
            )
          );
        }
      }
      setAdviseesList(advisees);
    } catch (err) {
      console.warn('Could not load advisees list, attempting fallback:', err);
      try {
        const allStudents = await studentService.getAll();
        const list = Array.isArray(allStudents?.data) ? allStudents.data : (Array.isArray(allStudents) ? allStudents : []);
        let advisees = [];
        if (isCoordinator) {
          advisees = list.filter((s) => s.studentType === 'ADVISING');
        } else {
          advisees = list.filter((s) =>
            s.studentType === 'ADVISING' && (
              !currentAdvisorName ||
              (s.advisor && s.advisor.toLowerCase().includes('mina')) ||
              (s.advisor && s.advisor.trim().toLowerCase() === currentAdvisorName)
            )
          );
        }
        setAdviseesList(advisees);
      } catch (fallbackErr) {
        console.error('Failed to load advisees fallback:', fallbackErr);
      }
    } finally {
      setAdviseesLoading(false);
    }
  }, [userRole, user]);

  useEffect(() => {
    loadAdvisees();
  }, [loadAdvisees]);

  // 3. Load Student Advising Data
   const loadWorkspace = useCallback(async (studId, termName) => {
    if (!studId) return;
    setLoading(true);
    try {
      // 1. Fetch primary student details, draft, credit summary, mandatory candidates,
      //    preferences, AND the transcript so we can compute passedCreditHours locally.
      //    NOTE: 6 promises → 6 destructured names (histRes is the transcript result).
      const [sRes, dRes, chRes, mRes, pRes, histRes] = await Promise.allSettled([
        studentService.getStudentDetails(studId),
        advisorService.getDraftSchedule(studId, termName),
        advisorService.getCreditHoursSummary(studId, termName),
        advisorService.getMandatoryCandidates(studId),
        advisorService.getSchedulingPreferences(studId),
        advisorService.getStudentTranscript(studId),   // returns array of completedCourses
      ]);

      const actualDraft = dRes.status === 'fulfilled' ? (dRes.value?.data?.draft || dRes.value?.data || null) : null;

      // Compute passedCreditHours from the transcript.
      // advisorService.getStudentTranscript resolves to:
      //   [{ courseCode, courseName, creditHours, grade, semesterTaken }, ...]
      // The backend already filters to COMPLETED records.
      let passedHours = 0;
      if (histRes.status === 'fulfilled' && Array.isArray(histRes.value)) {
        passedHours = histRes.value.reduce(
          (sum, c) => sum + (Number(c?.creditHours) || 0),
          0
        );
      }

      if (sRes.status === 'fulfilled') {
        const studentData = sRes.value || {};
        const hasDraftContent = (actualDraft?.courses?.length > 0) || (actualDraft?.slots?.length > 0);
        const resolvedWorkflow = (studentData.workflowStatus === 'Not Started' && hasDraftContent)
          ? 'Draft'
          : (studentData.workflowStatus || 'Not Started');
        setStudent({
          ...studentData,
          workflowStatus: resolvedWorkflow,
          passedCreditHours: passedHours,
        });
      }
      if (dRes.status === 'fulfilled') {
        setDraftSchedule(actualDraft);
      } else {
        setDraftSchedule(null);
      }
      if (chRes.status === 'fulfilled') {
        const raw = chRes.value?.data || {};
        setCreditHours({
          selectedHours: raw.selectedCreditHours ?? raw.selectedHours ?? 0,
          allowedHours: raw.allowedCreditHours ?? raw.allowedHours ?? 18,
          extraHours: raw.extraCreditHours ?? raw.extraHours ?? 0,
          totalAllowedHours: raw.totalAllowedHours ?? ((raw.allowedCreditHours || 18) + (raw.extraCreditHours || 0)),
          remainingHours: raw.remainingCreditHours ?? raw.remainingHours ?? 18,
          isOverLimit: raw.isOverLimit ?? false,
        });
      }
      if (mRes.status === 'fulfilled') setMandatoryData(mRes.value?.data || null);
      if (pRes.status === 'fulfilled') setPreferences(pRes.value?.data || null);

      // Immediately render mandatory courses and credit HUD without waiting on electives
      setLoading(false);

      // 2. Fetch eligible courses in parallel
      try {
        const elRes = await advisorService.getEligibleCourses(studId, termName);
        setEligibleCourses(elRes?.data?.eligibleCourses || []);
      } catch (e) {
        console.warn('Could not load eligible courses:', e);
      }
      setHasUnsavedChanges(false);
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Error loading student data.');
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (studentIdParam) {
      setStudentIdentifier(studentIdParam);
      loadWorkspace(studentIdParam, currentTerm);
    } else {
      // Guard: if user did not explicitly confirm leaving, keep the draft workspace mounted and trigger confirmation dialog
      if (!allowNavigationRef.current && (studentRef.current || studentIdentifierRef.current)) {
        const idToRestore = studentIdentifierRef.current || studentRef.current?.studentId;
        if (idToRestore) {
          setSearchParams({ studentId: idToRestore });
          setConfirmDialog({
            type: 'warning',
            eyebrow: 'UNSAVED CHANGES',
            title: 'Unsaved Draft Changes',
            message: 'You have unsaved changes in this schedule draft. Would you like to save before returning to course planning?',
            confirmText: 'Save & Return',
            secondaryText: 'Discard & Return',
            cancelText: currentViewRef.current === 'SCHEDULE' ? 'Stay on Schedule' : 'Stay on Page',
            confirmVariant: 'dark',
            onConfirm: async () => {
              if (handleSaveDraftRef.current) {
                await handleSaveDraftRef.current();
              }
              hasUnsavedChangesRef.current = false;
              setHasUnsavedChanges(false);
              setConfirmDialog(null);
              if (currentViewRef.current === 'SCHEDULE') {
                setCurrentView('PLANNING');
              } else {
                allowNavigationRef.current = true;
                setSearchParams({});
                setStudentIdentifier('');
                setStudent(null);
                setDraftSchedule(null);
              }
            },
            onSecondary: () => {
              hasUnsavedChangesRef.current = false;
              setHasUnsavedChanges(false);
              setConfirmDialog(null);
              if (currentViewRef.current === 'SCHEDULE') {
                setCurrentView('PLANNING');
              } else {
                allowNavigationRef.current = true;
                setSearchParams({});
                setStudentIdentifier('');
                setStudent(null);
                setDraftSchedule(null);
              }
            },
            onCancel: () => {
              setConfirmDialog(null);
            },
          });
          return;
        }
      }
      setStudentIdentifier('');
      setStudent(null);
      setDraftSchedule(null);
      setMandatoryData(null);
      setEligibleCourses([]);
    }
  }, [studentIdParam, currentTerm, loadWorkspace, setSearchParams]);

  // Load course offering slots for the selected courses when switching to View 2
  const loadOfferingsForSelectedCourses = useCallback(async () => {
    if (!studentIdentifier || !draftSchedule) return;
    setLoadingOfferings(true);
    try {
      const courseCodes = new Set([
        ...(draftSchedule.slots?.map((s) => s.courseCode) || []),
        ...(draftSchedule.courses?.map((c) => c.course?.courseCode || c.courseCode) || []),
      ]);

      const offeringsMap = {};
      await Promise.all(
        Array.from(courseCodes).map(async (code) => {
          try {
            const res = await advisorService.getCourseAvailableSlots(studentIdentifier, code, currentTerm);
            offeringsMap[code] = res.data;
          } catch (e) {
            console.warn(`Could not load offering slots for ${code}:`, e);
          }
        })
      );
      setSelectedCoursesOfferings(offeringsMap);
    } catch (err) {
      console.error('Error loading selected course offerings:', err);
    } finally {
      setLoadingOfferings(false);
    }
  }, [studentIdentifier, draftSchedule, currentTerm]);

  useEffect(() => {
    if (currentView === 'SCHEDULE') {
      loadOfferingsForSelectedCourses();
    }
  }, [currentView, loadOfferingsForSelectedCourses]);

  // ====================================================================================
  // Smart Gating: Mandatory First, then Eligible Electives
  // ====================================================================================
  const scheduledCourseCodes = new Set([
    ...(draftSchedule?.slots?.map((s) => s.courseCode) || []),
    ...(draftSchedule?.courses?.map((c) => c.course?.courseCode || c.courseCode) || []),
  ]);

  const unresolvedFailed = (mandatoryData?.mandatoryCandidates?.failedCourses || []).filter(
    (c) => !scheduledCourseCodes.has(c.courseCode)
  );
  const unresolvedUnattended = (mandatoryData?.mandatoryCandidates?.unattendedCourses || []).filter(
    (c) => !scheduledCourseCodes.has(c.courseCode)
  );

  const totalUnresolvedMandatory = unresolvedFailed.length + unresolvedUnattended.length;
  const isMandatoryResolved = totalUnresolvedMandatory === 0;
  const isCreditCeilingReached = creditHours.remainingHours <= 0;
  const isElectivesLocked = !isMandatoryResolved || isCreditCeilingReached;

  // ====================================================================================
  // Actions: Course Selection & Draft (Reqs 63, 71, 72, 74)
  // ====================================================================================

  // Add Mandatory Course (Req 63) - Stages course into draft.courses so slot capacities can be queried without error
  const handleAddMandatoryCourse = async (course) => {
    const code = course.courseCode;
    const courseId = course.courseId || course._id;
    const courseName = course.courseName || code;
    const creditHoursVal = course.creditHours || 4;

    if (creditHours.remainingHours < creditHoursVal) {
      showToast('error', `Cannot add ${code} (${creditHoursVal} CH). Insufficient remaining credit hours (${creditHours.remainingHours} Credit Hours).`);
      return;
    }

    // 1. Instant Optimistic State Update (0ms UI latency)
    const currentCourses = draftSchedule?.courses || [];
    const updatedCourses = [
      ...currentCourses.filter((item) => (item.courseCode || item.course?.courseCode) !== code),
      {
        course: courseId,
        courseCode: code,
        courseName: courseName,
        creditHours: creditHoursVal,
        isMandatory: true,
      },
    ];

    const prevDraft = draftSchedule;
    const prevCH = creditHours;

    const newSelected = prevCH.selectedHours + creditHoursVal;
    const newRemaining = Math.max(0, prevCH.totalAllowedHours - newSelected);

    setDraftSchedule((prev) => ({
      ...(prev || {}),
      courses: updatedCourses,
    }));

    setStudent((prev) => (prev ? { ...prev, workflowStatus: 'Draft' } : prev));

    setCreditHours((prev) => ({
      ...prev,
      selectedHours: newSelected,
      remainingHours: newRemaining,
      isOverLimit: newSelected > prev.totalAllowedHours,
    }));

    setHasUnsavedChanges(true);
    showToast('success', `Added mandatory course ${code} to draft.`);

    // 2. Persist in background
    try {
      const saveRes = await advisorService.saveDraftSchedule(studentIdentifier, {
        term: currentTerm,
        draftData: {
          courses: updatedCourses,
          slots: draftSchedule?.slots || [],
        },
      });

      const actualSavedDraft = saveRes?.data?.draft || saveRes?.data || null;
      if (actualSavedDraft) {
        setDraftSchedule(actualSavedDraft);
      }
      const actualCH = saveRes?.data?.creditHoursSummary || saveRes?.creditHoursSummary;
      if (actualCH) {
        setCreditHours({
          selectedHours: actualCH.selectedCreditHours ?? newSelected,
          allowedHours: actualCH.allowedCreditHours ?? prevCH.allowedHours,
          extraHours: actualCH.extraCreditHours ?? prevCH.extraHours,
          totalAllowedHours: actualCH.totalAllowedHours ?? prevCH.totalAllowedHours,
          remainingHours: actualCH.remainingCreditHours ?? newRemaining,
          isOverLimit: actualCH.isOverLimit ?? (newSelected > prevCH.totalAllowedHours),
        });
      }
    } catch (err) {
      // Rollback on network failure
      setDraftSchedule(prevDraft);
      setCreditHours(prevCH);
      showToast('error', err.response?.data?.message || err.message || `Failed to add ${course?.courseCode || 'course'}.`);
    }
  };

  const handleAddBachelorProject = async (termOverride) => {
    const targetTerm = termOverride || currentTerm;
    try {
      setLoading(true);
      setStudent((prev) => (prev ? { ...prev, workflowStatus: 'Draft' } : prev));
      await advisorService.addBachelorProject(studentIdentifier, {
        term: targetTerm,
        academicTerm: targetTerm,
      });
      showToast('success', `Bachelor Project added to draft for ${targetTerm}.`);
      await loadWorkspace(studentIdentifier, currentTerm);
      setHasUnsavedChanges(true);
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Failed to add Bachelor Project.');
      throw err; // re-throw so the modal can show the error inline
    } finally {
      setLoading(false);
    }
  };

  // Requirement 71: Add Eligible Elective Course
  const handleAddElectiveCourse = async (course) => {
    if (isElectivesLocked) {
      showToast('error', 'Resolve mandatory requirements before adding electives.');
      return;
    }
    const code = course.courseCode;
    const courseId = course._id || course.courseId;
    const courseName = course.courseName || code;
    const creditHoursVal = course.creditHours || 4;

    if (creditHours.remainingHours < creditHoursVal) {
      showToast('error', `Cannot add ${code} (${creditHoursVal} CH). Insufficient remaining credit hours.`);
      return;
    }

    // 1. Instant Optimistic State Update (0ms latency)
    const currentCourses = draftSchedule?.courses || [];
    const updatedCourses = [
      ...currentCourses.filter((item) => (item.courseCode || item.course?.courseCode) !== code),
      { course: courseId, courseCode: code, courseName, creditHours: creditHoursVal, isMandatory: false },
    ];

    const prevDraft = draftSchedule;
    const prevCH = creditHours;

    const newSelected = prevCH.selectedHours + creditHoursVal;
    const newRemaining = Math.max(0, prevCH.totalAllowedHours - newSelected);

    setDraftSchedule((prev) => ({
      ...(prev || {}),
      courses: updatedCourses,
    }));

    setStudent((prev) => (prev ? { ...prev, workflowStatus: 'Draft' } : prev));

    setCreditHours((prev) => ({
      ...prev,
      selectedHours: newSelected,
      remainingHours: newRemaining,
      isOverLimit: newSelected > prev.totalAllowedHours,
    }));

    setHasUnsavedChanges(true);
    showToast('success', `Added elective ${code} to draft.`);

    // 2. Persist in background
    try {
      try {
        const res = await advisorService.addEligibleCourse(studentIdentifier, {
          term: currentTerm,
          courseId,
          courseCode: code,
        });

        const actualDraft = res?.data?.draft || res?.draft;
        const actualCH = res?.data?.creditHoursSummary || res?.creditHoursSummary;

        if (actualDraft) setDraftSchedule(actualDraft);
        if (actualCH) {
          setCreditHours({
            selectedHours: actualCH.selectedCreditHours ?? newSelected,
            allowedHours: actualCH.allowedCreditHours ?? prevCH.allowedHours,
            extraHours: actualCH.extraCreditHours ?? prevCH.extraHours,
            totalAllowedHours: actualCH.totalAllowedHours ?? prevCH.totalAllowedHours,
            remainingHours: actualCH.remainingCreditHours ?? newRemaining,
            isOverLimit: actualCH.isOverLimit ?? (newSelected > prevCH.totalAllowedHours),
          });
        }
        return;
      } catch (apiErr) {
        if (apiErr.response?.data?.message?.includes('mandatory') || apiErr.response?.data?.message?.includes('Credit hour limit')) {
          setDraftSchedule(prevDraft);
          setCreditHours(prevCH);
          showToast('error', apiErr.response.data.message);
          return;
        }
        // Fallback: save to draft courses directly
        const saveRes = await advisorService.saveDraftSchedule(studentIdentifier, {
          term: currentTerm,
          draftData: {
            courses: updatedCourses,
            slots: draftSchedule?.slots || [],
          },
        });
        const actualSavedDraft = saveRes?.data?.draft || saveRes?.data || null;
        if (actualSavedDraft) setDraftSchedule(actualSavedDraft);
        const actualCH = saveRes?.data?.creditHoursSummary || saveRes?.creditHoursSummary;
        if (actualCH) {
          setCreditHours({
            selectedHours: actualCH.selectedCreditHours ?? newSelected,
            allowedHours: actualCH.allowedCreditHours ?? prevCH.allowedHours,
            extraHours: actualCH.extraCreditHours ?? prevCH.extraHours,
            totalAllowedHours: actualCH.totalAllowedHours ?? prevCH.totalAllowedHours,
            remainingHours: actualCH.remainingCreditHours ?? newRemaining,
            isOverLimit: actualCH.isOverLimit ?? (newSelected > prevCH.totalAllowedHours),
          });
        }
      }
    } catch (err) {
      setDraftSchedule(prevDraft);
      setCreditHours(prevCH);
      showToast('error', err.response?.data?.message || err.message || `Failed to add ${course?.courseCode || 'course'}.`);
    }
  };

  // Requirement 72: Remove Course
  const handleRemoveCourse = async (courseCode) => {
    const currentCourses = draftSchedule?.courses || [];
    const courseEntry = currentCourses.find((c) => (c.courseCode || c.course?.courseCode) === courseCode);
    const creditHoursVal = courseEntry?.creditHours || 4;

    // 1. Instant Optimistic State Update (0ms latency)
    const prevDraft = draftSchedule;
    const prevCH = creditHours;

    const updatedCourses = currentCourses.filter((c) => (c.courseCode || c.course?.courseCode) !== courseCode);
    const updatedSlots = (draftSchedule?.slots || []).filter((s) => s.courseCode !== courseCode);

    const newSelected = Math.max(0, prevCH.selectedHours - creditHoursVal);
    const newRemaining = prevCH.totalAllowedHours - newSelected;

    setDraftSchedule((prev) => ({
      ...(prev || {}),
      courses: updatedCourses,
      slots: updatedSlots,
    }));

    setCreditHours((prev) => ({
      ...prev,
      selectedHours: newSelected,
      remainingHours: newRemaining,
      isOverLimit: newSelected > prev.totalAllowedHours,
    }));

    setHasUnsavedChanges(true);
    showToast('info', `Removed ${courseCode} from draft.`);

    // 2. Persist in background
    try {
      if (courseEntry && !courseEntry.isMandatory) {
        try {
          const res = await advisorService.removeEligibleCourse(studentIdentifier, courseCode, currentTerm);
          const actualDraft = res?.data?.draft || res?.draft;
          const actualCH = res?.data?.creditHoursSummary || res?.creditHoursSummary;
          if (actualDraft) setDraftSchedule(actualDraft);
          if (actualCH) {
            setCreditHours({
              selectedHours: actualCH.selectedCreditHours ?? newSelected,
              allowedHours: actualCH.allowedCreditHours ?? prevCH.allowedHours,
              extraHours: actualCH.extraCreditHours ?? prevCH.extraHours,
              totalAllowedHours: actualCH.totalAllowedHours ?? prevCH.totalAllowedHours,
              remainingHours: actualCH.remainingCreditHours ?? newRemaining,
              isOverLimit: actualCH.isOverLimit ?? false,
            });
          }
          return;
        } catch (e) {
          // Fallback below
        }
      }

      const saveRes = await advisorService.saveDraftSchedule(studentIdentifier, {
        term: currentTerm,
        draftData: {
          courses: updatedCourses,
          slots: updatedSlots,
        },
      });

      const actualSavedDraft = saveRes?.data?.draft || saveRes?.data || null;
      if (actualSavedDraft) setDraftSchedule(actualSavedDraft);
      const actualCH = saveRes?.data?.creditHoursSummary || saveRes?.creditHoursSummary;
      if (actualCH) {
        setCreditHours({
          selectedHours: actualCH.selectedCreditHours ?? newSelected,
          allowedHours: actualCH.allowedCreditHours ?? prevCH.allowedHours,
          extraHours: actualCH.extraCreditHours ?? prevCH.extraHours,
          totalAllowedHours: actualCH.totalAllowedHours ?? prevCH.totalAllowedHours,
          remainingHours: actualCH.remainingCreditHours ?? newRemaining,
          isOverLimit: actualCH.isOverLimit ?? false,
        });
      }
    } catch (err) {
      setDraftSchedule(prevDraft);
      setCreditHours(prevCH);
      showToast('error', err.response?.data?.message || err.message || `Failed to remove ${courseCode}.`);
    }
  };

  // Pattern 1: Confirmation before removing a course from draft
  const promptRemoveCourse = (courseCode, courseName) => {
    setConfirmDialog({
      type: 'danger',
      eyebrow: 'REMOVE COURSE',
      title: `Remove ${courseCode} from draft?`,
      message: `Are you sure you want to remove ${courseCode}${courseName ? ` (${courseName})` : ''} from the draft schedule? Any timetable slots assigned to this course will also be removed.`,
      confirmText: 'Remove Course',
      confirmVariant: 'danger',
      onConfirm: () => handleRemoveCourse(courseCode),
    });
  };

  // Requirement 74: Save Incomplete Draft
  const handleSaveDraft = async (targetStudentId) => {
    // Guard: reject anything that isn't a string (e.g. a React SyntheticEvent
    // passed via `onClick={handleSaveDraft}`). Fall back to the current student identifier.
    const explicitId = typeof targetStudentId === 'string' ? targetStudentId : undefined;
    const studId = explicitId || studentIdentifierRef.current || studentIdentifier || studentRef.current?.studentId;
    if (!studId) return;
    try {
      setSavingDraft(true);
      setStudent((prev) => (prev ? { ...prev, workflowStatus: 'Draft' } : prev));
      const res = await advisorService.saveDraftSchedule(studId, {
        term: currentTerm,
        draftData: {
          courses: draftSchedule?.courses || [],
          slots: draftSchedule?.slots || [],
        },
      });
      const actualSavedDraft = res?.data?.draft || res?.draft;
      if (actualSavedDraft) setDraftSchedule(actualSavedDraft);
      const actualCH = res?.data?.creditHoursSummary || res?.creditHoursSummary;
      if (actualCH) {
        setCreditHours((prev) => ({
          ...prev,
          selectedHours: actualCH.selectedCreditHours ?? prev.selectedHours,
          allowedHours: actualCH.allowedCreditHours ?? prev.allowedHours,
          extraHours: actualCH.extraCreditHours ?? prev.extraHours,
          totalAllowedHours: actualCH.totalAllowedHours ?? prev.totalAllowedHours,
          remainingHours: actualCH.remainingCreditHours ?? prev.remainingHours,
          isOverLimit: actualCH.isOverLimit ?? false,
        }));
      }
      setHasUnsavedChanges(false);
      hasUnsavedChangesRef.current = false;
      showToast('success', 'Draft schedule saved successfully.');
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Failed to save draft.');
    } finally {
      setSavingDraft(false);
    }
  };
  handleSaveDraftRef.current = handleSaveDraft;

  // ====================================================================================
  // View 2 Actions: Slot Assignment, Changes, Removals (Reqs 75, 76, 77, 78)
  // ====================================================================================

  // Requirement 76: Assign Slot directly from offerings list
  const handleAssignSingleSlot = async (courseCode, slotId, type) => {
    try {
      setLoading(true);
      setStudent((prev) => (prev ? { ...prev, workflowStatus: 'Draft' } : prev));
      const payload = {
        academicTerm: currentTerm,
      };
      if (type === 'lecture') payload.lectureSlotId = slotId;
      else if (type === 'tutorial') payload.tutorialSlotId = slotId;
      else if (type === 'lab') payload.labSlotId = slotId;
      else payload.slotIds = [slotId];

      await advisorService.assignCourseSlots(studentIdentifier, courseCode, payload);
      showToast('success', `Assigned ${type} slot for ${courseCode}!`);
      await loadWorkspace(studentIdentifier, currentTerm);
      await loadOfferingsForSelectedCourses();
      setHasUnsavedChanges(true);
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Failed to assign slot.');
    } finally {
      setLoading(false);
    }
  };

  // Requirement 77: Open Change Slot Modal
  const handleOpenChangeSlot = async (slot) => {
    setSlotToChange(slot);
    setNewSlotPick('');
    setChangeModalOpen(true);
    try {
      const res = await advisorService.getCourseAvailableSlots(studentIdentifier, slot.courseCode, currentTerm);
      const compType = slot.type || (slot.slotType ? slot.slotType.toLowerCase() : 'lecture');
      const sameTypeSlots = (res.data?.components?.[compType + 's'] || []).filter(
        (s) => s._id !== (slot.slotId || slot._id)
      );
      setSlotToChange((prev) => ({ ...prev, options: sameTypeSlots }));
    } catch (err) {
      showToast('error', 'Failed to load alternative slots.');
    }
  };

  // Requirement 77: Confirm Slot Change
  const handleConfirmChangeSlot = async () => {
    if (!slotToChange || !newSlotPick) return;
    try {
      setLoading(true);
      setStudent((prev) => (prev ? { ...prev, workflowStatus: 'Draft' } : prev));
      await advisorService.changeAssignedSlot(studentIdentifier, {
        currentSlotId: slotToChange.slotId || slotToChange._id,
        newSlotId: newSlotPick,
        academicTerm: currentTerm,
      });
      showToast('success', `Changed slot for ${slotToChange.courseCode} successfully.`);
      setChangeModalOpen(false);
      await loadWorkspace(studentIdentifier, currentTerm);
      await loadOfferingsForSelectedCourses();
      setHasUnsavedChanges(true);
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Failed to change slot.');
    } finally {
      setLoading(false);
    }
  };

  // Requirement 78: Remove Assigned Slot
  const handleRemoveSlot = async (slotId, courseCode) => {
    try {
      setLoading(true);
      await advisorService.removeAssignedSlot(studentIdentifier, slotId, currentTerm);
      showToast('info', `Removed slot for ${courseCode}. Seat released.`);
      await loadWorkspace(studentIdentifier, currentTerm);
      await loadOfferingsForSelectedCourses();
      setHasUnsavedChanges(true);
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Failed to remove slot.');
    } finally {
      setLoading(false);
    }
  };

  // Pattern 1: Confirmation before removing an assigned timetable slot
  const promptRemoveSlot = (slotId, courseCode, s) => {
    const compType = (s?.type || s?.slotType || 'LEC').toUpperCase();
    const day = s?.day || 'selected day';
    const slotNum = s?.slotNumber ? `Slot ${s.slotNumber}` : '';
    setConfirmDialog({
      type: 'danger',
      eyebrow: 'RELEASE SEAT',
      title: `Remove ${courseCode} slot?`,
      message: `Are you sure you want to remove this ${compType} slot for ${courseCode} on ${day} (${slotNum})? The reserved seat will be released immediately.`,
      confirmText: 'Remove Slot',
      confirmVariant: 'danger',
      onConfirm: () => handleRemoveSlot(slotId, courseCode),
    });
  };

  // ====================================================================================
  // Lifecycle Actions: Validation, Review, Process, Reopen, 📋 History (Reqs 79-82, 123)
  // ====================================================================================

  // Requirement 79: ✔ Run Validation
  const handleRunValidation = async () => {
    setValidating(true);
    setValidationModalOpen(true);
    try {
      const res = await advisorService.validateDraftSchedule(studentIdentifier, currentTerm);
      setValidationData(res.data);
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Validation request failed.');
      setValidationData({ isValid: false, issues: [{ message: err.message }] });
    } finally {
      setValidating(false);
    }
  };

  // Requirement 80: ✔ Mark Ready for Review (Pattern 1 Alert)
  const handleMarkReadyForReview = () => {
    setConfirmDialog({
      type: 'warning',
      eyebrow: 'ADVISING WORKFLOW',
      title: 'Mark schedule ready for review?',
      message: `The student (${student?.fullName || studentIdentifier}) will receive read-only access to view their timetable and submit feedback or slot change requests.`,
      confirmText: 'Mark Ready for Review',
      confirmVariant: 'primary',
      onConfirm: async () => {
        setProcessingAction(true);
        try {
          await advisorService.markScheduleReadyForReview(studentIdentifier, { academicTerm: currentTerm });
          showToast('success', 'Schedule marked as Ready for Student Review.');
          await loadWorkspace(studentIdentifier, currentTerm);
        } catch (err) {
          showToast('error', err.response?.data?.message || 'Could not mark ready for review.');
        } finally {
          setProcessingAction(false);
        }
      },
    });
  };

  // Requirement 81: ✔ Process Schedule (Pattern 1 Alert)
  const handleProcessSchedule = () => {
    setConfirmDialog({
      type: 'warning',
      eyebrow: 'REGISTRATION FINALIZATION',
      title: 'Process and finalize schedule?',
      message: `This will finalize the schedule for ${student?.fullName || studentIdentifier}, lock course registration for ${currentTerm}, and record an audit log entry.`,
      confirmText: 'Process Schedule',
      confirmVariant: 'dark',
      onConfirm: async () => {
        setProcessingAction(true);
        try {
          await advisorService.processSchedule(studentIdentifier, { academicTerm: currentTerm });
          showToast('success', 'Schedule finalized and processed successfully!');
          await loadWorkspace(studentIdentifier, currentTerm);
        } catch (err) {
          showToast('error', err.response?.data?.message || 'Processing failed.');
        } finally {
          setProcessingAction(false);
        }
      },
    });
  };

  // Requirement 82: ↻ Reopen Schedule
  const handleConfirmReopenSchedule = async () => {
    if (!reopenReason.trim()) {
      showToast('error', 'A written reason is required.');
      return;
    }
    setProcessingAction(true);
    try {
      await advisorService.reopenSchedule(studentIdentifier, {
        academicTerm: currentTerm,
        reason: reopenReason.trim(),
      });
      showToast('success', 'Schedule reopened to draft. Version incremented.');
      setReopenModalOpen(false);
      setReopenReason('');
      await loadWorkspace(studentIdentifier, currentTerm);
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Failed to reopen schedule.');
    } finally {
      setProcessingAction(false);
    }
  };

  // Requirement 123: View 📋 History
  const handleOpenHistory = async () => {
    setHistoryModalOpen(true);
    setHistoryLoading(true);
    try {
      const res = await advisorService.getStudentActivityHistory(studentIdentifier);
      setHistoryLogs(res.data || []);
    } catch (err) {
      showToast('error', 'Failed to load schedule history.');
    } finally {
      setHistoryLoading(false);
    }
  };

  // Build list of drafted courses
  const draftedCoursesMap = {};
  (draftSchedule?.slots || []).forEach((slot) => {
    const code = slot.courseCode;
    if (!draftedCoursesMap[code]) {
      draftedCoursesMap[code] = {
        courseCode: code,
        courseName: slot.courseName || code,
        creditHours: slot.creditHours || 4,
        slots: [],
      };
    }
    draftedCoursesMap[code].slots.push(slot);
  });

  (draftSchedule?.courses || []).forEach((c) => {
    const code = c.course?.courseCode || c.courseCode;
    if (code && !draftedCoursesMap[code]) {
      draftedCoursesMap[code] = {
        courseCode: code,
        courseName: c.course?.courseName || c.courseName || code,
        creditHours: c.course?.creditHours || c.creditHours || 4,
        slots: [],
      };
    }
  });

  const draftedCoursesList = Object.values(draftedCoursesMap).filter(
    (c) => (c.courseCode || '').toUpperCase() !== 'BACH801'
  );
  // ====================================================================================
  // Bachelor Project four-course rule audit (front-end mirror of backend validator)
  // ====================================================================================
  const bachelorTermOptions = buildBachelorTermOptions(currentTerm);

  const bachelorRuleAudit = draftedCoursesList.map((c) => ({
    courseCode: c.courseCode,
    isHumanities: isHumanitiesCourse(c),
    isCore: !isHumanitiesCourse(c),
  }));

  const bachelorProjectAlreadyAdded =
    (draftSchedule?.courses || []).some((c) => {
      const code = (c.course?.courseCode || c.courseCode || '').toUpperCase();
      return code === 'BACH801';
    }) ||
    (draftSchedule?.slots || []).some(
      (s) => (s.courseCode || '').toUpperCase() === 'BACH801'
    );
  const totalCourseCount = draftedCoursesList.length;
  const coreCount = bachelorRuleAudit.filter((c) => c.isCore).length;
  const humanitiesCount = bachelorRuleAudit.filter((c) => c.isHumanities).length;

  const bachelorRuleViolations = [];
  if (totalCourseCount >= 4) {
    bachelorRuleViolations.push(
      `Maximum of four courses total with the project. Draft has ${totalCourseCount}.`
    );
  }
  if (coreCount > 2) {
    bachelorRuleViolations.push(
      `Maximum of two core courses allowed. Draft has ${coreCount}.`
    );
  }
  if (humanitiesCount > 2) {
    bachelorRuleViolations.push(
      `Maximum of two humanities courses allowed. Draft has ${humanitiesCount}.`
    );
  }

  const canAddBachelorProject =
    (student?.passedCreditHours >= 100) &&
    !bachelorProjectAlreadyAdded &&
    bachelorRuleViolations.length === 0;

  // Reusable Pattern 1 Alert Dialog Renderer (Guaranteed to mount in all views)
  const renderConfirmDialog = () => {
    if (!confirmDialog) return null;
    return (
      <div
        className="asb-confirm-backdrop"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) setConfirmDialog(null);
        }}
      >
        <section
          className="asb-confirm-card"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="asb-confirm-dialog-title"
          aria-describedby="asb-confirm-dialog-desc"
        >
          <div
            className={`asb-confirm-icon ${confirmDialog.type === 'danger' ? 'danger' : 'warning'}`}
            aria-hidden="true"
          >
            !
          </div>
          {confirmDialog.eyebrow && (
            <p className="asb-confirm-eyebrow">{confirmDialog.eyebrow}</p>
          )}
          <h2 id="asb-confirm-dialog-title">{confirmDialog.title}</h2>
          {confirmDialog.message && (
            <p id="asb-confirm-dialog-desc">{confirmDialog.message}</p>
          )}
          <div className="asb-confirm-actions">
            <button
              type="button"
              className="asb-confirm-cancel"
              onClick={() => {
                const onCanc = confirmDialog.onCancel;
                setConfirmDialog(null);
                if (onCanc) onCanc();
              }}
            >
              {confirmDialog.cancelText || 'Cancel'}
            </button>
            {confirmDialog.secondaryText && (
              <button
                type="button"
                className="asb-btn-danger-outline"
                style={{ minHeight: 40, padding: '0 16px', borderRadius: 8, fontSize: 13, fontWeight: 600 }}
                onClick={() => {
                  const onSec = confirmDialog.onSecondary;
                  setConfirmDialog(null);
                  if (onSec) onSec();
                }}
              >
                {confirmDialog.secondaryText}
              </button>
            )}
            <button
              type="button"
              className={`asb-confirm-submit ${confirmDialog.confirmVariant || (confirmDialog.type === 'danger' ? 'danger' : 'dark')}`}
              onClick={() => {
                const onConf = confirmDialog.onConfirm;
                setConfirmDialog(null);
                if (onConf) onConf();
              }}
            >
              {confirmDialog.confirmText || 'Confirm'}
            </button>
          </div>
        </section>
      </div>
    );
  };

  // Fallback: If no student is selected, display advisee picker list
  if (!studentIdentifier) {
    return (
      <div className="asb-root">
        {/* Toast Notification (Top-Right Soft Card) */}
        {toast && (
          <div className="asb-toast-container" role="status" aria-live="polite">
            <div className={`asb-toast ${toast.type === 'error' ? 'error' : toast.type === 'info' ? 'info' : 'success'}`}>
              <span className="asb-toast-icon" aria-hidden="true">
                {toast.type === 'error' ? '⚠️' : toast.type === 'info' ? 'ℹ️' : '✅'}
              </span>
              <span className="asb-toast-text">{toast.text || toast.message}</span>
              <button
                type="button"
                className="asb-toast-close"
                onClick={() => setToast(null)}
                aria-label="Close notification"
              >
                &times;
              </button>
            </div>
          </div>
        )}

        {/* PAGE HEADING (Matching Notifications Page - No card, no back button) */}
        <header className="asb-page-heading">
          <div>
            <p className="asb-page-eyebrow">Advising Schedule Builder</p>
            <h2 className="asb-page-title">Select an Advisee Student</h2>
            <p className="asb-page-description">
              Choose a student from your advisees roster below to construct their schedule for <strong>{currentTerm}</strong>.
            </p>
          </div>
        </header>

        <div className="asb-card-section">
          <div className="asb-section-header">
            <div>
              <h3 className="asb-section-title">Assigned Advisees Roster</h3>
              <span className="asb-section-subtitle">
                Select a student to plan their schedule for {currentTerm}
              </span>
            </div>
            <span style={{ fontSize: 13, color: '#737373', fontWeight: 500 }}>
              {adviseesLoading ? 'Loading...' : `${adviseesList.length} students`}
            </span>
          </div>

          {/* Clean Table Advisees Roster */}
          <div style={{ border: '1px solid #e5e5e5', borderRadius: 12, overflow: 'hidden' }}>
            <table className="asb-clean-table">
              <thead>
                <tr>
                  <th style={{ width: '28%' }}>Name</th>
                  <th style={{ width: '18%' }}>ID</th>
                  <th style={{ width: '20%' }}>Major</th>
                  <th style={{ width: '18%' }}>Status</th>
                  <th style={{ width: '16%', textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {adviseesLoading ? (
                  <tr>
                    <td colSpan="5" style={{ padding: '2.5rem', textAlign: 'center', color: '#737373', fontSize: 14 }}>
                      Loading advisees roster...
                    </td>
                  </tr>
                ) : adviseesList.length === 0 ? (
                  <tr>
                    <td colSpan="5" style={{ padding: '2rem', textAlign: 'center', color: '#737373' }}>
                      No advisees loaded. Please navigate to the Students Roster to select a student.
                    </td>
                  </tr>
                ) : (
                  adviseesList.map((adv) => {
                    const studId = adv.studentId || adv._id;
                    const studentName = adv.user?.fullName || adv.fullName || adv.name || `Student ${studId}`;
                    const major = adv.major || adv.department || 'General';
                    const rawStatus = adv.workflow || adv.workflowStatus || 'Not Started';
                    const statusClass =
                      rawStatus === 'Processed'
                        ? 'processed'
                        : rawStatus === 'Ready for Student Review'
                        ? 'ready'
                        : rawStatus === 'Draft'
                        ? 'draft'
                        : 'not-started';

                    return (
                      <tr
                        key={studId}
                        style={{ cursor: 'pointer' }}
                        onClick={() => {
                          setSearchParams({ studentId: studId });
                          setStudentIdentifier(studId);
                        }}
                      >
                        <td>
                          <span style={{ fontWeight: 650, color: 'var(--asb-ink)' }}>{studentName}</span>
                        </td>
                        <td>
                          <span style={{ color: 'var(--asb-body)', fontFamily: 'monospace', fontSize: '13px' }}>
                            {studId}
                          </span>
                        </td>
                        <td>
                          <strong style={{ color: 'var(--asb-ink)', fontWeight: 600 }}>{major}</strong>
                        </td>
                        <td>
                          <span className={`asb-status-pill ${statusClass}`} style={{ fontSize: '12px', padding: '3px 10px' }}>
                            ● {rawStatus}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <PillButton
                            variant="primary"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSearchParams({ studentId: studId });
                              setStudentIdentifier(studId);
                            }}
                            title={`Build schedule for ${studentName}`}
                          >
                            Build Schedule ➔
                          </PillButton>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Pattern 1 Confirmation Dialog inside Fallback View */}
        {renderConfirmDialog()}
      </div>
    );
  }

  const handleBackToAdvisees = () => {
    if (hasUnsavedChangesRef.current) {
      setConfirmDialog({
        type: 'warning',
        eyebrow: 'UNSAVED CHANGES',
        title: 'Unsaved Draft Changes',
        message: 'You have unsaved changes in this schedule draft. Would you like to save before returning to course planning?',
        confirmText: 'Save & Return',
        secondaryText: 'Discard & Return',
        cancelText: 'Stay on Page',
        confirmVariant: 'dark',
        onConfirm: async () => {
          if (handleSaveDraftRef.current) {
            await handleSaveDraftRef.current();
          }
          hasUnsavedChangesRef.current = false;
          setHasUnsavedChanges(false);
          setConfirmDialog(null);
          setSearchParams({});
          setStudentIdentifier('');
          setStudent(null);
          setDraftSchedule(null);
        },
        onSecondary: () => {
          hasUnsavedChangesRef.current = false;
          setHasUnsavedChanges(false);
          setConfirmDialog(null);
          setSearchParams({});
          setStudentIdentifier('');
          setStudent(null);
          setDraftSchedule(null);
        },
        onCancel: () => {
          setConfirmDialog(null);
        },
      });
      return;
    }
    setSearchParams({});
    setStudentIdentifier('');
    setStudent(null);
    setDraftSchedule(null);
  };

  return (
    <div className="asb-root">
      {/* Toast Notification (Pattern 2 Top-Right Soft Card) */}
      {toast && (
        <div className="asb-toast-container" role="status" aria-live="polite">
          <div className={`asb-toast ${toast.type === 'error' ? 'error' : toast.type === 'info' ? 'info' : 'success'}`}>
            <span className="asb-toast-icon" aria-hidden="true">
              {toast.type === 'error' ? '⚠️' : toast.type === 'info' ? 'ℹ️' : '✅'}
            </span>
            <span className="asb-toast-text">{toast.text || toast.message}</span>
            <button
              type="button"
              className="asb-toast-close"
              onClick={() => setToast(null)}
              aria-label="Close notification"
            >
              &times;
            </button>
          </div>
        </div>
      )}

      {/* PAGE HEADING */}
      <header className="asb-page-heading">
        <div>
          <p className="asb-page-eyebrow">ADVISING SCHEDULE BUILDER</p>
          <h2 className="asb-page-title">{student?.fullName || studentIdentifier}</h2>
          <div className="asb-meta-chips">
            <span className="asb-meta-id">ID: {student?.studentId || studentIdentifier}</span>
            <span className="asb-term-badge">{currentTerm}</span>
            <span
              className={`asb-status-pill ${
                student?.workflowStatus === 'Processed'
                  ? 'processed'
                  : student?.workflowStatus === 'Ready for Student Review'
                  ? 'ready'
                  : student?.workflowStatus === 'Draft'
                  ? 'draft'
                  : 'not-started'
              }`}
            >
              ● {student?.workflowStatus || 'Not Started'}
            </span>
          </div>
        </div>

        {/* Primary Page Actions Header Toolbar */}
        <div className="asb-header-actions">
          {currentView === 'PLANNING' ? (
            <button
              type="button"
              className="asb-btn-primary"
              onClick={() => setCurrentView('SCHEDULE')}
              disabled={draftedCoursesList.length === 0}
              title="Proceed to Weekly Timetable & Course Offerings"
            >
              Proceed to Weekly Schedule ➔
            </button>
          ) : (
            <>
              <button
                type="button"
                className="asb-btn-neutral"
                onClick={() => {
                  setConfirmDialog({
                    type: 'warning',
                    eyebrow: 'UNSAVED CHANGES',
                    title: 'Unsaved Draft Changes',
                    message: 'You have unsaved changes in this schedule draft. Would you like to save before returning to course planning?',
                    confirmText: 'Save & Return',
                    secondaryText: 'Discard & Return',
                    cancelText: 'Stay on Schedule',
                    confirmVariant: 'dark',
                    onConfirm: async () => {
                      if (handleSaveDraftRef.current) {
                        await handleSaveDraftRef.current();
                      }
                      setConfirmDialog(null);
                      setCurrentView('PLANNING');
                    },
                    onSecondary: () => {
                      setHasUnsavedChanges(false);
                      setConfirmDialog(null);
                      setCurrentView('PLANNING');
                    },
                    onCancel: () => {
                      setConfirmDialog(null);
                    },
                  });
                }}
              >
                ← Back to Course Planning
              </button>
              <button
                type="button"
                className="asb-btn-neutral"
                onClick={handleRunValidation}
                disabled={loading || validating}
                title="Requirement 79: Check prerequisites, core courses, slot capacities"
              >
                Run Validation
              </button>
              <button
                type="button"
                className="asb-btn-save"
                onClick={() => handleSaveDraft()}
                disabled={savingDraft}
                title={hasUnsavedChanges ? "You have unsaved changes. Click to save draft." : "Save draft schedule"}
              >
                💾 {savingDraft ? 'Saving Draft...' : 'Save Draft'}
                {hasUnsavedChanges && <span className="asb-unsaved-dot" title="Unsaved changes" />}
              </button>
              <button
                type="button"
                className="asb-btn-primary"
                onClick={handleMarkReadyForReview}
                disabled={loading || processingAction}
                title="Requirement 80: Mark ready for student review"
              >
                Mark Ready for Review
              </button>
              <button
                type="button"
                className="asb-btn-dark"
                onClick={handleProcessSchedule}
                disabled={loading || processingAction}
                title="Requirement 81: Finalize & lock schedule"
              >
                Process Schedule
              </button>
              {(student?.workflowStatus === 'Processed' || student?.workflowStatus === 'Ready for Student Review') && (
                <button
                  type="button"
                  className="asb-btn-danger"
                  onClick={() => setReopenModalOpen(true)}
                  disabled={loading || processingAction}
                  title="Requirement 82: Reopen schedule with reason"
                >
                  Reopen Schedule
                </button>
              )}
            </>
          )}
        </div>
      </header>

      {/* REQUIREMENT 73: CALM & PROPORTIONAL CREDIT-HOURS CARDS */}
      <section className="asb-hud-cards">
        <div className="asb-hud-card">
          <span className="asb-hud-card-label">Base Allowed</span>
          <span className="asb-hud-card-val">{creditHours.allowedHours} Credit Hours</span>
        </div>

        <div className="asb-hud-card">
          <span className="asb-hud-card-label">Approved Extra</span>
          <span className="asb-hud-card-val">{creditHours.extraHours} Credit Hours</span>
        </div>

        <div className="asb-hud-card">
          <span className="asb-hud-card-label">Selected Hours</span>
          <span className="asb-hud-card-val">{creditHours.selectedHours} Credit Hours</span>
        </div>

        <div className="asb-hud-card">
          <span className="asb-hud-card-label">Remaining Capacity</span>
          <span className="asb-hud-card-val">
            {creditHours.remainingHours} Credit Hours
            {creditHours.isOverLimit && ' (Over)'}
          </span>
        </div>
      </section>

      {/* ==================================================================================== */}
      {/* VIEW 1: COURSE PLANNING (Mandatory + Gated Electives Full Width) */}
      {/* ==================================================================================== */}
      {currentView === 'PLANNING' && (
        <div className="asb-planning-layout">
          {/* SECTION 1: MANDATORY REQUIREMENTS (Carol's integration zone, Req 63) */}
          <div className="asb-card-section">
            <div className="asb-section-header">
              <div>
                <h3 className="asb-section-title">
                  Mandatory Courses
                </h3>
                <span className="asb-section-subtitle">
                  Mandatory courses consume credit hours first and must be selected before other courses.
                </span>
              </div>

              {/* Requirement 64: Request Mandatory Course Removal — visible once a student is loaded,
                  which is guaranteed here because the wizard short-circuits to the advisee picker when
                  there is no studentIdentifier. Aligned to the far right of the section header. */}
              {(userRole === 'ADVISOR' || (user?.role || '').toLowerCase() === 'advisor') && (
                <button
                  type="button"
                  className="asb-btn-primary"
                  onClick={() => {
                    setRemovalError('');
                    setRemovalSuccess('');
                    setRemovalReason('');
                    setRemovalCourseId('');
                    setRemovalModalOpen(true);
                  }}
                >
                  Request Mandatory Removal
                </button>
              )}
            </div>

              {/* Bachelor Project Eligibility */}
              {student?.passedCreditHours >= 100 && (
                <div
                  style={{
                    background: bachelorRuleViolations.length > 0 ? '#fef2f2' : '#fefce8',
                    border: `1px solid ${bachelorRuleViolations.length > 0 ? '#fca5a5' : '#fde047'}`,
                    borderRadius: 12,
                    padding: 14,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    <div>
                      <span className="asb-course-badge-elective">Bachelor Project</span>
                      <div style={{ fontWeight: 700, fontSize: 14, marginTop: 4 }}>
                        Eligible for Bachelor Project (Passed {student.passedCreditHours} Credit Hours)
                      </div>
                      <div style={{ fontSize: 11.5, color: '#737373', marginTop: 2 }}>
                        Must be taken in Winter or Spring of {currentTerm.split(' ').slice(-1)[0]}.
                      </div>
                    </div>

                    <button
                      type="button"
                      className="asb-btn-yellow"
                      onClick={() => {
                        setBachelorTerm(bachelorTermOptions[0].value);
                        setBachelorError('');
                        setBachelorModalOpen(true);
                      }}
                      disabled={!canAddBachelorProject || loading}
                      title={
                        bachelorProjectAlreadyAdded
                          ? 'Bachelor Project is already added to this draft.'
                          : bachelorRuleViolations[0] ||
                            `Add Bachelor Project (choose Winter or Spring ${currentTerm.split(' ').slice(-1)[0]})`
                      }
                    >
                      + Add Bachelor Project
                    </button>
                  </div>

                  {/* Rule meter */}
                  <div style={{ display: 'flex', gap: 16, fontSize: 12, color: '#525252', flexWrap: 'wrap' }}>
                    <span><strong>{totalCourseCount}/4</strong> courses in draft</span>
                    <span><strong>{coreCount}/2</strong> core</span>
                    <span><strong>{humanitiesCount}/2</strong> humanities</span>
                    {bachelorProjectAlreadyAdded && (
                      <span style={{ color: '#166534', fontWeight: 600 }}>✓ Project already added</span>
                    )}
                  </div>

                  {bachelorRuleViolations.length > 0 && (
                    <ul style={{ margin: 0, paddingLeft: 18, color: '#991b1b', fontSize: 12, lineHeight: 1.5 }}>
                      {bachelorRuleViolations.map((v, i) => (
                        <li key={i}>{v}</li>
                      ))}
                    </ul>
                  )}

                  <p style={{ margin: 0, fontSize: 11.5, color: '#737373', fontStyle: 'italic' }}>
                    Humanities (German courses, Seminar, Introduction to Management, Project Management) count
                    as extra hours and follow the extra-hours approval and payment flow.
                  </p>
                </div>
              )}

              {/* Failed Courses List */}
              {(mandatoryData?.mandatoryCandidates?.failedCourses || []).length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h4 style={{ margin: 0, fontSize: 13, color: '#b91c1c', fontWeight: 650 }}>
                      FAILED COURSES ({mandatoryData.mandatoryCandidates.failedCourses.length})
                    </h4>
                    <span style={{ fontSize: 11, color: '#737373' }}>High priority: Must be scheduled first</span>
                  </div>
                  <div style={{ border: '1px solid #e5e5e5', borderRadius: 12, overflow: 'hidden' }}>
                    <table className="asb-clean-table">
                      <thead>
                        <tr>
                          <th style={{ width: '34%' }}>Course</th>
                          <th style={{ width: '33%', textAlign: 'center' }}>Credits</th>
                          <th style={{ width: '33%', textAlign: 'right' }}>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {mandatoryData.mandatoryCandidates.failedCourses.map((c, i) => {
                          const isAdded = scheduledCourseCodes.has(c.courseCode);
                          return (
                            <tr key={i}>
                              <td>
                                <div className="asb-course-cell">
                                  <span className="asb-course-code">{c.courseCode}</span>
                                  <span className="asb-course-name">{c.courseName}</span>
                                </div>
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <strong>{c.creditHours || 4} Credit Hours</strong>
                              </td>
                              <td style={{ textAlign: 'right' }}>
                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                                  {isAdded ? (
                                    <PillButton
                                      variant="danger"
                                      onClick={() => promptRemoveCourse(c.courseCode, c.courseName)}
                                      title="Remove from draft"
                                    >
                                      Remove
                                    </PillButton>
                                  ) : (
                                    <PillButton
                                      variant="primary"
                                      onClick={() => handleAddMandatoryCourse(c)}
                                    >
                                      Add
                                    </PillButton>
                                  )}
                                  <span style={{ fontSize: 11, color: '#a3a3a3' }} title="Req 64: Handled by Carol">
                                    [Req 64 Petition]
                                  </span>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Unattended Core Courses List */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h4 style={{ margin: 0, fontSize: 13, color: 'var(--asb-ink)', fontWeight: 650 }}>
                    UNATTENDED CORE CURRICULUM
                  </h4>
                  <span style={{ fontSize: 11, color: '#737373' }}>Core major requirements up to current semester</span>
                </div>

                {(mandatoryData?.mandatoryCandidates?.unattendedCourses || []).length === 0 ? (
                  <div style={{ padding: '14px', textAlign: 'center', color: '#737373', fontSize: 13, background: '#fafafa', borderRadius: 10 }}>
                    No unattended core courses pending.
                  </div>
                ) : (
                  <div style={{ border: '1px solid #e5e5e5', borderRadius: 12, overflow: 'hidden' }}>
                    <table className="asb-clean-table">
                      <thead>
                        <tr>
                          <th style={{ width: '34%' }}>Course</th>
                          <th style={{ width: '33%', textAlign: 'center' }}>Credits</th>
                          <th style={{ width: '33%', textAlign: 'right' }}>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {mandatoryData.mandatoryCandidates.unattendedCourses.map((c, i) => {
                          const isAdded = scheduledCourseCodes.has(c.courseCode);
                          return (
                            <tr key={i}>
                              <td>
                                <div className="asb-course-cell">
                                  <span className="asb-course-code">{c.courseCode}</span>
                                  <span className="asb-course-name">{c.courseName}</span>
                                </div>
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <strong>{c.creditHours || 4} Credit Hours</strong>
                              </td>
                              <td style={{ textAlign: 'right' }}>
                                {isAdded ? (
                                  <PillButton
                                    variant="danger"
                                    onClick={() => handleRemoveCourse(c.courseCode)}
                                    title="Remove from draft"
                                  >
                                    Remove
                                  </PillButton>
                                ) : (
                                  <PillButton
                                    variant="primary"
                                    onClick={() => handleAddMandatoryCourse(c)}
                                    disabled={creditHours.remainingHours < (c.creditHours || 4)}
                                  >
                                    Add
                                  </PillButton>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {/* SECTION 2: ELIGIBLE ELECTIVE COURSES (Reqs 70, 71) */}
            <div className="asb-card-section">
              <div className="asb-section-header">
                <div>
                  <h3 className="asb-section-title">Eligible Non-Mandatory Courses</h3>
                  <span className="asb-section-subtitle">
                    Electives offered in {currentTerm} that the student is eligible to take.
                  </span>
                </div>
                {isElectivesLocked ? (
                  <span className="asb-gate-pill locked">
                    🔒 Locked {!isMandatoryResolved ? `(${totalUnresolvedMandatory} mandatory pending)` : '(Credit limit reached)'}
                  </span>
                ) : (
                  <span className="asb-gate-pill unlocked">
                    🔓 Unlocked ({creditHours.remainingHours} Credit Hours available)
                  </span>
                )}
              </div>

              {/* Only show electives search & table once unlocked */}
              {!isElectivesLocked && (
                <>
                  <input
                    type="text"
                    className="asb-search-input"
                    placeholder="Search eligible electives by course code or title..."
                    value={searchFilter}
                    onChange={(e) => setSearchFilter(e.target.value)}
                  />

                  {/* Electives Table */}
                  <div style={{ border: '1px solid #e5e5e5', borderRadius: 12, overflow: 'hidden' }}>
                    <table className="asb-clean-table">
                      <thead>
                        <tr>
                          <th style={{ width: '34%' }}>Course</th>
                          <th style={{ width: '33%', textAlign: 'center' }}>Credits</th>
                          <th style={{ width: '33%', textAlign: 'right' }}>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {eligibleCourses
                          .filter(
                            (c) =>
                              !searchFilter ||
                              c.courseCode?.toLowerCase().includes(searchFilter.toLowerCase()) ||
                              c.courseName?.toLowerCase().includes(searchFilter.toLowerCase())
                          )
                          .map((c) => {
                            const isAdded = scheduledCourseCodes.has(c.courseCode);
                            const credits = c.creditHours || 4;
                            const canAfford = creditHours.remainingHours >= credits;
                            return (
                              <tr key={c._id || c.courseCode}>
                                <td>
                                  <div className="asb-course-cell">
                                    <span className="asb-course-code">{c.courseCode}</span>
                                    <span className="asb-course-name">{c.courseName}</span>
                                  </div>
                                </td>
                                <td style={{ textAlign: 'center' }}>
                                  <strong>{credits} Credit Hours</strong>
                                </td>
                                <td style={{ textAlign: 'right' }}>
                                  {isAdded ? (
                                    <PillButton
                                      variant="danger"
                                      onClick={() => promptRemoveCourse(c.courseCode, c.courseName)}
                                      title="Remove from draft"
                                    >
                                      Remove
                                    </PillButton>
                                  ) : (
                                    <PillButton
                                      variant="primary"
                                      onClick={() => handleAddElectiveCourse(c)}
                                      disabled={!canAfford}
                                      title={!canAfford ? 'Insufficient credit hours' : 'Add to draft'}
                                    >
                                      Add
                                    </PillButton>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        {eligibleCourses.length === 0 && (
                          <tr>
                            <td colSpan="3" style={{ textAlign: 'center', color: '#737373', padding: '24px' }}>
                              No eligible elective courses available for this term.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>

            {/* Bottom Actions Bar (Req 74: Secondary Save Draft) */}
            <div className="asb-bottom-actions">
              <button
                type="button"
                className="asb-btn-save"
                onClick={() => handleSaveDraft()}
                disabled={savingDraft}
                title={hasUnsavedChanges ? "You have unsaved changes. Click to save draft." : "Save draft schedule"}
              >
                💾 {savingDraft ? 'Saving Draft...' : 'Save Draft'}
                {hasUnsavedChanges && <span className="asb-unsaved-dot" title="Unsaved changes" />}
              </button>
            </div>
        </div>
      )}

      {/* ==================================================================================== */}
      {/* MODAL: REQUEST MANDATORY COURSE REMOVAL (Requirement 64) */}
      {/* ==================================================================================== */}
        {removalModalOpen && (userRole === 'ADVISOR' || (user?.role || '').toLowerCase() === 'advisor') && (() => {        const selectedCourse =
          (mandatoryData?.mandatoryCandidates?.failedCourses || []).find(
            (c) => c.courseId === removalCourseId
          ) ||
          (mandatoryData?.mandatoryCandidates?.unattendedCourses || []).find(
            (c) => c.courseId === removalCourseId
          ) ||
          null;

        const selectedReason = REMOVAL_REASONS.find((r) => r.key === removalReason) || null;
        const canSubmit = !removalSubmitting && !!removalCourseId && !!removalReason;

        return (
          <div
            className="asb-modal-overlay"
            role="dialog"
            aria-modal="true"
            onClick={(e) => {
              if (e.target === e.currentTarget && !removalSubmitting) setRemovalModalOpen(false);
            }}
          >
            <div className="asb-modal-box" style={{ width: 560 }}>
              <div className="asb-modal-head">
                <div>
                  <h3>Request Mandatory Course Removal</h3>
                  <p style={{ color: 'var(--asb-muted)', fontSize: '0.82rem', margin: '2px 0 0' }}>
                    {student?.fullName || studentIdentifier} · {student?.studentId || studentIdentifier}
                  </p>
                </div>
                <button
                  type="button"
                  className="asb-modal-close"
                  onClick={() => setRemovalModalOpen(false)}
                  disabled={removalSubmitting}
                >
                  &times;
                </button>
              </div>

              <div className="asb-modal-body" style={{ padding: '18px 20px', gap: 16 }}>
                {/* ── Step 1: Course ── */}
                <div>
                  <label
                    style={{
                      display: 'block',
                      marginBottom: 6,
                      fontSize: 11,
                      fontWeight: 700,
                      letterSpacing: '0.04em',
                      textTransform: 'uppercase',
                      color: 'var(--asb-muted)',
                    }}
                  >
                    Course
                  </label>
                  <select
                    value={removalCourseId}
                    onChange={(e) => setRemovalCourseId(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: 8,
                      border: '1px solid var(--asb-border-input)',
                      fontSize: '0.9rem',
                      background: '#fff',
                      color: 'var(--asb-ink)',
                    }}
                  >
                    <option value="">— Select a mandatory course —</option>
                    {(mandatoryData?.mandatoryCandidates?.failedCourses || []).length > 0 && (
                      <optgroup label="Failed courses">
                        {(mandatoryData?.mandatoryCandidates?.failedCourses || []).map((c) => (
                          <option key={c.courseId} value={c.courseId}>
                            {c.courseCode} — {c.courseName}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {(mandatoryData?.mandatoryCandidates?.unattendedCourses || []).length > 0 && (
                      <optgroup label="Unattended core">
                        {(mandatoryData?.mandatoryCandidates?.unattendedCourses || []).map((c) => (
                          <option key={c.courseId} value={c.courseId}>
                            {c.courseCode} — {c.courseName}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>

                {/* ── Step 2: Reason ── */}
                <div>
                  <label
                    style={{
                      display: 'block',
                      marginBottom: 6,
                      fontSize: 11,
                      fontWeight: 700,
                      letterSpacing: '0.04em',
                      textTransform: 'uppercase',
                      color: 'var(--asb-muted)',
                    }}
                  >
                    Reason
                  </label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {REMOVAL_REASONS.map((reason) => {
                      const selected = removalReason === reason.key;
                      return (
                        <label
                          key={reason.key}
                          style={{
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: 10,
                            padding: '8px 10px',
                            borderRadius: 8,
                            border: selected ? '1px solid #c9a227' : '1px solid transparent',
                            background: selected ? '#fdf3c4' : 'transparent',
                            cursor: 'pointer',
                            transition: 'background 120ms ease, border-color 120ms ease',
                          }}
                        >
                          <input
                            type="radio"
                            name="removal-reason"
                            value={reason.key}
                            checked={selected}
                            onChange={() => setRemovalReason(reason.key)}
                            style={{ marginTop: 3, accentColor: '#c9a227' }}
                          />
                          <div style={{ flex: 1 }}>
                            <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--asb-ink)' }}>
                              {reason.label}
                            </div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--asb-muted)', marginTop: 1 }}>
                              {reason.description}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* ── Live summary ── */}
                {/* {selectedCourse && selectedReason && (
                  <div
                    style={{
                      background: '#fefce8',
                      border: '1px solid #fde047',
                      borderRadius: 10,
                      padding: '10px 12px',
                      fontSize: '0.82rem',
                      color: '#713f12',
                      lineHeight: 1.5,
                    }}
                  >
                    <strong style={{ display: 'block', marginBottom: 2, color: '#78350f' }}>
                      Request summary
                    </strong>
                    Remove <strong>{selectedCourse.courseCode}</strong> ({selectedCourse.courseName})
                    for <strong>{student?.fullName || studentIdentifier}</strong> on the grounds of{' '}
                    <strong>{selectedReason.label.toLowerCase()}</strong>.
                  </div>
                )} */}

                {removalError && (
                  <div
                    role="alert"
                    style={{
                      background: '#fef2f2',
                      border: '1px solid #fca5a5',
                      color: '#991b1b',
                      padding: '8px 10px',
                      borderRadius: 8,
                      fontSize: '0.82rem',
                    }}
                  >
                    {removalError}
                  </div>
                )}
                {removalSuccess && (
                  <div
                    role="status"
                    style={{
                      background: '#dcfce7',
                      color: '#166534',
                      padding: '8px 10px',
                      borderRadius: 8,
                      fontSize: '0.82rem',
                    }}
                  >
                    {removalSuccess}
                  </div>
                )}
              </div>

              <div
                className="asb-modal-foot"
                style={{ padding: '12px 20px', gap: 8, borderTop: '1px solid var(--asb-border)' }}
              >
                <button
                  type="button"
                  className="asb-btn-outline"
                  onClick={() => setRemovalModalOpen(false)}
                  disabled={removalSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="asb-btn-primary"
                  onClick={handleSubmitRemovalRequest}
                  disabled={!canSubmit}
                  style={{ opacity: canSubmit ? 1 : 0.55, cursor: canSubmit ? 'pointer' : 'not-allowed' }}
                >
                  {removalSubmitting ? 'Submitting…' : 'Submit Request'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ==================================================================================== */}
      {/* MODAL: ADD BACHELOR PROJECT (Winter / Spring of current term's year) */}
      {/* ==================================================================================== */}
      {bachelorModalOpen && (
        <div
          className="asb-modal-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget && !bachelorSubmitting) setBachelorModalOpen(false);
          }}
        >
          <div className="asb-modal-box" style={{ width: 560 }}>
            <div className="asb-modal-head">
              <h3>Add Bachelor Project</h3>
              <button
                type="button"
                className="asb-modal-close"
                onClick={() => setBachelorModalOpen(false)}
                disabled={bachelorSubmitting}
              >
                &times;
              </button>
            </div>

            <div className="asb-modal-body">
              {/* Student summary */}
              <div
                style={{
                  background: '#faf9f5',
                  border: '1px solid var(--asb-border)',
                  borderRadius: 10,
                  padding: 14,
                  fontSize: 13,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                <div><strong>Student:</strong> {student?.fullName || studentIdentifier}</div>
                <div><strong>ID:</strong> {student?.studentId || studentIdentifier}</div>
                <div><strong>Passed Credit Hours:</strong> {student?.passedCreditHours ?? 0}</div>
              </div>

              {/* Term selector */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--asb-ink)' }}>
                  Select term for Bachelor Project
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  {bachelorTermOptions.map((opt) => {
                    const selected = bachelorTerm === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setBachelorTerm(opt.value)}
                        style={{
                          flex: 1,
                          padding: '10px 14px',
                          borderRadius: 10,
                          border: selected
                            ? '1.5px solid var(--asb-yellow-strong)'
                            : '1px solid var(--asb-border-input)',
                          background: selected ? 'var(--asb-yellow)' : '#ffffff',
                          color: 'var(--asb-ink)',
                          fontWeight: 600,
                          fontSize: 13,
                          cursor: 'pointer',
                        }}
                        aria-pressed={selected}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <span style={{ fontSize: 11, color: '#737373' }}>
                  Only Winter or Spring of the current term's year ({currentTerm}) is allowed.
                </span>
              </div>

              {/* Rules summary */}
              <div
                style={{
                  background: '#fefce8',
                  border: '1px solid #fde047',
                  borderRadius: 10,
                  padding: 12,
                  fontSize: 12.5,
                  color: '#713f12',
                  lineHeight: 1.55,
                }}
              >
                <strong style={{ display: 'block', marginBottom: 4 }}>Bachelor Project Rules</strong>
                <ul style={{ margin: 0, paddingLeft: 16 }}>
                  <li>Up to <strong>four courses total</strong> with the project (currently {totalCourseCount}).</li>
                  <li>At most <strong>two core courses</strong> (currently {coreCount}).</li>
                  <li>At most <strong>two humanities courses</strong> (currently {humanitiesCount}).</li>
                  <li>Humanities = German courses, Seminar, Introduction to Management, Project Management.</li>
                  <li>Humanities are treated as <strong>extra hours</strong> and follow the extra-hours approval &amp; payment flow.</li>
                </ul>
              </div>

              {bachelorError && (
                <div
                  style={{
                    background: '#fef2f2',
                    border: '1px solid #fca5a5',
                    color: '#991b1b',
                    padding: 10,
                    borderRadius: 8,
                    fontSize: 12.5,
                  }}
                >
                  {bachelorError}
                </div>
              )}
            </div>

            <div className="asb-modal-foot">
              <button
                type="button"
                className="asb-btn-outline"
                onClick={() => setBachelorModalOpen(false)}
                disabled={bachelorSubmitting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="asb-btn-yellow"
                disabled={bachelorSubmitting || !bachelorTerm || bachelorRuleViolations.length > 0}
                onClick={async () => {
                  setBachelorError('');
                  setBachelorSubmitting(true);
                  try {
                    await handleAddBachelorProject(bachelorTerm);
                    setBachelorModalOpen(false);
                  } catch (err) {
                    setBachelorError(
                      err?.response?.data?.message || 'Failed to add Bachelor Project.'
                    );
                  } finally {
                    setBachelorSubmitting(false);
                  }
                }}
              >
                {bachelorSubmitting ? 'Adding...' : 'Confirm & Add Project'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================================== */}
      {/* VIEW 2: WEEKLY SCHEDULE BUILDER (Side-by-side: Offerings of Selected Courses & Grid) */}
      {/* ==================================================================================== */}
      {currentView === 'SCHEDULE' && (
        <div className="asb-builder-split-layout">
            {/* LEFT 360px: COURSE OFFERINGS OF SELECTED COURSES */}
            <div className="asb-offerings-column">
              <div style={{ borderBottom: '1px solid #f0f0f0', paddingBottom: 10 }}>
                <h3 style={{ margin: '0 0 4px 0', fontSize: 15, fontWeight: 700 }}>
                  Course Offerings ({draftedCoursesList.length} Courses)
                </h3>
                <span style={{ fontSize: 12, color: '#737373' }}>
                  Available lecture, tutorial, and lab slots with live seat capacities for {currentTerm}.
                </span>
              </div>

              {loadingOfferings ? (
                <div style={{ textAlign: 'center', padding: '2rem', color: '#737373', fontSize: 13 }}>
                  Loading available slots and capacities...
                </div>
              ) : (
                draftedCoursesList.map((course) => {
                  const offering = selectedCoursesOfferings[course.courseCode];
                  const components = offering?.components;

                  return (
                    <div key={course.courseCode} className="asb-course-offering-box">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <strong style={{ fontSize: 14 }}>{course.courseCode}</strong>
                          <div style={{ fontSize: 12, color: '#737373' }}>{course.courseName}</div>
                        </div>
                        <span className="asb-course-badge-core">{course.creditHours} Credit Hours</span>
                      </div>

                      {/* Lectures */}
                      {(components?.lectures || []).length > 0 && (
                        <div>
                          <div style={{ fontSize: 11, fontWeight: 700, color: '#0369a1', textTransform: 'uppercase', marginBottom: 4 }}>
                            Lectures
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            {components.lectures.map((slot) => {
                              const isFull = slot.isFull || slot.remainingCapacity <= 0;
                              const isAssigned = (draftSchedule?.slots || []).some(
                                (s) => (s.slotId || s._id) === slot._id
                              );

                              return (
                                <div key={slot._id} className={`asb-slot-option-row ${isAssigned ? 'assigned' : ''}`}>
                                  <div>
                                    <strong>G{slot.groupNumber}</strong> • {slot.day} S{slot.slotNumber} ({slot.location || 'TBA'})
                                  </div>
                                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                    <span
                                      className={`asb-slot-cap-pill ${
                                        isFull ? 'red' : slot.remainingCapacity <= 5 ? 'yellow' : 'green'
                                      }`}
                                    >
                                      {isFull ? 'FULL' : `${slot.remainingCapacity} seats`}
                                    </span>
                                    {isAssigned ? (
                                      <span style={{ fontSize: 11, fontWeight: 700, color: '#166534' }}>✓ Placed</span>
                                    ) : (
                                      <button
                                        type="button"
                                        className="asb-btn-yellow"
                                        style={{ padding: '3px 8px', fontSize: 11 }}
                                        onClick={() => handleAssignSingleSlot(course.courseCode, slot._id, 'lecture')}
                                        disabled={isFull || loading}
                                      >
                                        + Assign
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Tutorials */}
                      {(components?.tutorials || []).length > 0 && (
                        <div>
                          <div style={{ fontSize: 11, fontWeight: 700, color: '#854d0e', textTransform: 'uppercase', marginBottom: 4 }}>
                            Tutorials
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            {components.tutorials.map((slot) => {
                              const isFull = slot.isFull || slot.remainingCapacity <= 0;
                              const isAssigned = (draftSchedule?.slots || []).some(
                                (s) => (s.slotId || s._id) === slot._id
                              );

                              return (
                                <div key={slot._id} className={`asb-slot-option-row ${isAssigned ? 'assigned' : ''}`}>
                                  <div>
                                    <strong>G{slot.groupNumber}</strong> • {slot.day} S{slot.slotNumber} ({slot.location || 'TBA'})
                                  </div>
                                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                    <span
                                      className={`asb-slot-cap-pill ${
                                        isFull ? 'red' : slot.remainingCapacity <= 5 ? 'yellow' : 'green'
                                      }`}
                                    >
                                      {isFull ? 'FULL' : `${slot.remainingCapacity} seats`}
                                    </span>
                                    {isAssigned ? (
                                      <span style={{ fontSize: 11, fontWeight: 700, color: '#166534' }}>✓ Placed</span>
                                    ) : (
                                      <button
                                        type="button"
                                        className="asb-btn-yellow"
                                        style={{ padding: '3px 8px', fontSize: 11 }}
                                        onClick={() => handleAssignSingleSlot(course.courseCode, slot._id, 'tutorial')}
                                        disabled={isFull || loading}
                                      >
                                        + Assign
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Labs */}
                      {(components?.labs || []).length > 0 && (
                        <div>
                          <div style={{ fontSize: 11, fontWeight: 700, color: '#166534', textTransform: 'uppercase', marginBottom: 4 }}>
                            Labs
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            {components.labs.map((slot) => {
                              const isFull = slot.isFull || slot.remainingCapacity <= 0;
                              const isAssigned = (draftSchedule?.slots || []).some(
                                (s) => (s.slotId || s._id) === slot._id
                              );

                              return (
                                <div key={slot._id} className={`asb-slot-option-row ${isAssigned ? 'assigned' : ''}`}>
                                  <div>
                                    <strong>G{slot.groupNumber}</strong> • {slot.day} S{slot.slotNumber} ({slot.location || 'TBA'})
                                  </div>
                                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                    <span
                                      className={`asb-slot-cap-pill ${
                                        isFull ? 'red' : slot.remainingCapacity <= 5 ? 'yellow' : 'green'
                                      }`}
                                    >
                                      {isFull ? 'FULL' : `${slot.remainingCapacity} seats`}
                                    </span>
                                    {isAssigned ? (
                                      <span style={{ fontSize: 11, fontWeight: 700, color: '#166534' }}>✓ Placed</span>
                                    ) : (
                                      <button
                                        type="button"
                                        className="asb-btn-yellow"
                                        style={{ padding: '3px 8px', fontSize: 11 }}
                                        onClick={() => handleAssignSingleSlot(course.courseCode, slot._id, 'lab')}
                                        disabled={isFull || loading}
                                      >
                                        + Assign
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* RIGHT: DRAFT SCHEDULE (WEEKLY TIMETABLE GRID) */}
            <div className="asb-calendar-column">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <div>
                  <h3 style={{ margin: '0 0 2px 0', fontSize: 16, fontWeight: 700 }}>
                    Student Draft Weekly Schedule
                  </h3>
                  <span style={{ fontSize: 12, color: '#737373' }}>
                    Assigned timetable for {student?.studentId || studentIdentifier} ({currentTerm})
                  </span>
                </div>

                {/* BACH801 indicator pill — shown only when the Bachelor Project is in the draft.
                    It has no timetable slots, so it can't appear in the grid; the pill keeps it
                    visible without cluttering the Course Offerings column. */}
                {bachelorProjectAlreadyAdded && (
                  <span
                    title="Bachelor Project — has no fixed timetable slots"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '6px 14px',
                      borderRadius: 999,
                      background: '#fefce8',
                      border: '1px solid #fde047',
                      color: '#713f12',
                      fontSize: 12.5,
                      fontWeight: 650,
                      whiteSpace: 'nowrap',
                      boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                    }}
                  >
                    Bachelor Project · BACH801
                  </span>
                )}
              </div>

              <div className="asb-grid-table">
                {/* Days Headers */}
                <div className="asb-grid-day-head" style={{ background: '#e5e5e5' }}>Slot</div>
                {DAYS.map((day) => {
                  const isPrefOff = preferences?.preferences?.preferredDaysOff?.includes(day);
                  return (
                    <div
                      key={day}
                      className="asb-grid-day-head"
                      style={isPrefOff ? { background: '#fef08a', color: '#854d0e' } : {}}
                    >
                      {day} {isPrefOff && '🏖️'}
                    </div>
                  );
                })}

                {/* Slots 1 to 5 */}
                {SLOTS.map((slotObj) => (
                  <React.Fragment key={slotObj.num}>
                    <div className="asb-grid-time-cell">
                      <strong>Slot {slotObj.num}</strong>
                      <span style={{ fontSize: 10 }}>{slotObj.label}</span>
                    </div>

                    {DAYS.map((day) => {
                      const placedSlots = (draftSchedule?.slots || []).filter(
                        (s) => s.day === day && Number(s.slotNumber) === slotObj.num
                      );

                      return (
                        <div
                          key={`${day}-${slotObj.num}`}
                          className={`asb-grid-slot-cell ${placedSlots.length > 0 ? 'occupied' : ''}`}
                        >
                          {placedSlots.map((s, idx) => {
                            const compType = (s.type || s.slotType || 'LEC').toUpperCase();
                            const typeClass = compType.includes('LEC')
                              ? 'lec'
                              : compType.includes('TUT')
                              ? 'tut'
                              : 'lab';

                            return (
                              <div key={s._id || s.slotId || idx} className="asb-grid-placed-card">
                                <div className="asb-grid-placed-card-head">
                                  <span className="asb-placed-code">{s.courseCode}</span>
                                  <span className={`asb-placed-type ${typeClass}`}>{compType}</span>
                                </div>
                                <div className="asb-placed-meta">
                                  G{s.groupNumber || '1'} • {s.location || s.room || 'Room TBA'}
                                </div>
                                <div className="asb-placed-actions">
                                  <button
                                    type="button"
                                    className="asb-placed-btn"
                                    onClick={() => handleOpenChangeSlot(s)}
                                    title="Requirement 77: Swap slot"
                                  >
                                    Swap
                                  </button>
                                  <button
                                    type="button"
                                    className="asb-placed-btn"
                                    style={{ color: '#dc2626' }}
                                    onClick={() => promptRemoveSlot(s.slotId || s._id, s.courseCode, s)}
                                    title="Requirement 78: Remove slot"
                                  >
                                    ✕
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </React.Fragment>
                ))}
              </div>
            </div>
          </div>
      )}

      {/* ==================================================================================== */}
      {/* MODAL: CHANGE ASSIGNED SLOT (Req 77) */}
      {/* ==================================================================================== */}
      {changeModalOpen && slotToChange && (
        <div className="asb-modal-overlay">
          <div className="asb-modal-box" style={{ width: 520 }}>
            <div className="asb-modal-head">
              <h3>Swap Slot for {slotToChange.courseCode}</h3>
              <button type="button" className="asb-modal-close" onClick={() => setChangeModalOpen(false)}>
                &times;
              </button>
            </div>

            <div className="asb-modal-body">
              <div style={{ background: '#f5f5f5', padding: 12, borderRadius: 10, fontSize: 13 }}>
                <strong>Current:</strong> {slotToChange.day} • Slot {slotToChange.slotNumber} • Group{' '}
                {slotToChange.groupNumber} ({slotToChange.type || 'Lecture'})
              </div>

              <span style={{ fontSize: 12, fontWeight: 600, color: '#525252' }}>
                Select Alternative Group of Matching Component Type:
              </span>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {(slotToChange.options || []).map((alt) => {
                  const isFull = alt.remainingCapacity <= 0;
                  const isSelected = newSlotPick === alt._id;
                  return (
                    <div
                      key={alt._id}
                      style={{
                        border: isSelected ? '2px solid #171717' : '1px solid #e5e5e5',
                        borderRadius: 10,
                        padding: 10,
                        background: isSelected ? '#f5f5f5' : isFull ? '#fafafa' : '#ffffff',
                        cursor: isFull ? 'not-allowed' : 'pointer',
                        opacity: isFull ? 0.6 : 1,
                      }}
                      onClick={() => !isFull && setNewSlotPick(alt._id)}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <strong>Group {alt.groupNumber}</strong>
                        <span className="asb-slot-cap-pill green">
                          {alt.remainingCapacity} seats left
                        </span>
                      </div>
                      <div style={{ fontSize: 12, color: '#737373', marginTop: 4 }}>
                        {alt.day} • Slot {alt.slotNumber} • {alt.location}
                      </div>
                    </div>
                  );
                })}
                {(slotToChange.options || []).length === 0 && (
                  <div style={{ color: '#737373', padding: '1rem', textAlign: 'center', fontSize: 13 }}>
                    No alternative slots available for this component.
                  </div>
                )}
              </div>
            </div>

            <div className="asb-modal-foot">
              <button type="button" className="asb-btn-outline" onClick={() => setChangeModalOpen(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="asb-btn-yellow"
                onClick={handleConfirmChangeSlot}
                disabled={loading || !newSlotPick}
              >
                Confirm Swap (Req 77)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================================== */}
      {/* MODAL: PRE-PROCESSING VALIDATION (Req 79) */}
      {/* ==================================================================================== */}
      {validationModalOpen && (
        <div className="asb-modal-overlay">
          <div className="asb-modal-box">
            <div className="asb-modal-head">
              <h3>Schedule Integrity Validation (Req 79)</h3>
              <button type="button" className="asb-modal-close" onClick={() => setValidationModalOpen(false)}>
                &times;
              </button>
            </div>

            <div className="asb-modal-body">
              {validating ? (
                <div style={{ textAlign: 'center', padding: '2rem', color: '#737373' }}>
                  Running validation checks across academic regulations...
                </div>
              ) : validationData ? (
                <>
                  <div
                    style={{
                      background: validationData.isValid ? '#f0fdf4' : '#fef2f2',
                      border: validationData.isValid ? '1px solid #86efac' : '1px solid #fca5a5',
                      borderRadius: 12,
                      padding: 16,
                      color: validationData.isValid ? '#166534' : '#991b1b',
                    }}
                  >
                    <h4 style={{ margin: 0, fontSize: 16 }}>
                      {validationData.isValid
                        ? '✅ Schedule is 100% Valid!'
                        : `❌ Validation Failed (${validationData.errorCount || 1} issues)`}
                    </h4>
                    <p style={{ margin: '6px 0 0', fontSize: 13 }}>
                      {validationData.isValid
                        ? 'Prerequisites, core courses, slot assignments, capacities, and credit hours are all valid.'
                        : 'Resolve the following blocking issues before marking ready for review or processing.'}
                    </p>
                  </div>

                  {validationData.issues?.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <strong>Issues:</strong>
                      {validationData.issues.map((iss, i) => (
                        <div key={i} style={{ color: '#991b1b', fontSize: 13 }}>
                          • {iss.message || iss}
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : null}
            </div>

            <div className="asb-modal-foot">
              <button type="button" className="asb-btn-dark" onClick={() => setValidationModalOpen(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================================== */}
      {/* MODAL: REOPEN SCHEDULE REASON (Req 82) - Pattern 1 Modern Alert Dialog */}
      {/* ==================================================================================== */}
      {reopenModalOpen && (
        <div
          className="asb-confirm-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setReopenModalOpen(false);
          }}
        >
          <section
            className="asb-confirm-card"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="asb-reopen-title"
            aria-describedby="asb-reopen-description"
          >
            <div className="asb-confirm-icon danger" aria-hidden="true">
              !
            </div>
            <p className="asb-confirm-eyebrow">SCHEDULE OVERRIDE</p>
            <h2 id="asb-reopen-title">Reopen Advising Schedule?</h2>
            <p id="asb-reopen-description">
              Reopening returns this schedule to draft status, increments the version number, and hides the weekly schedule from the student until marked ready for review again.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 8 }}>
              <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--asb-danger)' }}>
                Mandatory Reopening Reason *:
              </label>
              <textarea
                rows={3}
                placeholder="Provide detailed justification for reopening this schedule..."
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
                style={{
                  padding: '10px 12px',
                  borderRadius: 10,
                  border: '1px solid var(--asb-border-input)',
                  fontSize: 13,
                  fontFamily: 'inherit',
                  resize: 'vertical',
                }}
                required
              />
            </div>

            <div className="asb-confirm-actions">
              <button
                type="button"
                className="asb-confirm-cancel"
                onClick={() => setReopenModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="asb-confirm-submit danger"
                onClick={handleConfirmReopenSchedule}
                disabled={processingAction || !reopenReason.trim()}
              >
                {processingAction ? 'Reopening...' : 'Confirm Reopen'}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* ==================================================================================== */}
      {/* CONFIRMATION / DELETE ALERT DIALOG (Pattern 1 Modern Alert Dialog) */}
      {/* ==================================================================================== */}
      {renderConfirmDialog()}

      {/* ==================================================================================== */}
      {/* MODAL: SCHEDULE AUDIT HISTORY (Req 123) */}
      {/* ==================================================================================== */}
      {historyModalOpen && (
        <div className="asb-modal-overlay">
          <div className="asb-modal-box" style={{ width: 800 }}>
            <div className="asb-modal-head">
              <h3>Schedule Version & Processing 📋 History (Req 123)</h3>
              <button type="button" className="asb-modal-close" onClick={() => setHistoryModalOpen(false)}>
                &times;
              </button>
            </div>

            <div className="asb-modal-body">
              {historyLoading ? (
                <div style={{ textAlign: 'center', padding: '2rem', color: '#737373' }}>
                  Loading schedule history entries...
                </div>
              ) : historyLogs.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '2rem', color: '#737373' }}>
                  No processing or reopening actions recorded for this student.
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                    <thead>
                      <tr style={{ borderBottom: '2px solid #e5e5e5', color: '#171717' }}>
                        <th style={{ padding: '8px 10px' }}>Action</th>
                        <th style={{ padding: '8px 10px' }}>Version</th>
                        <th style={{ padding: '8px 10px' }}>Staff Member</th>
                        <th style={{ padding: '8px 10px' }}>Role</th>
                        <th style={{ padding: '8px 10px' }}>Date & Time</th>
                        <th style={{ padding: '8px 10px' }}>Reopening Reason</th>
                      </tr>
                    </thead>
                    <tbody>
                      {historyLogs.map((log, index) => (
                        <tr key={log._id || index} style={{ borderBottom: '1px solid #f0f0f0' }}>
                          <td style={{ padding: '8px 10px' }}>
                            <span
                              className={`asb-status-pill ${
                                log.action?.includes('REOPEN') ? 'draft' : 'ready'
                              }`}
                              style={{ fontSize: 11 }}
                            >
                              {log.action}
                            </span>
                          </td>
                          <td style={{ padding: '8px 10px', fontWeight: 700 }}>v{log.scheduleVersion || 1}</td>
                          <td style={{ padding: '8px 10px' }}>
                            <div>{log.userId?.fullName || 'System Staff'}</div>
                            <div style={{ color: '#737373', fontSize: 11 }}>{log.userId?.email || '—'}</div>
                          </td>
                          <td style={{ padding: '8px 10px' }}>{log.userId?.role || '—'}</td>
                          <td style={{ padding: '8px 10px', color: '#525252' }}>
                            {log.actionDate ? new Date(log.actionDate).toLocaleString() : '—'}
                          </td>
                          <td
                            style={{
                              padding: '8px 10px',
                              color: log.reopeningReason ? '#dc2626' : '#a3a3a3',
                              fontStyle: log.reopeningReason ? 'italic' : 'normal',
                            }}
                          >
                            {log.reopeningReason ? `"${log.reopeningReason}"` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="asb-modal-foot">
              <button type="button" className="asb-btn-dark" onClick={() => setHistoryModalOpen(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
