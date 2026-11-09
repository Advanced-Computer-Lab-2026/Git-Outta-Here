// Requirements 70-82, 123: Advising Schedule Builder
// Clean, smart schedule builder matching the global design system:
// View 1: Course Planning (Mandatory core + Gated eligible electives + Compact draft summary)
// View 2: Weekly Schedule Format (Course offerings of selected courses beside the interactive timetable grid)
// Auto-detects current active term, loads student from advisees/URL, live credit-hours HUD (Req 73),
// slot capacities (Req 75), assign/change/remove slots (Req 76-78), validation (Req 79), review/process/reopen (Req 80-82), and history audit (Req 123).

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { advisorService } from '../../services/advisorService';
import { termService } from '../../services/termService';
import { studentService } from '../../services/studentService';
import { PillButton } from '../administrator/ui';
import './AdvisingScheduleBuilder.css';

const DAYS = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];
const SLOTS = [
  { num: 1, start: '08:15', end: '09:45', label: '08:15 – 09:45' },
  { num: 2, start: '10:00', end: '11:30', label: '10:00 – 11:30' },
  { num: 3, start: '11:45', end: '13:15', label: '11:45 – 13:15' },
  { num: 4, start: '13:45', end: '15:15', label: '13:45 – 15:15' },
  { num: 5, start: '15:45', end: '17:15', label: '15:45 – 17:15' },
];

function getSlotNumber(slot) {
  if (slot?.slotNumber && Number(slot.slotNumber) >= 1 && Number(slot.slotNumber) <= 5) {
    return Number(slot.slotNumber);
  }
  const startTime = slot?.startTime;
  if (!startTime) return 1;

  const [hours, mins] = String(startTime).split(':').map(Number);
  if (Number.isNaN(hours)) return 1;
  const minutes = hours * 60 + (Number.isNaN(mins) ? 0 : mins);

  if (minutes < 10 * 60) return 1;
  if (minutes < 11 * 60 + 40) return 2;
  if (minutes < 13 * 60 + 30) return 3;
  if (minutes < 15 * 60 + 30) return 4;
  return 5;
}

function parseMinutes(timeStr) {
  if (!timeStr) return 0;
  const [h, m] = String(timeStr).split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function doSlotsOverlap(a, b) {
  if (!a || !b) return false;
  if (a.day !== b.day) return false;
  if (a.startTime && a.endTime && b.startTime && b.endTime) {
    const startA = parseMinutes(a.startTime);
    const endA = parseMinutes(a.endTime);
    const startB = parseMinutes(b.startTime);
    const endB = parseMinutes(b.endTime);
    return Math.max(startA, startB) < Math.min(endA, endB);
  }
  return getSlotNumber(a) === getSlotNumber(b);
}

function getShortComponentType(typeStr) {
  const t = String(typeStr || 'LEC').toUpperCase();
  if (t.includes('LEC')) return 'LEC';
  if (t.includes('TUT')) return 'TUT';
  if (t.includes('LAB')) return 'LAB';
  return t.slice(0, 3);
}

function normalizeComponentType(typeStr) {
  const t = String(typeStr || 'lecture').toLowerCase();
  if (t.includes('lec')) return 'lecture';
  if (t.includes('tut')) return 'tutorial';
  if (t.includes('lab')) return 'lab';
  return t;
}

function getFullComponentLabel(typeStr) {
  const norm = normalizeComponentType(typeStr);
  if (norm === 'lecture') return 'Lecture';
  if (norm === 'tutorial') return 'Tutorial';
  if (norm === 'lab') return 'Lab';
  return 'Lecture';
}

function adjustOfferingSlotCapacity(prevOfferings, courseCode, slotId, delta) {
  if (!courseCode || !slotId || !prevOfferings?.[courseCode]) return prevOfferings;
  const targetId = String(slotId);
  const courseData = prevOfferings[courseCode];
  const updateList = (list = []) =>
    list.map((s) => {
      if (String(s.slotId || s._id) !== targetId) return s;
      const nextRem = Math.max(0, (s.remainingCapacity ?? 0) + delta);
      return {
        ...s,
        remainingCapacity: nextRem,
        isAvailable: nextRem > 0,
      };
    });

  const nextSlots = courseData.slots
    ? {
        lectures: updateList(courseData.slots.lectures),
        tutorials: updateList(courseData.slots.tutorials),
        labs: updateList(courseData.slots.labs),
      }
    : undefined;

  const nextComponents = courseData.components
    ? {
        lectures: updateList(courseData.components.lectures),
        tutorials: updateList(courseData.components.tutorials),
        labs: updateList(courseData.components.labs),
      }
    : undefined;

  return {
    ...prevOfferings,
    [courseCode]: {
      ...courseData,
      ...(nextSlots ? { slots: nextSlots } : {}),
      ...(nextComponents ? { components: nextComponents } : {}),
      ...(courseData.allSlots ? { allSlots: updateList(courseData.allSlots) } : {}),
    },
  };
}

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
  const selectedCoursesOfferingsRef = useRef({});
  useEffect(() => {
    selectedCoursesOfferingsRef.current = selectedCoursesOfferings;
  }, [selectedCoursesOfferings]);
  const [loadingOfferings, setLoadingOfferings] = useState(false);
  const [selectedCourseCode, setSelectedCourseCode] = useState(null);
  const [changingSlot, setChangingSlot] = useState(null);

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

  // Live refs & serialized sync queue to prevent Add/Remove button glitches on rapid clicks
  const draftScheduleRef = React.useRef(draftSchedule);
  useEffect(() => {
    draftScheduleRef.current = draftSchedule;
  }, [draftSchedule]);

  const creditHoursRef = React.useRef(creditHours);
  useEffect(() => {
    creditHoursRef.current = creditHours;
  }, [creditHours]);

  const courseMutationSeqRef = React.useRef(0);
  const courseSyncChainRef = React.useRef(Promise.resolve());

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
        draftScheduleRef.current = actualDraft;
        setDraftSchedule(actualDraft);
        const batchOfferings = dRes.value?.data?.offeringsByCourse;
        if (batchOfferings && typeof batchOfferings === 'object') {
          selectedCoursesOfferingsRef.current = {
            ...selectedCoursesOfferingsRef.current,
            ...batchOfferings,
          };
          setSelectedCoursesOfferings((prev) => ({ ...prev, ...batchOfferings }));
        }
      } else {
        draftScheduleRef.current = null;
        setDraftSchedule(null);
      }
      if (chRes.status === 'fulfilled') {
        const raw = chRes.value?.data || {};
        const loadedCH = {
          selectedHours: raw.selectedCreditHours ?? raw.selectedHours ?? 0,
          allowedHours: raw.allowedCreditHours ?? raw.allowedHours ?? 18,
          extraHours: raw.extraCreditHours ?? raw.extraHours ?? 0,
          totalAllowedHours: raw.totalAllowedHours ?? ((raw.allowedCreditHours || 18) + (raw.extraCreditHours || 0)),
          remainingHours: raw.remainingCreditHours ?? raw.remainingHours ?? 18,
          isOverLimit: raw.isOverLimit ?? false,
        };
        creditHoursRef.current = loadedCH;
        setCreditHours(loadedCH);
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

  // Stable key of selected course codes so slot mutations don't trigger full re-fetches
  const draftedCourseCodesKey = [
    ...new Set([
      ...(draftSchedule?.slots?.map((s) => s.courseCode) || []),
      ...(draftSchedule?.courses?.map((c) => c.course?.courseCode || c.courseCode) || []),
    ]),
  ]
    .filter((code) => code && code.toUpperCase() !== 'BACH801')
    .sort()
    .join(',');

  // Preload & cache course offering slots immediately (only fetching courses not yet in cache)
  const loadOfferingsForSelectedCourses = useCallback(async (silent = false) => {
    if (!studentIdentifier || !draftedCourseCodesKey) return;
    const codes = draftedCourseCodesKey.split(',').filter(Boolean);
    const missingCodes = codes.filter((c) => !selectedCoursesOfferingsRef.current[c]);
    if (missingCodes.length === 0) {
      setLoadingOfferings(false);
      return;
    }

    if (!silent && Object.keys(selectedCoursesOfferingsRef.current).length === 0) {
      setLoadingOfferings(true);
    }
    try {
      await Promise.all(
        missingCodes.map(async (code) => {
          try {
            const res = await advisorService.getCourseAvailableSlots(studentIdentifier, code, currentTerm);
            const payload = res?.data || res;
            if (payload) {
              selectedCoursesOfferingsRef.current = {
                ...selectedCoursesOfferingsRef.current,
                [code]: payload,
              };
              setSelectedCoursesOfferings((prev) => ({ ...prev, [code]: payload }));
            }
          } catch (e) {
            console.warn(`Could not load offering slots for ${code}:`, e);
          }
        })
      );
    } finally {
      setLoadingOfferings(false);
    }
  }, [studentIdentifier, draftedCourseCodesKey, currentTerm]);

  // Preload offerings immediately with zero artificial delay
  useEffect(() => {
    if (!draftedCourseCodesKey) return;
    loadOfferingsForSelectedCourses(true);
  }, [draftedCourseCodesKey, loadOfferingsForSelectedCourses]);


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
  const isProcessedLocked = student?.workflowStatus === 'Processed';
  const isElectivesLocked = !isMandatoryResolved || isCreditCeilingReached || isProcessedLocked;

  // ====================================================================================
  // Actions: Course Selection & Draft (Reqs 63, 71, 72, 74)
  // ====================================================================================

  // Add Mandatory Course (Req 63) - Stages course into draft.courses with serialized sync so rapid clicks never glitch
  const handleAddMandatoryCourse = (course) => {
    if (isProcessedLocked) {
      showToast('error', 'Schedule is Processed and locked. Click Reopen Schedule first to make changes.');
      return;
    }
    const code = course?.courseCode;
    if (!code) return;
    const courseId = course.courseId || course._id;
    const courseName = course.courseName || code;
    const creditHoursVal = Number(course.creditHours) || 4;

    const liveDraft = draftScheduleRef.current || draftSchedule || { courses: [], slots: [] };
    const liveCH = creditHoursRef.current || creditHours;

    // Prevent duplicate click if already added
    const alreadyAdded =
      (liveDraft.courses || []).some((item) => (item.courseCode || item.course?.courseCode) === code) ||
      (liveDraft.slots || []).some((s) => s.courseCode === code);
    if (alreadyAdded) return;

    if (liveCH.remainingHours < creditHoursVal) {
      showToast('error', `Cannot add ${code} (${creditHoursVal} CH). Insufficient remaining credit hours (${liveCH.remainingHours} Credit Hours).`);
      return;
    }

    // 1. Synchronous Ref + State Update (0ms latency, immune to rapid-click closures)
    const updatedCourses = [
      ...(liveDraft.courses || []).filter((item) => (item.courseCode || item.course?.courseCode) !== code),
      {
        course: courseId,
        courseCode: code,
        courseName,
        creditHours: creditHoursVal,
        isMandatory: true,
      },
    ];

    const nextDraft = {
      ...liveDraft,
      courses: updatedCourses,
      slots: liveDraft.slots || [],
    };
    const newSelected = (Number(liveCH.selectedHours) || 0) + creditHoursVal;
    const totalAllowed = Number(liveCH.totalAllowedHours) || 18;
    const newRemaining = Math.max(0, totalAllowed - newSelected);
    const nextCH = {
      ...liveCH,
      selectedHours: newSelected,
      remainingHours: newRemaining,
      isOverLimit: newSelected > totalAllowed,
    };

    draftScheduleRef.current = nextDraft;
    creditHoursRef.current = nextCH;
    setDraftSchedule(nextDraft);
    setCreditHours(nextCH);
    setStudent((prev) => (prev ? { ...prev, workflowStatus: 'Draft' } : prev));
    setHasUnsavedChanges(true);
    showToast('success', `Added mandatory course ${code} to draft.`);

    // 2. Serialized background persistence (never overwrites newer clicks)
    const mySeq = ++courseMutationSeqRef.current;
    courseSyncChainRef.current = courseSyncChainRef.current
      .catch(() => {})
      .then(async () => {
        try {
          const latestDraft = draftScheduleRef.current || nextDraft;
          const saveRes = await advisorService.saveDraftSchedule(studentIdentifier, {
            term: currentTerm,
            draftData: {
              courses: latestDraft.courses || [],
              slots: latestDraft.slots || [],
            },
          });

          // Only apply server response if no newer user click happened while in flight
          if (mySeq === courseMutationSeqRef.current) {
            const actualSavedDraft = saveRes?.data?.draft || saveRes?.data || null;
            if (actualSavedDraft) {
              draftScheduleRef.current = actualSavedDraft;
              setDraftSchedule(actualSavedDraft);
            }
            const actualCH = saveRes?.data?.creditHoursSummary || saveRes?.creditHoursSummary;
            if (actualCH) {
              const syncedCH = {
                selectedHours: actualCH.selectedCreditHours ?? nextCH.selectedHours,
                allowedHours: actualCH.allowedCreditHours ?? nextCH.allowedHours,
                extraHours: actualCH.extraCreditHours ?? nextCH.extraHours,
                totalAllowedHours: actualCH.totalAllowedHours ?? nextCH.totalAllowedHours,
                remainingHours: actualCH.remainingCreditHours ?? nextCH.remainingHours,
                isOverLimit: actualCH.isOverLimit ?? nextCH.isOverLimit,
              };
              creditHoursRef.current = syncedCH;
              setCreditHours(syncedCH);
            }
          }
        } catch (err) {
          console.error('Failed to persist mandatory course addition:', err);
          if (mySeq === courseMutationSeqRef.current) {
            showToast('error', err.response?.data?.message || err.message || `Failed to save ${code}.`);
          }
        }
      });
  };

  const handleAddBachelorProject = async (termOverride) => {
    if (isProcessedLocked) {
      showToast('error', 'Schedule is Processed and locked. Click Reopen Schedule first to make changes.');
      return;
    }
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
      throw err;
    } finally {
      setLoading(false);
    }
  };

  // Requirement 71: Add Eligible Elective Course (serialized & glitch-free)
  const handleAddElectiveCourse = (course) => {
    if (isProcessedLocked) {
      showToast('error', 'Schedule is Processed and locked. Click Reopen Schedule first to make changes.');
      return;
    }
    if (isElectivesLocked) {
      showToast('error', 'Resolve mandatory requirements before adding electives.');
      return;
    }
    const code = course?.courseCode;
    if (!code) return;
    const courseId = course._id || course.courseId;
    const courseName = course.courseName || code;
    const creditHoursVal = Number(course.creditHours) || 4;

    const liveDraft = draftScheduleRef.current || draftSchedule || { courses: [], slots: [] };
    const liveCH = creditHoursRef.current || creditHours;

    const alreadyAdded =
      (liveDraft.courses || []).some((item) => (item.courseCode || item.course?.courseCode) === code) ||
      (liveDraft.slots || []).some((s) => s.courseCode === code);
    if (alreadyAdded) return;

    if (liveCH.remainingHours < creditHoursVal) {
      showToast('error', `Cannot add ${code} (${creditHoursVal} CH). Insufficient remaining credit hours.`);
      return;
    }

    // 1. Synchronous Ref + State Update (0ms latency)
    const updatedCourses = [
      ...(liveDraft.courses || []).filter((item) => (item.courseCode || item.course?.courseCode) !== code),
      { course: courseId, courseCode: code, courseName, creditHours: creditHoursVal, isMandatory: false },
    ];

    const nextDraft = {
      ...liveDraft,
      courses: updatedCourses,
      slots: liveDraft.slots || [],
    };
    const newSelected = (Number(liveCH.selectedHours) || 0) + creditHoursVal;
    const totalAllowed = Number(liveCH.totalAllowedHours) || 18;
    const newRemaining = Math.max(0, totalAllowed - newSelected);
    const nextCH = {
      ...liveCH,
      selectedHours: newSelected,
      remainingHours: newRemaining,
      isOverLimit: newSelected > totalAllowed,
    };

    draftScheduleRef.current = nextDraft;
    creditHoursRef.current = nextCH;
    setDraftSchedule(nextDraft);
    setCreditHours(nextCH);
    setStudent((prev) => (prev ? { ...prev, workflowStatus: 'Draft' } : prev));
    setHasUnsavedChanges(true);
    showToast('success', `Added elective ${code} to draft.`);

    // 2. Serialized background persistence (waits for any pending mandatory course save first!)
    const mySeq = ++courseMutationSeqRef.current;
    courseSyncChainRef.current = courseSyncChainRef.current
      .catch(() => {})
      .then(async () => {
        try {
          let savedDraft = null;
          let savedCH = null;
          try {
            const res = await advisorService.addEligibleCourse(studentIdentifier, {
              term: currentTerm,
              courseId,
              courseCode: code,
            });
            savedDraft = res?.data?.draft || res?.draft || null;
            savedCH = res?.data?.creditHoursSummary || res?.creditHoursSummary || null;
          } catch (apiErr) {
            // Fallback to saveDraftSchedule with latest courses so UI never glitches or rolls back
            const latestDraft = draftScheduleRef.current || nextDraft;
            const saveRes = await advisorService.saveDraftSchedule(studentIdentifier, {
              term: currentTerm,
              draftData: {
                courses: latestDraft.courses || [],
                slots: latestDraft.slots || [],
              },
            });
            savedDraft = saveRes?.data?.draft || saveRes?.data || null;
            savedCH = saveRes?.data?.creditHoursSummary || saveRes?.creditHoursSummary || null;
          }

          if (mySeq === courseMutationSeqRef.current) {
            if (savedDraft) {
              draftScheduleRef.current = savedDraft;
              setDraftSchedule(savedDraft);
            }
            if (savedCH) {
              const syncedCH = {
                selectedHours: savedCH.selectedCreditHours ?? nextCH.selectedHours,
                allowedHours: savedCH.allowedCreditHours ?? nextCH.allowedHours,
                extraHours: savedCH.extraCreditHours ?? nextCH.extraHours,
                totalAllowedHours: savedCH.totalAllowedHours ?? nextCH.totalAllowedHours,
                remainingHours: savedCH.remainingCreditHours ?? nextCH.remainingHours,
                isOverLimit: savedCH.isOverLimit ?? nextCH.isOverLimit,
              };
              creditHoursRef.current = syncedCH;
              setCreditHours(syncedCH);
            }
          }
        } catch (err) {
          console.error('Failed to persist elective course addition:', err);
          if (mySeq === courseMutationSeqRef.current) {
            showToast('error', err.response?.data?.message || err.message || `Failed to save ${code}.`);
          }
        }
      });
  };

  // Requirement 72: Remove Non-Mandatory Course (serialized & glitch-free)
  const handleRemoveCourse = (courseCode) => {
    if (isProcessedLocked) {
      showToast('error', 'Schedule is Processed and locked. Click Reopen Schedule first to make changes.');
      return;
    }
    if (!courseCode) return;
    const liveDraft = draftScheduleRef.current || draftSchedule || { courses: [], slots: [] };
    const liveCH = creditHoursRef.current || creditHours;

    const currentCourses = liveDraft.courses || [];
    const courseEntry = currentCourses.find((c) => (c.courseCode || c.course?.courseCode) === courseCode);
    const creditHoursVal = Number(courseEntry?.creditHours) || 4;

    const updatedCourses = currentCourses.filter((c) => (c.courseCode || c.course?.courseCode) !== courseCode);
    const updatedSlots = (liveDraft.slots || []).filter((s) => s.courseCode !== courseCode);

    const nextDraft = {
      ...liveDraft,
      courses: updatedCourses,
      slots: updatedSlots,
    };
    const totalAllowed = Number(liveCH.totalAllowedHours) || 18;
    const newSelected = Math.max(0, (Number(liveCH.selectedHours) || 0) - creditHoursVal);
    const newRemaining = Math.max(0, totalAllowed - newSelected);
    const nextCH = {
      ...liveCH,
      selectedHours: newSelected,
      remainingHours: newRemaining,
      isOverLimit: newSelected > totalAllowed,
    };

    // 1. Synchronous Ref + State Update (0ms latency)
    draftScheduleRef.current = nextDraft;
    creditHoursRef.current = nextCH;
    setDraftSchedule(nextDraft);
    setCreditHours(nextCH);
    setStudent((prev) => (prev ? { ...prev, workflowStatus: 'Draft' } : prev));
    setHasUnsavedChanges(true);
    showToast('info', `Removed ${courseCode} from draft.`);

    // 2. Serialized background persistence
    const mySeq = ++courseMutationSeqRef.current;
    courseSyncChainRef.current = courseSyncChainRef.current
      .catch(() => {})
      .then(async () => {
        try {
          let savedDraft = null;
          let savedCH = null;
          try {
            const res = await advisorService.removeEligibleCourse(studentIdentifier, courseCode, currentTerm);
            savedDraft = res?.data?.draft || res?.draft || null;
            savedCH = res?.data?.creditHoursSummary || res?.creditHoursSummary || null;
          } catch (e) {
            const latestDraft = draftScheduleRef.current || nextDraft;
            const saveRes = await advisorService.saveDraftSchedule(studentIdentifier, {
              term: currentTerm,
              draftData: {
                courses: latestDraft.courses || [],
                slots: latestDraft.slots || [],
              },
            });
            savedDraft = saveRes?.data?.draft || saveRes?.data || null;
            savedCH = saveRes?.data?.creditHoursSummary || saveRes?.creditHoursSummary || null;
          }

          if (mySeq === courseMutationSeqRef.current) {
            if (savedDraft) {
              draftScheduleRef.current = savedDraft;
              setDraftSchedule(savedDraft);
            }
            if (savedCH) {
              const syncedCH = {
                selectedHours: savedCH.selectedCreditHours ?? nextCH.selectedHours,
                allowedHours: savedCH.allowedCreditHours ?? nextCH.allowedHours,
                extraHours: savedCH.extraCreditHours ?? nextCH.extraHours,
                totalAllowedHours: savedCH.totalAllowedHours ?? nextCH.totalAllowedHours,
                remainingHours: savedCH.remainingCreditHours ?? nextCH.remainingHours,
                isOverLimit: savedCH.isOverLimit ?? false,
              };
              creditHoursRef.current = syncedCH;
              setCreditHours(syncedCH);
            }
          }
        } catch (err) {
          console.error('Failed to persist course removal:', err);
          if (mySeq === courseMutationSeqRef.current) {
            showToast('error', err.response?.data?.message || err.message || `Failed to remove ${courseCode}.`);
          }
        }
      });
  };

  // Remove course directly in Course Planning if no slots are assigned yet; confirm only if timetable slots would be released
  const promptRemoveCourse = (courseCode, courseName) => {
    if (isProcessedLocked) {
      showToast('error', 'Schedule is Processed and locked. Click Reopen Schedule first to make changes.');
      return;
    }
    const liveDraft = draftScheduleRef.current || draftSchedule;
    const hasAssignedSlots = (liveDraft?.slots || []).some((s) => s.courseCode === courseCode);
    if (!hasAssignedSlots) {
      handleRemoveCourse(courseCode);
      return;
    }
    setConfirmDialog({
      type: 'danger',
      eyebrow: 'REMOVE COURSE',
      title: `Remove ${courseCode} from draft?`,
      message: `Are you sure you want to remove ${courseCode}${courseName ? ` (${courseName})` : ''} from the draft schedule? Its assigned timetable slots will also be released.`,
      confirmText: 'Remove Course',
      confirmVariant: 'danger',
      onConfirm: () => handleRemoveCourse(courseCode),
    });
  };

  // Requirement 74: Save Incomplete Draft
  const handleSaveDraft = async (targetStudentId) => {
    if (isProcessedLocked) {
      showToast('error', 'Schedule is Processed and locked. Click Reopen Schedule first to make changes.');
      return;
    }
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

  // Requirement 76: Assign Slot with 0ms Optimistic UI Update
  const handleAssignSingleSlot = async (courseCode, slotObj) => {
    if (isProcessedLocked) {
      showToast('error', 'Schedule is Processed and locked. Click Reopen Schedule first to make changes.');
      return;
    }
    const slotId = typeof slotObj === 'object' ? (slotObj.slotId || slotObj._id) : slotObj;
    const type = typeof slotObj === 'object' ? slotObj.type : 'lecture';
    if (!slotId || !courseCode) return;

    const prevDraft = draftSchedule;
    const prevOfferings = selectedCoursesOfferings;
    const courseMeta = draftedCoursesList.find((c) => c.courseCode === courseCode);

    const optimisticSlot = typeof slotObj === 'object'
      ? {
          slotId,
          courseCode,
          courseName: courseMeta?.courseName || courseCode,
          componentType: slotObj.type || 'lecture',
          groupNumber: slotObj.groupNumber,
          day: slotObj.day,
          startTime: slotObj.startTime,
          endTime: slotObj.endTime,
          room: slotObj.room,
        }
      : null;

    if (optimisticSlot) {
      setDraftSchedule((prev) => ({
        ...(prev || {}),
        slots: [...(prev?.slots || []), optimisticSlot],
      }));
      setSelectedCoursesOfferings((prev) =>
        adjustOfferingSlotCapacity(prev, courseCode, slotId, -1)
      );
    }

    setStudent((prev) => (prev ? { ...prev, workflowStatus: 'Draft' } : prev));
    setHasUnsavedChanges(true);
    showToast('success', `Assigned ${getShortComponentType(type)} G${slotObj?.groupNumber || ''} for ${courseCode}!`);

    try {
      const payload = {
        term: currentTerm,
        academicTerm: currentTerm,
        slotIds: [slotId],
      };
      if (type === 'lecture') payload.lectureSlotId = slotId;
      else if (type === 'tutorial') payload.tutorialSlotId = slotId;
      else if (type === 'lab') payload.labSlotId = slotId;

      const res = await advisorService.assignCourseSlots(studentIdentifier, courseCode, payload);
      const savedDraft = res?.data?.draft || res?.draft;
      if (savedDraft) setDraftSchedule(savedDraft);
    } catch (err) {
      setDraftSchedule(prevDraft);
      setSelectedCoursesOfferings(prevOfferings);
      showToast('error', err.response?.data?.message || 'Failed to assign slot.');
    }
  };

  // Requirement 77: Start Change Slot Mode (lifts clash detection for this slot across all courses)
  const handleStartChangeSlot = (slot) => {
    setChangingSlot(slot);
    if (!selectedCourseCode && slot.courseCode) {
      setSelectedCourseCode(slot.courseCode);
    }
  };

  // Requirement 77: Execute Swap with target offering slot (supports cross-course overlap replacement & same-course change, 0ms optimistic)
  const handleExecuteSwap = async (targetSlot, targetCourseCode, explicitOldSlot = null) => {
    if (isProcessedLocked) {
      showToast('error', 'Schedule is Processed and locked. Click Reopen Schedule first to make changes.');
      return;
    }
    const slotBeingReplaced = explicitOldSlot || changingSlot;
    if (!slotBeingReplaced || !targetSlot) return;
    const oldSlotId = slotBeingReplaced.slotId || slotBeingReplaced._id;
    const newSlotId = targetSlot.slotId || targetSlot._id;
    const oldCourseCode = slotBeingReplaced.courseCode;
    const newCourseCode = targetCourseCode || selectedCourseCode || slotBeingReplaced.courseCode;
    if (!oldSlotId || !newSlotId) return;

    const prevDraft = draftSchedule;
    const prevOfferings = selectedCoursesOfferings;
    const prevChanging = changingSlot;
    const courseMeta = draftedCoursesList.find((c) => c.courseCode === newCourseCode);

    const replacementEntry = {
      slotId: newSlotId,
      courseCode: newCourseCode,
      courseName: courseMeta?.courseName || newCourseCode,
      componentType: targetSlot.type || slotBeingReplaced.componentType || 'lecture',
      groupNumber: targetSlot.groupNumber,
      day: targetSlot.day,
      startTime: targetSlot.startTime,
      endTime: targetSlot.endTime,
      room: targetSlot.room,
    };

    // 1. Instant 0ms Optimistic Update
    setChangingSlot(null);
    setDraftSchedule((prev) => ({
      ...(prev || {}),
      slots: (prev?.slots || []).map((s) =>
        String(s.slotId || s._id) === String(oldSlotId) ? replacementEntry : s
      ),
    }));
    setSelectedCoursesOfferings((prev) => {
      const afterRelease = adjustOfferingSlotCapacity(prev, oldCourseCode, oldSlotId, +1);
      return adjustOfferingSlotCapacity(afterRelease, newCourseCode, newSlotId, -1);
    });
    setStudent((prev) => (prev ? { ...prev, workflowStatus: 'Draft' } : prev));
    setHasUnsavedChanges(true);
    showToast(
      'success',
      `Replaced ${oldCourseCode} ${getFullComponentLabel(slotBeingReplaced.componentType || slotBeingReplaced.type)} G${slotBeingReplaced.groupNumber} with ${newCourseCode} ${getFullComponentLabel(targetSlot.type)} G${targetSlot.groupNumber}.`
    );

    // 2. Persist atomically on server
    try {
      const res = await advisorService.changeAssignedSlot(studentIdentifier, {
        oldSlotId,
        currentSlotId: oldSlotId,
        newSlotId,
        term: currentTerm,
        academicTerm: currentTerm,
        allowCrossCourse: true,
      });
      const savedDraft = res?.data?.draft || res?.draft;
      if (savedDraft) setDraftSchedule(savedDraft);
    } catch (err) {
      setDraftSchedule(prevDraft);
      setSelectedCoursesOfferings(prevOfferings);
      setChangingSlot(prevChanging);
      showToast('error', err.response?.data?.message || 'Failed to replace slot.');
    }
  };

  // Interactive Click on an Offering Slot Card (Hover & Press to Assign, Replace Overlapping, or Remove)
  const handleClickOfferingSlot = (slot, activeCourseCode, isAssigned, isFull, clashingDraftSlot) => {
    if (isProcessedLocked) {
      showToast('error', 'Schedule is Processed and locked. Click Reopen Schedule first to make changes.');
      return;
    }
    if (!slot || !activeCourseCode) return;

    // 1. If already assigned in draft, prompt to remove it
    if (isAssigned) {
      promptRemoveSlot(slot.slotId || slot._id, activeCourseCode, {
        ...slot,
        courseCode: activeCourseCode,
        componentType: slot.type,
      });
      return;
    }

    // 2. If full, block assignment
    if (isFull) {
      showToast('error', `Slot G${slot.groupNumber} (${getFullComponentLabel(slot.type)}) for ${activeCourseCode} has no remaining seats.`);
      return;
    }

    // 3. If overlapping with a slot already in the draft
    if (clashingDraftSlot) {
      const isSameCourse = clashingDraftSlot.courseCode === activeCourseCode;
      const isSameComponent =
        normalizeComponentType(clashingDraftSlot.componentType || clashingDraftSlot.type) ===
        normalizeComponentType(slot.type);

      if (isSameCourse && !isSameComponent) {
        showToast(
          'error',
          `Cannot replace ${activeCourseCode} ${getFullComponentLabel(clashingDraftSlot.componentType || clashingDraftSlot.type)} with another component of the same course.`
        );
        return;
      }

      setConfirmDialog({
        type: 'warning',
        eyebrow: 'OVERLAPPING SLOT',
        title: 'Replace slot already in draft?',
        message: `This slot (${activeCourseCode} ${getFullComponentLabel(slot.type)} G${slot.groupNumber}) overlaps with ${clashingDraftSlot.courseCode} (${getFullComponentLabel(clashingDraftSlot.componentType || clashingDraftSlot.type)} G${clashingDraftSlot.groupNumber}) on ${slot.day}, Slot ${getSlotNumber(slot)}. Do you want to replace the slot already in the draft with this one?`,
        confirmText: 'Replace Slot',
        confirmVariant: 'dark',
        onConfirm: () => handleExecuteSwap(slot, activeCourseCode, clashingDraftSlot),
      });
      return;
    }

    // 4. Check if the student already has another slot of the same course & same component type in the draft (Req 77 change slot)
    const existingSameCompSlot = (draftSchedule?.slots || []).find(
      (ds) =>
        ds.courseCode === activeCourseCode &&
        normalizeComponentType(ds.componentType || ds.type) === normalizeComponentType(slot.type)
    );

    if (existingSameCompSlot) {
      setConfirmDialog({
        type: 'warning',
        eyebrow: 'CHANGE ASSIGNED SLOT',
        title: `Change ${activeCourseCode} ${getFullComponentLabel(slot.type)} slot?`,
        message: `You already have ${activeCourseCode} ${getFullComponentLabel(slot.type)} G${existingSameCompSlot.groupNumber} (${existingSameCompSlot.day}, Slot ${getSlotNumber(existingSameCompSlot)}) in the draft. Do you want to replace it with G${slot.groupNumber} (${slot.day}, Slot ${getSlotNumber(slot)})?`,
        confirmText: 'Change Slot',
        confirmVariant: 'dark',
        onConfirm: () => handleExecuteSwap(slot, activeCourseCode, existingSameCompSlot),
      });
      return;
    }

    // 5. Otherwise, assign immediately
    handleAssignSingleSlot(activeCourseCode, slot);
  };

  // Legacy Change Slot Modal Handlers (kept for compatibility)
  const handleOpenChangeSlot = async (slot) => {
    handleStartChangeSlot(slot);
  };

  const handleConfirmChangeSlot = async () => {
    if (!slotToChange || !newSlotPick) return;
    try {
      setLoading(true);
      await advisorService.changeAssignedSlot(studentIdentifier, {
        oldSlotId: slotToChange.slotId || slotToChange._id,
        currentSlotId: slotToChange.slotId || slotToChange._id,
        newSlotId: newSlotPick,
        term: currentTerm,
        academicTerm: currentTerm,
        allowCrossCourse: true,
      });
      showToast('success', `Changed slot for ${slotToChange.courseCode} successfully.`);
      setChangeModalOpen(false);
      await loadOfferingsForSelectedCourses(true);
      setHasUnsavedChanges(true);
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Failed to change slot.');
    } finally {
      setLoading(false);
    }
  };

  // Requirement 78: Remove Assigned Slot with 0ms Optimistic UI Update
  const handleRemoveSlot = async (slotId, courseCode, compType) => {
    if (isProcessedLocked) {
      showToast('error', 'Schedule is Processed and locked. Click Reopen Schedule first to make changes.');
      return;
    }
    if (!slotId) return;
    const prevDraft = draftSchedule;
    const prevOfferings = selectedCoursesOfferings;

    // 1. Instant 0ms Optimistic Update
    if (changingSlot && String(changingSlot.slotId || changingSlot._id) === String(slotId)) {
      setChangingSlot(null);
    }
    setDraftSchedule((prev) => ({
      ...(prev || {}),
      slots: (prev?.slots || []).filter((s) => String(s.slotId || s._id) !== String(slotId)),
    }));
    setSelectedCoursesOfferings((prev) =>
      adjustOfferingSlotCapacity(prev, courseCode, slotId, +1)
    );
    setStudent((prev) => (prev ? { ...prev, workflowStatus: 'Draft' } : prev));
    setHasUnsavedChanges(true);
    showToast('info', `Removed ${compType ? getShortComponentType(compType) : ''} slot for ${courseCode}. Seat released.`);

    // 2. Persist on server
    try {
      const res = await advisorService.removeAssignedSlot(studentIdentifier, slotId, currentTerm);
      const savedDraft = res?.data?.draft || res?.draft;
      if (savedDraft) setDraftSchedule(savedDraft);
    } catch (err) {
      setDraftSchedule(prevDraft);
      setSelectedCoursesOfferings(prevOfferings);
      showToast('error', err.response?.data?.message || 'Failed to remove slot.');
    }
  };

  // Pattern 1: Confirmation before removing an assigned timetable slot
  const promptRemoveSlot = (slotId, courseCode, s) => {
    if (isProcessedLocked) {
      showToast('error', 'Schedule is Processed and locked. Click Reopen Schedule first to make changes.');
      return;
    }
    const compType = getShortComponentType(s?.componentType || s?.type || s?.slotType || 'LEC');
    const day = s?.day || 'selected day';
    const slotNum = `Slot ${getSlotNumber(s)}`;
    setConfirmDialog({
      type: 'danger',
      eyebrow: 'RELEASE SEAT',
      title: `Remove ${courseCode} slot?`,
      message: `Are you sure you want to remove this ${compType} slot for ${courseCode} on ${day} (${slotNum})? The reserved seat will be released immediately.`,
      confirmText: 'Remove Slot',
      confirmVariant: 'danger',
      onConfirm: () => handleRemoveSlot(slotId, courseCode, compType),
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

  // Requirements 79 & 80: Mark Ready for Review (validates first; shows Validation Modal if issues exist)
  const handleMarkReadyForReview = async () => {
    if (isProcessedLocked) {
      showToast('error', 'Schedule is already Processed.');
      return;
    }
    setProcessingAction(true);
    setValidating(true);
    try {
      // Flush any pending draft mutations so backend validates the latest draft
      try {
        await courseSyncChainRef.current;
      } catch {
        // ignore
      }
      if (hasUnsavedChangesRef.current) {
        const liveDraft = draftScheduleRef.current || draftSchedule;
        await advisorService.saveDraftSchedule(studentIdentifier, {
          term: currentTerm,
          draftData: {
            courses: liveDraft?.courses || [],
            slots: liveDraft?.slots || [],
          },
        });
        hasUnsavedChangesRef.current = false;
        setHasUnsavedChanges(false);
      }

      // Validate schedule before marking Ready for Student Review (Req 79 & Req 80)
      const valRes = await advisorService.validateDraftSchedule(studentIdentifier, currentTerm);
      const valPayload = valRes?.data || valRes;
      const blockingIssues = valPayload?.blockingIssues || valPayload?.issues || [];

      if (!valPayload?.isValid || blockingIssues.length > 0) {
        setValidationData({
          isValid: false,
          blockingIssues,
          warnings: valPayload?.warnings || [],
          summary: valPayload?.summary || null,
          title: 'Cannot Mark Ready for Student Review',
          subtitle: 'The following validation issues must be resolved in the draft schedule first:',
        });
        setValidationModalOpen(true);
        return;
      }

      // Valid schedule -> confirm marking Ready for Student Review
      setConfirmDialog({
        type: 'warning',
        eyebrow: 'ADVISING WORKFLOW',
        title: 'Mark schedule ready for review?',
        message: `All required courses and slots are valid. The student (${student?.fullName || studentIdentifier}) will receive read-only access to view their completed schedule and submit pre-processing slot-change requests or accept the schedule.`,
        confirmText: 'Mark Ready for Review',
        confirmVariant: 'primary',
        onConfirm: async () => {
          setProcessingAction(true);
          try {
            await advisorService.markScheduleReadyForReview(studentIdentifier, {
              term: currentTerm,
              academicTerm: currentTerm,
            });
            setHasUnsavedChanges(false);
            hasUnsavedChangesRef.current = false;
            showToast('success', 'Schedule marked as Ready for Student Review.');
            await loadWorkspace(studentIdentifier, currentTerm);
          } catch (err) {
            const errIssues =
              err.response?.data?.errors?.validationIssues ||
              err.response?.data?.validationIssues ||
              [];
            if (errIssues.length > 0) {
              setValidationData({
                isValid: false,
                blockingIssues: errIssues,
                warnings: [],
                title: 'Cannot Mark Ready for Student Review',
                subtitle: err.response?.data?.message || 'Resolve the following validation issues first:',
              });
              setValidationModalOpen(true);
            } else {
              showToast('error', err.response?.data?.message || 'Could not mark ready for review.');
            }
          } finally {
            setProcessingAction(false);
          }
        },
      });
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Validation check failed.');
    } finally {
      setValidating(false);
      setProcessingAction(false);
    }
  };

  // Requirement 81: ✔ Process Schedule (Pattern 1 Alert + Blocker Modal)
  const handleProcessSchedule = () => {
    setConfirmDialog({
      type: 'warning',
      eyebrow: 'REGISTRATION FINALIZATION',
      title: 'Process and finalize schedule?',
      message: `This will finalize the schedule for ${student?.fullName || studentIdentifier}, lock course registration for ${currentTerm}, and record an audit log entry in the schedule history.`,
      confirmText: 'Process Schedule',
      confirmVariant: 'dark',
      onConfirm: async () => {
        setProcessingAction(true);
        try {
          await advisorService.processSchedule(studentIdentifier, {
            term: currentTerm,
            academicTerm: currentTerm,
          });
          setHasUnsavedChanges(false);
          hasUnsavedChangesRef.current = false;
          showToast('success', 'Schedule finalized and processed successfully!');
          await loadWorkspace(studentIdentifier, currentTerm);
        } catch (err) {
          const errData = err.response?.data?.errors || err.response?.data || {};
          const valIssues = errData.validationIssues || [];
          const pendingSlots = errData.pendingSlotChanges || [];
          const unresolvedExtra = errData.unresolvedExtraHours || [];

          if (valIssues.length > 0 || pendingSlots.length > 0 || unresolvedExtra.length > 0) {
            setValidationData({
              isValid: false,
              blockingIssues: valIssues,
              pendingSlotChanges: pendingSlots,
              unresolvedExtraHours: unresolvedExtra,
              title: 'Cannot Process Schedule',
              subtitle: err.response?.data?.message || 'Processing is blocked until the following items are resolved:',
            });
            setValidationModalOpen(true);
          } else {
            showToast('error', err.response?.data?.message || 'Processing failed.');
          }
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
        term: currentTerm,
        academicTerm: currentTerm,
        reason: reopenReason.trim(),
      });
      showToast('success', 'Schedule reopened to draft and documented in schedule history.');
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

  // Auto-sync selectedCourseCode whenever drafted courses change or on initial load (Req 75)
  useEffect(() => {
    if (draftedCoursesList.length > 0) {
      if (!selectedCourseCode || !draftedCoursesList.some((c) => c.courseCode === selectedCourseCode)) {
        setSelectedCourseCode(draftedCoursesList[0].courseCode);
      }
    } else {
      setSelectedCourseCode(null);
    }
  }, [draftedCoursesList, selectedCourseCode]);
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
                        : rawStatus === 'Ready for Student Review' || rawStatus === 'Ready to Process'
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
                  : student?.workflowStatus === 'Ready for Student Review' || student?.workflowStatus === 'Ready to Process'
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
            <button
              type="button"
              className="asb-btn-neutral"
              onClick={() => {
                if (!hasUnsavedChanges) {
                  setChangingSlot(null);
                  setCurrentView('PLANNING');
                  return;
                }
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
                    setChangingSlot(null);
                    setCurrentView('PLANNING');
                  },
                  onSecondary: () => {
                    setHasUnsavedChanges(false);
                    setConfirmDialog(null);
                    setChangingSlot(null);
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
          )}
        </div>
      </header>

      {/* PROCESSED LOCK BANNER (Req 81 & Req 82) */}
      {isProcessedLocked && (
        <div
          style={{
            background: '#fef2f2',
            border: '1px solid #fca5a5',
            borderRadius: 'var(--asb-radius)',
            padding: '14px 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div>
            <div style={{ fontWeight: 700, fontSize: 13.5, color: '#991b1b' }}>
              🔒 Schedule Processed &amp; Finalized
            </div>
            <div style={{ fontSize: 12.5, color: '#7f1d1d', marginTop: 2 }}>
              Course and slot editing is locked while the schedule is Processed. Reopen the schedule with a reason to return it to Draft status.
            </div>
          </div>
          <button
            type="button"
            className="asb-btn-danger"
            onClick={() => setReopenModalOpen(true)}
            disabled={processingAction}
          >
            Reopen Schedule
          </button>
        </div>
      )}

      {/* REQUIREMENT 73: CREDIT-HOURS CARDS (Shown only in Course Planning View 1) */}
      {currentView === 'PLANNING' && (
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
      )}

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
                                {isAdded ? (
                                  <span
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      minHeight: 34,
                                      padding: '0 16px',
                                      borderRadius: 999,
                                      background: '#dcfce7',
                                      border: '1px solid #bbf7d0',
                                      color: '#166534',
                                      fontSize: 12.5,
                                      fontWeight: 650,
                                    }}
                                  >
                                    ✓ Added
                                  </span>
                                ) : (
                                  <PillButton
                                    variant="primary"
                                    onClick={() => handleAddMandatoryCourse(c)}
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
                                  <span
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      minHeight: 34,
                                      padding: '0 16px',
                                      borderRadius: 999,
                                      background: '#dcfce7',
                                      border: '1px solid #bbf7d0',
                                      color: '#166534',
                                      fontSize: 12.5,
                                      fontWeight: 650,
                                    }}
                                  >
                                    ✓ Added
                                  </span>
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
            {!isProcessedLocked && (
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
            )}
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
      {/* VIEW 2: WEEKLY SCHEDULE BUILDER (Stacked: Course Offerings on Top, Draft Below)      */}
      {/* ==================================================================================== */}
      {currentView === 'SCHEDULE' && (() => {
        const selectedCourseObj = draftedCoursesList.find((c) => c.courseCode === selectedCourseCode) || draftedCoursesList[0];
        const activeCourseCode = selectedCourseCode || selectedCourseObj?.courseCode;
        const selectedCourseData = selectedCoursesOfferings[activeCourseCode];
        const selectedCourseSlotsData = selectedCourseData?.slots || selectedCourseData?.components;
        const selectedCourseAllSlots = selectedCourseData?.allSlots || [
          ...(selectedCourseSlotsData?.lectures || []),
          ...(selectedCourseSlotsData?.tutorials || []),
          ...(selectedCourseSlotsData?.labs || []),
        ];

        // Live Component & Validation Readiness Calculation (Req 79)
        const getCourseComponentStatus = (courseCode) => {
          const offeringEntry = selectedCoursesOfferings[courseCode];
          const courseMeta = offeringEntry?.course || {};
          const slotsCat = offeringEntry?.slots || offeringEntry?.components || {};
          const placedForCourse = (draftSchedule?.slots || []).filter((s) => s.courseCode === courseCode);

          const hasLecPlaced = placedForCourse.some((s) => normalizeComponentType(s.componentType || s.type) === 'lecture');
          const hasTutPlaced = placedForCourse.some((s) => normalizeComponentType(s.componentType || s.type) === 'tutorial');
          const hasLabPlaced = placedForCourse.some((s) => normalizeComponentType(s.componentType || s.type) === 'lab');

          const needsLec =
            (courseMeta.lectureHours ?? 0) > 0 ||
            (slotsCat.lectures?.length ?? 0) > 0 ||
            (!courseMeta.lectureHours && !courseMeta.tutorialHours && !courseMeta.labHours);
          const needsTut = (courseMeta.tutorialHours ?? 0) > 0 || (slotsCat.tutorials?.length ?? 0) > 0;
          const needsLab = (courseMeta.labHours ?? 0) > 0 || (slotsCat.labs?.length ?? 0) > 0;

          const components = [];
          if (needsLec) components.push({ key: 'LEC', assigned: hasLecPlaced });
          if (needsTut) components.push({ key: 'TUT', assigned: hasTutPlaced });
          if (needsLab) components.push({ key: 'LAB', assigned: hasLabPlaced });

          const missing = components.filter((c) => !c.assigned).map((c) => c.key);
          return { components, missing, isComplete: missing.length === 0 };
        };

        const liveValidationIssues = [];
        if (totalUnresolvedMandatory > 0) {
          liveValidationIssues.push({
            key: 'mandatory',
            label: `${totalUnresolvedMandatory} Mandatory Course${totalUnresolvedMandatory > 1 ? 's' : ''} Missing`,
            action: () => setCurrentView('PLANNING'),
          });
        }
        if (creditHours.isOverLimit) {
          liveValidationIssues.push({
            key: 'credits',
            label: `Credit Hours Exceeded (${creditHours.selectedHours}/${creditHours.totalAllowedHours} CH)`,
            action: () => setCurrentView('PLANNING'),
          });
        }
        draftedCoursesList.forEach((c) => {
          const status = getCourseComponentStatus(c.courseCode);
          if (status.missing.length > 0) {
            liveValidationIssues.push({
              key: `slots-${c.courseCode}`,
              label: `${c.courseCode}: Missing ${status.missing.join(', ')}`,
              action: () => setSelectedCourseCode(c.courseCode),
            });
          }
        });

        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* Top Strip: Course Selection Pills with Live Component Checklist (Reqs 75, 79) */}
            <div className="asb-course-selector-bar">
              <div className="asb-selector-info">
                <span className="asb-selector-eyebrow">CHOSEN COURSES ({draftedCoursesList.length})</span>
                <span className="asb-selector-sub">
                  Select a course to view its offerings below. Click any slot in the Offerings table to assign or replace it in the draft:
                </span>
              </div>
              <div className="asb-selector-pills-row">
                {draftedCoursesList.map((course) => {
                  const isSelected = activeCourseCode === course.courseCode;
                  const compStatus = getCourseComponentStatus(course.courseCode);
                  return (
                    <button
                      key={course.courseCode}
                      type="button"
                      className={`asb-course-pill-btn ${isSelected ? 'selected' : ''}`}
                      onClick={() => setSelectedCourseCode(course.courseCode)}
                    >
                      <div className="asb-pill-top">
                        <strong className="asb-pill-code">{course.courseCode}</strong>
                        <span className={`asb-pill-status ${compStatus.isComplete ? 'placed' : 'empty'}`}>
                          {compStatus.isComplete ? '✓ Complete' : `${compStatus.missing.length} missing`}
                        </span>
                      </div>
                      <div className="asb-pill-course-name" title={course.courseName}>
                        {course.courseName}
                      </div>
                      <div style={{ display: 'flex', gap: 4, marginTop: 4, flexWrap: 'wrap' }}>
                        {compStatus.components.map((comp) => (
                          <span
                            key={comp.key}
                            style={{
                              fontSize: 10,
                              fontWeight: 700,
                              padding: '1px 6px',
                              borderRadius: 999,
                              background: comp.assigned ? '#dcfce7' : '#fef3c7',
                              color: comp.assigned ? '#166534' : '#92400e',
                              border: `1px solid ${comp.assigned ? '#86efac' : '#fde68a'}`,
                            }}
                          >
                            {comp.assigned ? '✓' : '•'} {comp.key}
                          </span>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Schedule Validation & Error-Prevention Strip (Req 79) */}
            <div
              style={{
                background: liveValidationIssues.length === 0 ? '#f0fdf4' : '#fffbeb',
                border: `1px solid ${liveValidationIssues.length === 0 ? '#86efac' : '#fde68a'}`,
                borderRadius: 'var(--asb-radius)',
                padding: '10px 16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '8px 14px',
                fontSize: 12.5,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <strong style={{ color: liveValidationIssues.length === 0 ? '#166534' : '#92400e' }}>
                  {liveValidationIssues.length === 0
                    ? '✓ All required courses & slots assigned — Schedule is valid'
                    : `⚠ Remaining Validation Items (${liveValidationIssues.length}):`}
                </strong>
                {liveValidationIssues.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={item.action}
                    style={{
                      background: '#ffffff',
                      border: '1px solid #fcd34d',
                      color: '#92400e',
                      borderRadius: 999,
                      padding: '2px 10px',
                      fontSize: 11.5,
                      fontWeight: 650,
                      cursor: 'pointer',
                    }}
                    title="Click to jump to this requirement"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <span style={{ fontSize: 11.5, color: liveValidationIssues.length === 0 ? '#15803d' : '#b45309', fontWeight: 500 }}>
                { creditHours.selectedHours } / { creditHours.totalAllowedHours } CH selected
              </span>
            </div>

            {/* Requirement 62: Smart Priority-Ranked Student Scheduling Preferences with Live Status & Grid Cues */}
            {(() => {
              const prefObj = preferences?.preferences || preferences || {};
              const rawMeta = prefObj?.rawMetadata || prefObj?.metadata || {};
              const formatSlotLabel = (val) => {
                const s = String(val || '').trim().toLowerCase();
                if (s === 'early morning' || s === 'first' || s === 'first slot' || s === 'slot 1' || s === '1') return 'Slot 1';
                if (s === 'late morning' || s === 'second' || s === 'second slot' || s === 'slot 2' || s === '2') return 'Slot 2';
                if (s === 'afternoon' || s === 'third' || s === 'third slot' || s === 'slot 3' || s === '3') return 'Slot 3';
                if (s === 'late afternoon' || s === 'fourth' || s === 'fourth slot' || s === 'slot 4' || s === '4') return 'Slot 4';
                if (s === 'evening' || s === 'fifth' || s === 'fifth slot' || s === 'slot 5' || s === '5') return 'Slot 5';
                return val;
              };
              const parseGroupNum = (g) => {
                const m = String(g || '').match(/\d+/);
                return m ? Number(m[0]) : null;
              };

              const daysOff = prefObj?.preferredDaysOff || rawMeta?.preferredDaysOff || [];
              const daysAttend = prefObj?.preferredDaysToAttend || rawMeta?.preferredDaysToAttend || [];
              const avoidedDays = prefObj?.avoidedDays || rawMeta?.avoidedDays || [];
              const timeSlots = [...new Set((prefObj?.preferredTimeSlots || rawMeta?.preferredTimeSlots || []).map(formatSlotLabel))];
              const avoidedTimeSlots = [...new Set((prefObj?.avoidedTimeRanges || rawMeta?.avoidedTimeRanges || []).map(formatSlotLabel))];
              const groups = prefObj?.preferredGroups || rawMeta?.preferredGroups || [];
              const preferredGroupNums = new Set(groups.map(parseGroupNum).filter(Boolean));
              const rawPriorities = prefObj?.priorityOrder || rawMeta?.priorityOrder || [];
              const rawNotes = prefObj?.notes || rawMeta?.notes || '';
              const notes = rawNotes && rawNotes !== 'None' ? rawNotes : '';

              const draftSlots = draftSchedule?.slots || [];
              const totalPlaced = draftSlots.length;

              // Live evaluation helpers for each preference category against draftSchedule.slots
              const evalDaysOff = () => {
                const violating = draftSlots.filter((s) => daysOff.includes(s.day));
                if (violating.length === 0) return { state: 'ok', text: '✓ Kept free' };
                const badDays = [...new Set(violating.map((s) => s.day.slice(0, 3)))].join(', ');
                return { state: 'warn', text: `⚠ ${violating.length} on ${badDays}` };
              };

              const evalDaysAttend = () => {
                if (totalPlaced === 0) return { state: 'neutral', text: '0 assigned' };
                const matching = draftSlots.filter((s) => daysAttend.includes(s.day)).length;
                return {
                  state: matching === totalPlaced ? 'ok' : 'warn',
                  text: `${matching === totalPlaced ? '✓' : '•'} ${matching}/${totalPlaced} on pref days`,
                };
              };

              const evalAvoidedDays = () => {
                const violating = draftSlots.filter((s) => avoidedDays.includes(s.day));
                if (violating.length === 0) return { state: 'ok', text: '✓ Avoided' };
                const badDays = [...new Set(violating.map((s) => s.day.slice(0, 3)))].join(', ');
                return { state: 'warn', text: `⚠ ${violating.length} on ${badDays}` };
              };

              const evalTimeSlots = () => {
                if (totalPlaced === 0) return { state: 'neutral', text: '0 assigned' };
                const matching = draftSlots.filter((s) => timeSlots.includes(`Slot ${getSlotNumber(s)}`)).length;
                return {
                  state: matching === totalPlaced ? 'ok' : 'warn',
                  text: `${matching === totalPlaced ? '✓' : '•'} ${matching}/${totalPlaced} in pref slots`,
                };
              };

              const evalAvoidedTimeSlots = () => {
                const violating = draftSlots.filter((s) => avoidedTimeSlots.includes(`Slot ${getSlotNumber(s)}`));
                if (violating.length === 0) return { state: 'ok', text: '✓ Avoided' };
                const badSlots = [...new Set(violating.map((s) => `Slot ${getSlotNumber(s)}`))].join(', ');
                return { state: 'warn', text: `⚠ ${violating.length} in ${badSlots}` };
              };

              const evalGroups = () => {
                if (totalPlaced === 0) return { state: 'neutral', text: '0 assigned' };
                const matching = draftSlots.filter((s) => preferredGroupNums.has(Number(s.groupNumber))).length;
                return {
                  state: matching === totalPlaced ? 'ok' : 'warn',
                  text: `${matching === totalPlaced ? '✓' : '•'} ${matching}/${totalPlaced} in pref group`,
                };
              };

              const categories = [
                {
                  key: 'daysOff',
                  label: 'Ideal Days Off',
                  values: daysOff,
                  match: (p) => /day.*off/i.test(p),
                  status: evalDaysOff(),
                },
                {
                  key: 'daysAttend',
                  label: 'Preferred Days',
                  values: daysAttend,
                  match: (p) => /attend|preferred day/i.test(p),
                  status: evalDaysAttend(),
                },
                {
                  key: 'avoidedDays',
                  label: 'Avoided Days',
                  values: avoidedDays,
                  match: (p) => /avoid.*day/i.test(p),
                  status: evalAvoidedDays(),
                },
                {
                  key: 'timeSlots',
                  label: 'Preferred Time Slots',
                  values: timeSlots,
                  match: (p) => /preferred.*(time|slot)|morning|afternoon/i.test(p) && !/avoid/i.test(p),
                  status: evalTimeSlots(),
                },
                {
                  key: 'avoidedTimeSlots',
                  label: 'Avoided Time Slots',
                  values: avoidedTimeSlots,
                  match: (p) => /avoid.*(time|slot|range)/i.test(p),
                  status: evalAvoidedTimeSlots(),
                },
                {
                  key: 'groups',
                  label: 'Preferred Groups',
                  values: groups,
                  match: (p) => /group/i.test(p),
                  status: evalGroups(),
                },
              ].filter((cat) => Array.isArray(cat.values) && cat.values.length > 0);

              const getPriorityRank = (cat) => {
                const idx = rawPriorities.findIndex((p) => cat.match(String(p || '')));
                return idx === -1 ? 999 : idx;
              };

              const rankedCategories = [...categories].sort((a, b) => getPriorityRank(a) - getPriorityRank(b));

              // Helper to evaluate a single offering slot against student preferences (non-blocking)
              const evaluateOfferingSlotPref = (slot, slotNum) => {
                const slotLabel = `Slot ${slotNum}`;
                const isDayOff = daysOff.includes(slot.day);
                const isAvoidDay = avoidedDays.includes(slot.day);
                const isAvoidTime = avoidedTimeSlots.includes(slotLabel);
                const isPrefDay = daysAttend.includes(slot.day);
                const isPrefTime = timeSlots.includes(slotLabel);
                const isPrefGroup = preferredGroupNums.has(Number(slot.groupNumber));

                const hasViolation = isDayOff || isAvoidDay || isAvoidTime;
                const hasPositiveMatch = isPrefDay || isPrefTime || isPrefGroup;
                const isRecommended = !hasViolation && hasPositiveMatch;

                const reasons = [];
                if (isPrefTime) reasons.push(`Matches ${slotLabel}`);
                if (isPrefDay) reasons.push(`Matches ${slot.day.slice(0, 3)}`);
                if (isPrefGroup) reasons.push(`Matches G${slot.groupNumber}`);
                if (isDayOff) reasons.push(`On Ideal Day Off (${slot.day.slice(0, 3)})`);
                if (isAvoidDay) reasons.push(`On Avoided Day (${slot.day.slice(0, 3)})`);
                if (isAvoidTime) reasons.push(`In Avoided ${slotLabel}`);

                return {
                  isRecommended,
                  hasViolation,
                  summary: reasons.join(' · '),
                };
              };

              return (
                <>
                  {(rankedCategories.length > 0 || notes) && (
                    <div
                      style={{
                        background: '#ffffff',
                        border: '1px solid var(--asb-border)',
                        borderRadius: 'var(--asb-radius)',
                        padding: '12px 18px',
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: '10px 20px',
                        fontSize: 12.5,
                        color: 'var(--asb-body)',
                        boxShadow: 'var(--asb-shadow-card)',
                      }}
                    >
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                          color: 'var(--asb-muted)',
                        }}
                      >
                        Student Preferences (By Priority):
                      </span>
                      {rankedCategories.map((cat, index) => (
                        <span key={cat.key}>
                          <strong>{index + 1}) {cat.label}:</strong> {cat.values.join(', ')}
                        </span>
                      ))}
                      {notes && (
                        <span>
                          <strong>Note:</strong> &ldquo;{notes}&rdquo;
                        </span>
                      )}
                    </div>
                  )}

                  {/* Stacked Schedules Layout: 1. Course Offerings Schedule, 2. Student Draft Schedule */}
                  <div className="asb-builder-stacked-layout">
                    {/* TOP SCHEDULE: OFFERINGS FOR CHOSEN COURSE (Req 75, 76, 77) */}
                    <div className="asb-schedule-pane">
                      <div className="asb-pane-head">
                        <div>
                          <h3 className="asb-pane-title">
                            Course Offerings: {activeCourseCode || 'Select a Course'}
                            {selectedCourseObj?.courseName ? ` — ${selectedCourseObj.courseName}` : ''}
                          </h3>
                          <span className="asb-pane-sub">
                            Click a slot to add it to the draft schedule (or click an overlapping slot to replace the slot in draft). ★ marks slots matching student preferences.
                          </span>
                        </div>
                      </div>

                      {loadingOfferings && Object.keys(selectedCoursesOfferings).length === 0 ? (
                        <div style={{ textAlign: 'center', padding: '2.5rem', color: '#737373', fontSize: 13 }}>
                          Loading available slots and live seat capacities...
                        </div>
                      ) : !activeCourseCode ? (
                        <div style={{ textAlign: 'center', padding: '2.5rem', color: '#737373', fontSize: 13 }}>
                          Please select a course above to view its available offerings.
                        </div>
                      ) : selectedCourseAllSlots.length === 0 ? (
                        <div style={{ textAlign: 'center', padding: '2.5rem', color: '#737373', fontSize: 13, background: '#fafafa', borderRadius: 10 }}>
                          No published offerings found for {activeCourseCode} in {currentTerm}.
                        </div>
                      ) : (
                        <div className="asb-table-scroll">
                          <div className="asb-grid-table">
                            {/* X-Axis Header: Day corner + Slots 1 to 5 */}
                            <div className="asb-grid-corner-head">Day</div>
                            {SLOTS.map((slotObj) => {
                              const slotLabel = `Slot ${slotObj.num}`;
                              const isPrefSlot = timeSlots.includes(slotLabel);
                              const isAvoidSlot = avoidedTimeSlots.includes(slotLabel);
                              return (
                                <div key={slotObj.num} className="asb-grid-slot-head">
                                  <div className="asb-slot-head-top">
                                    <span className="asb-slot-head-title">Slot {slotObj.num}</span>
                                    {isPrefSlot && <span className="asb-grid-pref-tag is-pref">Pref</span>}
                                    {!isPrefSlot && isAvoidSlot && <span className="asb-grid-pref-tag is-avoid">Avoid</span>}
                                  </div>
                                  <span className="asb-slot-head-time">{slotObj.label}</span>
                                </div>
                              );
                            })}

                            {/* Y-Axis Rows: Days (Saturday to Thursday) */}
                            {DAYS.map((day) => {
                              const isPrefOff = daysOff.includes(day);
                              const isAvoidDay = avoidedDays.includes(day);
                              const isPrefAttend = daysAttend.includes(day);
                              return (
                                <React.Fragment key={day}>
                                  <div
                                    className={`asb-grid-day-cell ${
                                      isPrefOff || isAvoidDay ? 'is-day-warn' : isPrefAttend ? 'is-day-pref' : ''
                                    }`}
                                  >
                                    <strong>{day.slice(0, 3)}</strong>
                                    {isPrefOff ? (
                                      <span className="asb-grid-pref-tag is-avoid" title="Student Ideal Day Off">Day Off</span>
                                    ) : isAvoidDay ? (
                                      <span className="asb-grid-pref-tag is-avoid" title="Student Avoided Day">Avoid</span>
                                    ) : isPrefAttend ? (
                                      <span className="asb-grid-pref-tag is-pref" title="Student Preferred Day">Pref</span>
                                    ) : null}
                                  </div>

                                  {SLOTS.map((slotObj) => {
                                    const cellSlots = selectedCourseAllSlots.filter(
                                      (s) => s.day === day && getSlotNumber(s) === slotObj.num
                                    );

                                    return (
                                      <div
                                        key={`${day}-${slotObj.num}`}
                                        className={`asb-grid-slot-cell ${cellSlots.length > 0 ? 'occupied' : ''}`}
                                      >
                                        {cellSlots.map((slot, idx) => {
                                          const isAssigned = (draftSchedule?.slots || []).some(
                                            (s) => String(s.slotId || s._id) === String(slot.slotId || slot._id)
                                          );
                                          const isFull = slot.remainingCapacity <= 0 || !slot.isAvailable;
                                          const clashingDraftSlot = (draftSchedule?.slots || []).find(
                                            (ds) =>
                                              String(ds.slotId || ds._id) !== String(slot.slotId || slot._id) &&
                                              doSlotsOverlap(slot, ds)
                                          );
                                          const isClashing = Boolean(clashingDraftSlot);
                                          const fullTypeLabel = getFullComponentLabel(slot.type);
                                          const prefEval = evaluateOfferingSlotPref(slot, slotObj.num);

                                          return (
                                            <button
                                              key={slot.slotId || slot._id || idx}
                                              type="button"
                                              className={`asb-slot-strip-card ${
                                                isAssigned
                                                  ? 'is-assigned'
                                                  : isFull
                                                  ? 'is-full'
                                                  : isClashing
                                                  ? 'is-overlapping'
                                                  : prefEval.isRecommended
                                                  ? 'is-pref-match'
                                                  : ''
                                              }`}
                                              onClick={() =>
                                                handleClickOfferingSlot(
                                                  slot,
                                                  activeCourseCode,
                                                  isAssigned,
                                                  isFull,
                                                  clashingDraftSlot
                                                )
                                              }
                                              data-capacity={
                                                isFull
                                                  ? 'Full (0 seats remaining)'
                                                  : `${slot.remainingCapacity} / ${slot.maxCapacity || slot.remainingCapacity} seats${prefEval.summary ? ` · ${prefEval.summary}` : ''}`
                                              }
                                              title={
                                                isAssigned
                                                  ? `Already in draft (${slot.remainingCapacity} seats remaining) — click to remove`
                                                  : isFull
                                                  ? 'Slot is full (0 seats remaining)'
                                                  : isClashing
                                                  ? `${slot.remainingCapacity} seats remaining • Overlaps with ${clashingDraftSlot.courseCode} — click to replace`
                                                  : `${slot.remainingCapacity} seats remaining${prefEval.summary ? ` (${prefEval.summary})` : ''} • Click to assign ${activeCourseCode} ${fullTypeLabel} G${slot.groupNumber}`
                                              }
                                            >
                                              <div className="asb-slot-col-left">
                                                <span>{student?.studyGroup || student?.major || 'GRP'}</span>
                                                <span>
                                                  G{slot.groupNumber || '1'}
                                                  {prefEval.isRecommended && !isAssigned && !isFull && !isClashing ? ' ★' : ''}
                                                </span>
                                              </div>
                                              <div className="asb-slot-col-mid">
                                                {slot.room || 'TBA'}
                                              </div>
                                              <div className="asb-slot-col-right">
                                                <span>{activeCourseCode}</span>
                                                <span>{fullTypeLabel}</span>
                                              </div>
                                            </button>
                                          );
                                        })}
                                      </div>
                                    );
                                  })}
                                </React.Fragment>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* BOTTOM SCHEDULE: STUDENT DRAFT WEEKLY SCHEDULE (Req 78) */}
                    <div className="asb-schedule-pane">
                      <div className="asb-pane-head">
                        <div>
                          <h3 className="asb-pane-title">Student Draft Weekly Schedule</h3>
                          <span className="asb-pane-sub">
                            Assigned timetable for {student?.fullName || studentIdentifier} ({currentTerm}) — click any slot to remove it
                          </span>
                        </div>
                        {bachelorProjectAlreadyAdded && (
                          <span
                            title="Bachelor Project — has no fixed timetable slots"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              padding: '5px 12px',
                              borderRadius: 999,
                              background: '#fefce8',
                              border: '1px solid #fde047',
                              color: '#713f12',
                              fontSize: 12,
                              fontWeight: 650,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            Bachelor Project · BACH801
                          </span>
                        )}
                      </div>

                      <div className="asb-table-scroll">
                        <div className="asb-grid-table">
                          {/* X-Axis Header: Day corner + Slots 1 to 5 */}
                          <div className="asb-grid-corner-head">Day</div>
                          {SLOTS.map((slotObj) => {
                            const slotLabel = `Slot ${slotObj.num}`;
                            const isPrefSlot = timeSlots.includes(slotLabel);
                            const isAvoidSlot = avoidedTimeSlots.includes(slotLabel);
                            return (
                              <div key={slotObj.num} className="asb-grid-slot-head">
                                <div className="asb-slot-head-top">
                                  <span className="asb-slot-head-title">Slot {slotObj.num}</span>
                                  {isPrefSlot && <span className="asb-grid-pref-tag is-pref">Pref</span>}
                                  {!isPrefSlot && isAvoidSlot && <span className="asb-grid-pref-tag is-avoid">Avoid</span>}
                                </div>
                                <span className="asb-slot-head-time">{slotObj.label}</span>
                              </div>
                            );
                          })}

                          {/* Y-Axis Rows: Days (Saturday to Thursday) */}
                          {DAYS.map((day) => {
                            const isPrefOff = daysOff.includes(day);
                            const isAvoidDay = avoidedDays.includes(day);
                            const isPrefAttend = daysAttend.includes(day);
                            return (
                              <React.Fragment key={day}>
                                <div
                                  className={`asb-grid-day-cell ${
                                    isPrefOff || isAvoidDay ? 'is-day-warn' : isPrefAttend ? 'is-day-pref' : ''
                                  }`}
                                >
                                  <strong>{day.slice(0, 3)}</strong>
                                  {isPrefOff ? (
                                    <span className="asb-grid-pref-tag is-avoid" title="Student Ideal Day Off">Day Off</span>
                                  ) : isAvoidDay ? (
                                    <span className="asb-grid-pref-tag is-avoid" title="Student Avoided Day">Avoid</span>
                                  ) : isPrefAttend ? (
                                    <span className="asb-grid-pref-tag is-pref" title="Student Preferred Day">Pref</span>
                                  ) : null}
                                </div>

                          {SLOTS.map((slotObj) => {
                            const placedSlots = (draftSchedule?.slots || []).filter(
                              (s) => s.day === day && getSlotNumber(s) === slotObj.num
                            );

                            return (
                              <div
                                key={`${day}-${slotObj.num}`}
                                className={`asb-grid-slot-cell ${placedSlots.length > 0 ? 'occupied' : ''}`}
                              >
                                {placedSlots.map((s, idx) => {
                                  const fullTypeLabel = getFullComponentLabel(s.componentType || s.type || s.slotType);

                                  return (
                                    <button
                                      key={s._id || s.slotId || idx}
                                      type="button"
                                      className="asb-slot-strip-card is-draft-slot"
                                      onClick={() => promptRemoveSlot(s.slotId || s._id, s.courseCode, s)}
                                      title={`Click to remove ${s.courseCode} (${fullTypeLabel} G${s.groupNumber || '1'}) from draft`}
                                    >
                                      <div className="asb-slot-col-left">
                                        <span>{student?.studyGroup || student?.major || 'GRP'}</span>
                                        <span>G{s.groupNumber || '1'}</span>
                                      </div>
                                      <div className="asb-slot-col-mid">
                                        {s.room || s.location || 'TBA'}
                                      </div>
                                      <div className="asb-slot-col-right">
                                        <span>{s.courseCode}</span>
                                        <span>{fullTypeLabel}</span>
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            );
                          })}
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
                </>
              );
            })()}

            {/* Bottom Horizontal Action Buttons — Strictly Gated by Workflow Status (Reqs 80, 81, 82) */}
            <div className="asb-schedule-bottom-actions">
              {student?.workflowStatus !== 'Processed' && (
                <button
                  type="button"
                  className="asb-btn-save"
                  onClick={() => handleSaveDraft()}
                  disabled={savingDraft}
                  title={hasUnsavedChanges ? 'You have unsaved changes. Click to save draft.' : 'Save draft schedule'}
                >
                  💾 {savingDraft ? 'Saving Draft...' : 'Save Draft'}
                  {hasUnsavedChanges && <span className="asb-unsaved-dot" title="Unsaved changes" />}
                </button>
              )}
              {!['Ready for Student Review', 'Ready to Process', 'Processed'].includes(student?.workflowStatus) && (
                <button
                  type="button"
                  className="asb-btn-primary"
                  onClick={handleMarkReadyForReview}
                  disabled={processingAction || validating}
                  title="Requirement 80: Validate and mark ready for student review"
                >
                  {validating ? 'Validating...' : 'Mark Ready for Review'}
                </button>
              )}
              {student?.workflowStatus === 'Ready to Process' && (
                <button
                  type="button"
                  className="asb-btn-dark"
                  onClick={handleProcessSchedule}
                  disabled={processingAction}
                  title="Requirement 81: Finalize & lock schedule"
                >
                  Process Schedule
                </button>
              )}
              {student?.workflowStatus === 'Processed' && (
                <button
                  type="button"
                  className="asb-btn-danger"
                  onClick={() => setReopenModalOpen(true)}
                  disabled={processingAction}
                  title="Requirement 82: Reopen schedule with reason"
                >
                  Reopen Schedule
                </button>
              )}
            </div>
          </div>
        );
      })()}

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
      {/* MODAL: PRE-PROCESSING VALIDATION & BLOCKERS (Reqs 79, 80, 81) */}
      {/* ==================================================================================== */}
      {validationModalOpen && (() => {
        const blockingIssuesList = validationData?.blockingIssues || validationData?.issues || [];
        const pendingSlotList = validationData?.pendingSlotChanges || [];
        const unresolvedExtraList = validationData?.unresolvedExtraHours || [];
        const warningsList = validationData?.warnings || [];
        const totalBlockers = blockingIssuesList.length + pendingSlotList.length + unresolvedExtraList.length;

        const formatIssueType = (type) => {
          switch (type) {
            case 'MISSING_MANDATORY_COURSE':
              return 'Missing Mandatory Course';
            case 'MISSING_REQUIRED_SLOT':
              return 'Missing Required Slot';
            case 'UNMET_PREREQUISITE':
              return 'Unmet Prerequisite';
            case 'UNPUBLISHED_OFFERING':
              return 'Unpublished Offering';
            case 'TIMETABLE_CLASH':
              return 'Timetable Clash';
            case 'CAPACITY_EXCEEDED':
              return 'Slot Capacity Exceeded';
            case 'CREDIT_HOURS_EXCEEDED':
              return 'Credit Hours Exceeded';
            case 'EMPTY_SCHEDULE':
              return 'Empty Schedule';
            default:
              return 'Validation Issue';
          }
        };

        return (
          <div
            className="asb-modal-overlay"
            onClick={(e) => {
              if (e.target === e.currentTarget) setValidationModalOpen(false);
            }}
          >
            <div className="asb-modal-box" style={{ width: 600 }}>
              <div className="asb-modal-head">
                <h3>{validationData?.title || 'Schedule Validation Issues'}</h3>
                <button type="button" className="asb-modal-close" onClick={() => setValidationModalOpen(false)}>
                  &times;
                </button>
              </div>

              <div className="asb-modal-body">
                {validating ? (
                  <div style={{ textAlign: 'center', padding: '2rem', color: '#737373' }}>
                    Validating draft schedule against academic rules...
                  </div>
                ) : validationData ? (
                  <>
                    <div
                      style={{
                        background: validationData.isValid && totalBlockers === 0 ? '#f0fdf4' : '#fef2f2',
                        border: validationData.isValid && totalBlockers === 0 ? '1px solid #86efac' : '1px solid #fca5a5',
                        borderRadius: 12,
                        padding: 16,
                        color: validationData.isValid && totalBlockers === 0 ? '#166534' : '#991b1b',
                      }}
                    >
                      <h4 style={{ margin: 0, fontSize: 15.5 }}>
                        {validationData.isValid && totalBlockers === 0
                          ? '✅ Schedule is 100% Valid!'
                          : `❌ ${totalBlockers} Blocking Issue${totalBlockers === 1 ? '' : 's'} Found`}
                      </h4>
                      <p style={{ margin: '6px 0 0', fontSize: 13 }}>
                        {validationData.subtitle ||
                          (validationData.isValid && totalBlockers === 0
                            ? 'All mandatory courses, required lecture/tutorial/lab slots, prerequisites, capacities, and credit hours are valid.'
                            : 'Please resolve the following blocking issues in the schedule before proceeding.')}
                      </p>
                    </div>

                    {blockingIssuesList.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <strong style={{ fontSize: 12.5, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#525252' }}>
                          Validation Issues ({blockingIssuesList.length})
                        </strong>
                        {blockingIssuesList.map((iss, i) => (
                          <div
                            key={i}
                            style={{
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 3,
                              padding: '10px 12px',
                              background: '#fff5f5',
                              border: '1px solid #fecaca',
                              borderRadius: 10,
                              fontSize: 13,
                              color: '#7f1d1d',
                            }}
                          >
                            <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: '#b91c1c' }}>
                              {formatIssueType(iss.type)}
                              {iss.courseCode ? ` · ${iss.courseCode}` : ''}
                            </span>
                            <span>{iss.message || iss}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {pendingSlotList.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <strong style={{ fontSize: 12.5, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#525252' }}>
                          Pending Slot-Change Requests ({pendingSlotList.length})
                        </strong>
                        {pendingSlotList.map((req, i) => (
                          <div
                            key={req._id || i}
                            style={{
                              padding: '10px 12px',
                              background: '#fffbeb',
                              border: '1px solid #fde68a',
                              borderRadius: 10,
                              fontSize: 13,
                              color: '#92400e',
                            }}
                          >
                            • <strong>{req.courseCode}</strong> ({req.componentType}, Group {req.currentGroup}) — Status: <strong>{req.status}</strong>
                          </div>
                        ))}
                      </div>
                    )}

                    {unresolvedExtraList.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <strong style={{ fontSize: 12.5, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#525252' }}>
                          Unresolved Extra-Hours Approvals / Payment Choices ({unresolvedExtraList.length})
                        </strong>
                        {unresolvedExtraList.map((eh, i) => (
                          <div
                            key={eh._id || i}
                            style={{
                              padding: '10px 12px',
                              background: '#fffbeb',
                              border: '1px solid #fde68a',
                              borderRadius: 10,
                              fontSize: 13,
                              color: '#92400e',
                            }}
                          >
                            • Requested <strong>{eh.requestedCreditHours} extra credit hours</strong> — Status: <strong>{eh.status}</strong>
                            {eh.settlementOption ? ` (Payment choice: ${eh.settlementOption})` : ''}
                          </div>
                        ))}
                      </div>
                    )}

                    {warningsList.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <strong style={{ fontSize: 12, color: '#92400e' }}>Warnings:</strong>
                        {warningsList.map((w, i) => (
                          <div key={i} style={{ color: '#92400e', fontSize: 12.5 }}>
                            • {w.message || w}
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
        );
      })()}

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
