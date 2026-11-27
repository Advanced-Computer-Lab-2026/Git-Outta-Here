// Requirements 59-82: data and actions of the advising schedule builder
// One hook shared by every builder screen. Every action saves to the server straight away, so the screens
// never hold unsaved work.
//
// Speed: every request costs several database round trips on the server, so the hook avoids chains.
// - Opening a student starts every request at once; only the draft and eligible courses wait for the term.
// - Course changes show at once: the screen draws the last draft the server confirmed plus the changes
//   still on their way (`pending`). Writes go to the server one at a time in click order, so the advisor
//   can keep clicking; each write starts from the latest confirmed draft. A failed write simply drops
//   its pending change. Anything else an action affects reloads in the background, in parallel.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { advisorService } from '../../../services/advisorService';

const errorMessage = (err, fallback) => err?.response?.data?.message || err?.message || fallback;

const unwrap = (res) => (res && typeof res === 'object' && 'data' in res ? res.data : res);

const EMPTY_CREDIT_HOURS = {
  selectedHours: 0,
  allowedHours: 0,
  extraHours: 0,
  totalAllowedHours: 0,
  remainingHours: 0,
  isOverLimit: false,
};

// Server credit-hour summary -> the names the screens use.
const toCreditHours = (raw) => {
  if (!raw) return EMPTY_CREDIT_HOURS;
  const allowed = raw.allowedCreditHours ?? raw.allowedHours ?? 0;
  const extra = raw.extraCreditHours ?? raw.extraHours ?? 0;
  return {
    selectedHours: raw.selectedCreditHours ?? raw.selectedHours ?? 0,
    allowedHours: allowed,
    extraHours: extra,
    totalAllowedHours: raw.totalAllowedHours ?? allowed + extra,
    remainingHours: raw.remainingCreditHours ?? raw.remainingHours ?? 0,
    isOverLimit: raw.isOverLimit ?? false,
    // Req. 60: the project is planned for this term, so the allowance is the project and every other
    // course is extra hours. An advisor adds courses within approved extra hours; a coordinator's course
    // goes on the automatic extra-hours request, so it is not capped.
    bachelorPlanned: Boolean(raw.bachelorPlanned),
  };
};

// Credit hours after adding (+) or removing (-) `hours`, shown until the server's summary arrives.
const shiftHours = (ch, hours) => {
  const selected = Math.max(0, ch.selectedHours + hours);
  return {
    ...ch,
    selectedHours: selected,
    remainingHours: Math.max(0, ch.totalAllowedHours - selected),
    isOverLimit: selected > ch.totalAllowedHours,
  };
};

const courseCodeOf = (item) => item?.courseCode || item?.course?.courseCode || '';

const toMandatory = (res) => {
  const candidates = res?.mandatoryCandidates || {};
  return {
    listed: [
      ...(candidates.failedCourses || []).map((c) => ({ ...c, kind: 'FAILED' })),
      ...(candidates.unattendedCourses || []).map((c) => ({ ...c, kind: 'UNATTENDED' })),
    ],
    removed: res?.removedCourses || [],
    failedCodes: res?.failedCourseCodes || [],
  };
};

const mandatoryEntry = (course) => ({
  course: course.courseId,
  courseCode: course.courseCode,
  courseName: course.courseName,
  creditHours: Number(course.creditHours) || 0,
  isMandatory: true,
});

// ---------------------------------------------------------------- shared reads
// A read that is already on its way is shared instead of sent again: React's StrictMode runs the
// loading effect twice in development, and a hover prefetch and the page's own load ask for the same data.
const inFlight = new Map();
const shared = (key, request) => {
  if (!inFlight.has(key)) {
    inFlight.set(key, request().finally(() => inFlight.delete(key)));
  }
  return inFlight.get(key);
};
const reads = {
  draft: (studentId, term) => shared(`draft:${studentId}:${term || ''}`,
    () => advisorService.getDraftSchedule(studentId, term || undefined, { withOfferings: false })),
  mandatory: (studentId) => shared(`mandatory:${studentId}`, () => advisorService.getMandatoryCandidates(studentId)),
  eligible: (studentId, term) => shared(`eligible:${studentId}:${term || ''}`,
    () => advisorService.getEligibleCourses(studentId, term || undefined)),
  preferences: (studentId) => shared(`preferences:${studentId}`, () => advisorService.getSchedulingPreferences(studentId)),
  bachelor: (studentId) => shared(`bachelor:${studentId}`, () => advisorService.getBachelorEligibility(studentId)),
};

// ---------------------------------------------------------------- per-student memory
// The last loaded data of each student, per signed-in user (`${userKey}:${studentId}`). Opening a student
// again shows it at once and refreshes it in the background. `prefetchStudent` fills it ahead of time
// (the advisee list calls it when a row is hovered), so even a first visit is usually ready.
const snapshotCache = new Map(); // key -> { data?, promise? }

const toStudent = (details, prev) => (details
  ? {
    ...(prev || {}),
    studentId: details.studentId,
    fullName: details.studentName,
    workflowStatus: details.workflowStatus,
    blockingStep: details.blockingStep,
    currentSemester: details.currentSemester,
    major: details.major,
    faculty: details.faculty,
  }
  : prev);

// Without a term the server uses the active term, so nothing waits for a term lookup; the draft
// response names the term (draft.term).
const fetchSnapshot = async (studentId) => {
  const [draftRes, mandatoryRes, eligibleRes, prefRes, bachelorRes] = await Promise.allSettled([
    reads.draft(studentId),
    reads.mandatory(studentId),
    reads.eligible(studentId),
    reads.preferences(studentId),
    reads.bachelor(studentId),
  ]);
  if (draftRes.status === 'rejected') throw draftRes.reason;
  if (mandatoryRes.status === 'rejected') throw mandatoryRes.reason;
  const draftData = unwrap(draftRes.value);
  return {
    term: draftData?.draft?.term || '',
    student: toStudent(draftData?.studentDetails, null),
    draft: draftData?.draft || null,
    creditHours: toCreditHours(draftData?.creditHoursSummary),
    mandatory: toMandatory(unwrap(mandatoryRes.value)),
    eligibleCourses: eligibleRes.status === 'fulfilled' ? (unwrap(eligibleRes.value)?.eligibleCourses || []) : [],
    preferences: prefRes.status === 'fulfilled' ? unwrap(prefRes.value) : null,
    bachelorEligibility: bachelorRes.status === 'fulfilled' ? unwrap(bachelorRes.value) : { eligible: false, reasons: [] },
    rowOrder: new Map(),
  };
};

const cacheKeyOf = (userKey, studentId) => `${userKey || ''}:${studentId}`;

/** Starts loading a student's builder data in the background (no-op when it is loaded or loading). */
export const prefetchStudent = (userKey, studentId) => {
  const key = cacheKeyOf(userKey, studentId);
  if (!studentId || snapshotCache.has(key)) return;
  const promise = fetchSnapshot(studentId)
    .then((data) => {
      snapshotCache.set(key, { data });
      return data;
    })
    .catch(() => {
      snapshotCache.delete(key);
      return null;
    });
  snapshotCache.set(key, { promise });
};

/**
 * @param {string} studentId  student ID (or Mongo id) from ?studentId
 * @param {'ADVISOR'|'COORDINATOR'} userRole
 * @param {string} userKey  signed-in user's id (keeps one user's memory apart from another's)
 */
export default function useScheduleBuilder(studentId, userRole, userKey = '') {
  const cacheKey = cacheKeyOf(userKey, studentId);
  const cached = snapshotCache.get(cacheKey)?.data || null;
  const [term, setTerm] = useState(cached?.term || '');
  const [loading, setLoading] = useState(Boolean(studentId) && !cached);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  // Writes queued or on their way to the server; screens that read server results (validation) wait for 0.
  const [writesInFlight, setWritesInFlight] = useState(0);

  const [student, setStudent] = useState(cached?.student || null);
  // Last draft and credit hours the server confirmed, and the course changes not confirmed yet.
  const [serverDraft, setDraft] = useState(cached?.draft || null);
  const [serverHours, setCreditHours] = useState(cached?.creditHours || EMPTY_CREDIT_HOURS);
  const [pending, setPending] = useState([]); // [{ id, apply(draft) => draft, hours }]
  const [mandatory, setMandatory] = useState(cached?.mandatory || { listed: [], removed: [], failedCodes: [] });
  const [eligibleCourses, setEligibleCourses] = useState(cached?.eligibleCourses || []);
  const [preferences, setPreferences] = useState(cached?.preferences || null);
  const [bachelorEligibility, setBachelorEligibility] = useState(cached?.bachelorEligibility || { eligible: false, reasons: [] });
  const [slotsByCourse, setSlotsByCourse] = useState({});

  // What the screens show: the confirmed draft with the pending changes on top.
  const draft = useMemo(
    () => pending.reduce((d, change) => change.apply(d), serverDraft),
    [serverDraft, pending]
  );
  const creditHours = useMemo(
    () => {
      const delta = pending.reduce((sum, change) => sum + (change.hours || 0), 0);
      return delta ? shiftHours(serverHours, delta) : serverHours;
    },
    [serverHours, pending]
  );

  // Latest values for code that runs later (queued writes, quick clicks).
  const draftRef = useRef(draft);
  draftRef.current = draft;
  // Kept in step by fetchDraft and applyResult (not on render), so queued writes always see the latest.
  const serverDraftRef = useRef(serverDraft);
  const hasData = useRef(Boolean(cached));
  const hoursRef = useRef(creditHours);
  hoursRef.current = creditHours;
  const termRef = useRef(term);
  termRef.current = term;
  const writeQueue = useRef(Promise.resolve());
  const changeId = useRef(0);
  // Bumped whenever a write returns a draft, so a draft reload that started earlier is ignored.
  const draftVersion = useRef(0);

  // Ignore responses that arrive after the advisor moved to another student.
  const requestSeq = useRef(0);
  // Courses screen row order (courseCode -> first position), kept with the student's memory.
  const rowOrder = useRef(cached?.rowOrder || new Map());

  // ---------------------------------------------------------------- loaders
  // The draft response also carries the student's name, ID and workflow status, so the builder needs no
  // separate student request.
  const fetchDraft = useCallback(async (termName) => {
    const version = draftVersion.current;
    const res = unwrap(await reads.draft(studentId, termName));
    if (res?.draft?.term) setTerm(res.draft.term);
    const details = res?.studentDetails;
    if (details) setStudent((st) => toStudent(details, st));
    if (version !== draftVersion.current) return;
    serverDraftRef.current = res?.draft || null;
    setDraft(res?.draft || null);
    setCreditHours(toCreditHours(res?.creditHoursSummary));
  }, [studentId]);

  const fetchMandatory = useCallback(async () => {
    setMandatory(toMandatory(unwrap(await reads.mandatory(studentId))));
  }, [studentId]);

  const fetchEligible = useCallback(async (termName) => {
    try {
      const res = unwrap(await reads.eligible(studentId, termName));
      setEligibleCourses(res?.eligibleCourses || []);
    } catch {
      setEligibleCourses([]);
    }
  }, [studentId]);

  // Every request starts at once. The screen shows as soon as the mandatory list and the draft (which
  // carries the student) are in; preferences, bachelor eligibility and eligible courses fill in later.
  const applySnapshot = useCallback((data) => {
    setTerm(data.term);
    setStudent(data.student);
    serverDraftRef.current = data.draft;
    setDraft(data.draft);
    setCreditHours(data.creditHours);
    setMandatory(data.mandatory);
    setEligibleCourses(data.eligibleCourses);
    setPreferences(data.preferences);
    setBachelorEligibility(data.bachelorEligibility);
  }, []);

  const load = useCallback(async () => {
    if (!studentId) return;
    const seq = ++requestSeq.current;
    const current = () => seq === requestSeq.current;
    setLoadError('');
    setSlotsByCourse({});

    // A prefetch for this student is still on its way: use it instead of asking again.
    const inFlight = snapshotCache.get(cacheKey);
    if (!hasData.current && inFlight?.promise) {
      setLoading(true);
      const data = await inFlight.promise;
      if (!current()) return;
      if (data) {
        rowOrder.current = data.rowOrder;
        applySnapshot(data);
        hasData.current = true;
        setLoading(false);
        return;
      }
    }

    // With data on screen (from memory) the reload runs quietly behind it.
    if (!hasData.current) setLoading(true);

    // No term lookup first: without a term the server uses the active term, and the draft names it.
    const draftPromise = fetchDraft(undefined);
    fetchEligible(undefined);
    reads.preferences(studentId)
      .then((res) => { if (current()) setPreferences(unwrap(res)); })
      .catch(() => { if (current()) setPreferences(null); });
    reads.bachelor(studentId)
      .then((res) => { if (current()) setBachelorEligibility(unwrap(res)); })
      .catch(() => { if (current()) setBachelorEligibility({ eligible: false, reasons: [] }); });

    try {
      await Promise.all([fetchMandatory(), draftPromise]);
      hasData.current = true;
    } catch (err) {
      if (current() && !hasData.current) setLoadError(errorMessage(err, 'Could not load this student.'));
    } finally {
      if (current()) setLoading(false);
    }
  }, [studentId, cacheKey, applySnapshot, fetchDraft, fetchMandatory, fetchEligible]);

  useEffect(() => {
    load();
  }, [load]);

  // Keeps this student's memory up to date (confirmed data only, never pending changes).
  useEffect(() => {
    if (loading || !hasData.current) return;
    snapshotCache.set(cacheKey, {
      data: {
        term,
        student,
        draft: serverDraft,
        creditHours: serverHours,
        mandatory,
        eligibleCourses,
        preferences,
        bachelorEligibility,
        rowOrder: rowOrder.current,
      },
    });
  }, [cacheKey, loading, term, student, serverDraft, serverHours, mandatory, eligibleCourses, preferences, bachelorEligibility]);

  // Background reload of the named parts, all in parallel; failures keep what is on screen.
  const refreshInBackground = useCallback((parts) => {
    const jobs = {
      draft: () => fetchDraft(termRef.current),
      mandatory: fetchMandatory,
      eligible: () => fetchEligible(termRef.current),
    };
    // 'student' (workflow status) comes with the draft, so asking for both loads the draft once.
    [...new Set(parts.map((part) => (part === 'student' ? 'draft' : part)))]
      .forEach((part) => { jobs[part]().catch(() => {}); });
  }, [fetchDraft, fetchMandatory, fetchEligible]);

  // Applies the draft and credit hours an action returned.
  const applyResult = useCallback((res) => {
    const data = unwrap(res);
    if (data?.draft) {
      draftVersion.current += 1;
      // Set now, not on the next render: the next queued write starts right away and must build on it.
      serverDraftRef.current = data.draft;
      setDraft(data.draft);
    }
    if (data?.creditHoursSummary) setCreditHours(toCreditHours(data.creditHoursSummary));
    // A draft save reports the workflow status it left the student in (review actions under studentDetails).
    const status = data?.workflowStatus || data?.studentDetails?.workflowStatus;
    if (status) {
      const blocking = data.blockingStep ?? data.studentDetails?.blockingStep;
      setStudent((st) => (st ? { ...st, workflowStatus: status, blockingStep: blocking ?? st.blockingStep } : st));
    }
    return data;
  }, []);

  /**
   * Queues one server action; resolves to { ok, data } or { ok: false, error } so screens decide what to show.
   * Writes run one at a time in click order.
   * options.change: { apply(draft) => draft, hours } shown at once and dropped when the write ends.
   *   Without a change `busy` is set while it runs (create draft, bachelor, slots, review), unless
   *   options.background is set (removals, whose row already changed through options.optimistic).
   * options.optimistic(): other local change (mandatory list); its return value undoes it on failure.
   * options.after: parts reloaded in the background once the action succeeded.
   */
  const run = useCallback((action, fallbackError, { change, optimistic, background = false, after = [] } = {}) => {
    const id = ++changeId.current;
    setWritesInFlight((n) => n + 1);
    if (change) {
      setPending((list) => [...list, { id, apply: (d) => change.apply(d || { courses: [], slots: [] }), hours: change.hours || 0 }]);
    } else if (!background) {
      setBusy(true);
    }
    const undo = optimistic ? optimistic() : null;
    const done = () => {
      setWritesInFlight((n) => Math.max(0, n - 1));
      if (change) setPending((list) => list.filter((c) => c.id !== id));
      else if (!background) setBusy(false);
    };

    const result = writeQueue.current.then(async () => {
      try {
        const data = applyResult(await action());
        done();
        refreshInBackground(after);
        return { ok: true, data };
      } catch (err) {
        if (undo) undo();
        done();
        return { ok: false, error: errorMessage(err, fallbackError) };
      }
    });
    writeQueue.current = result;
    return result;
  }, [applyResult, refreshInBackground]);

  // ---------------------------------------------------------------- derived state
  const draftExists = Boolean(draft?._id);
  const isProcessed = student?.workflowStatus === 'Processed';
  // Req. 62: Create Draft is offered only to a student whose workflow has not started. A processed or
  // otherwise started schedule goes on to Slots even when this term has no draft document.
  const needsDraft = !draftExists && (student?.workflowStatus || 'Not Started') === 'Not Started';
  const bachelorDecision = draft?.bachelorDecision || { takeProject: false, projectTerm: null };

  const draftCourseCodes = useMemo(() => {
    const codes = new Set();
    (draft?.courses || []).forEach((c) => codes.add(courseCodeOf(c)));
    (draft?.slots || []).forEach((s) => codes.add(s.courseCode));
    codes.delete('');
    return codes;
  }, [draft]);

  // Courses chosen so far, one entry per course (courses[] first, then courses that only have slots).
  const draftCourses = useMemo(() => {
    const seen = new Map();
    (draft?.courses || []).forEach((c) => {
      const code = courseCodeOf(c);
      if (code && !seen.has(code)) seen.set(code, { ...c, courseCode: code });
    });
    (draft?.slots || []).forEach((s) => {
      if (s.courseCode && !seen.has(s.courseCode)) {
        seen.set(s.courseCode, { courseCode: s.courseCode, courseName: s.courseName, isMandatory: false });
      }
    });
    return [...seen.values()];
  }, [draft]);

  // Req. 63: a mandatory course is resolved when it is in the draft or its removal was approved.
  // Approved removals are not in `listed`, so every listed course not in the draft is unresolved
  // (a PENDING removal request does not resolve it).
  const unresolvedMandatory = useMemo(
    // A mandatory course whose prerequisite is not completed cannot be taken this term, so it is not required yet.
    () => mandatory.listed.filter((c) => !draftCourseCodes.has(c.courseCode) && !(c.unmetPrerequisites || []).length),
    [mandatory.listed, draftCourseCodes]
  );
  const mandatoryResolved = unresolvedMandatory.length === 0;

  // Which screen to open: the processed view for a processed schedule; otherwise always Mandatory courses,
  // so the builder is walked step by step (Mandatory -> Eligible -> Slots) even when the draft already has
  // courses and slots. Mandatory courses also offers Create Draft.
  const initialScreen = isProcessed ? 'SLOTS' : 'MANDATORY';

  // ---------------------------------------------------------------- course actions
  // The page switches to the open-draft state at once (placeholder draft, status Draft); the server's
  // draft replaces the placeholder when it answers, and a failure puts everything back.
  const createDraft = useCallback(() => run(async () => {
    const data = unwrap(await advisorService.createDraftSchedule(studentId, { term: termRef.current }));
    const status = data?.studentDetails?.workflowStatus;
    if (status) setStudent((s) => (s ? { ...s, workflowStatus: status, blockingStep: data.studentDetails.blockingStep } : s));
    return data;
  }, 'Could not create the draft.', {
    change: { apply: (d) => (d?._id ? d : { ...d, _id: 'pending', courses: d?.courses || [], slots: d?.slots || [] }) },
    optimistic: () => {
      const prev = student;
      setStudent((s) => (s ? { ...s, workflowStatus: 'Draft' } : s));
      return () => setStudent(prev);
    },
  }), [run, studentId, student]);

  // Mandatory courses are stored in draft.courses with isMandatory, through the draft save (Req. 63).
  // The save sends the whole course list, so it starts from the latest confirmed draft when it runs
  // (not when it was clicked): earlier queued writes are then already in it.
  const saveWithMandatory = useCallback((entries) => {
    const base = serverDraftRef.current || {};
    const have = new Set((base.courses || []).map(courseCodeOf));
    return advisorService.saveDraftSchedule(studentId, {
      term: termRef.current,
      draftData: {
        courses: [...(base.courses || []), ...entries.filter((e) => !have.has(e.courseCode))],
        slots: base.slots || [],
      },
    });
  }, [studentId]);

  const addCoursesChange = (entries) => ({
    apply: (d) => {
      const have = new Set((d.courses || []).map(courseCodeOf));
      return { ...d, courses: [...(d.courses || []), ...entries.filter((e) => !have.has(e.courseCode))] };
    },
    hours: entries.reduce((sum, e) => sum + (e.creditHours || 0), 0),
  });

  const addMandatoryCourse = useCallback((course) => {
    const hours = Number(course.creditHours) || 0;
    const uncapped = hoursRef.current.bachelorPlanned && userRole === 'COORDINATOR';
    if (!uncapped && hoursRef.current.remainingHours < hours) {
      return Promise.resolve({ ok: false, error: `${course.courseCode} needs ${hours} credit hours; only ${hoursRef.current.remainingHours} remain.` });
    }
    const entries = [mandatoryEntry(course)];
    return run(() => saveWithMandatory(entries), 'Could not add the course.', {
      change: addCoursesChange(entries),
    });
  }, [run, saveWithMandatory, userRole]);

  // The row shows "Removal pending" at once; the list and the workflow status reload behind it.
  const requestRemoval = useCallback((courseId, reason) => run(
    () => advisorService.requestMandatoryCourseRemoval(studentId, { courseId, reason }),
    'Could not send the removal request.',
    {
      optimistic: () => {
        const prev = mandatory;
        setMandatory((m) => ({
          ...m,
          listed: m.listed.map((c) => (String(c.courseId) === String(courseId)
            ? { ...c, removal: { ...(c.removal || {}), status: 'PENDING' } }
            : c)),
        }));
        return () => setMandatory(prev);
      },
      background: true,
      after: ['mandatory', 'student'],
    }
  ), [run, studentId, mandatory]);

  // The course moves to the removed rows and leaves the draft at once. The server removes it from the
  // draft too; the action then returns the fresh draft, so the hours never jump back.
  const removeMandatoryDirectly = useCallback((courseId, note) => {
    const entry = (draftRef.current?.courses || []).find((c) => String(c.course?._id || c.course) === String(courseId));
    const listedCourse = mandatory.listed.find((c) => String(c.courseId) === String(courseId));
    const code = entry ? courseCodeOf(entry) : listedCourse?.courseCode;
    return run(async () => {
      await advisorService.removeMandatoryCourseDirectly(studentId, { courseId, note });
      return advisorService.getDraftSchedule(studentId, termRef.current, { withOfferings: false });
    }, 'Could not remove the course.', {
      change: {
        apply: (d) => ({
          ...d,
          courses: (d.courses || []).filter((c) => courseCodeOf(c) !== code),
          slots: (d.slots || []).filter((sl) => sl.courseCode !== code),
        }),
        hours: entry ? -(Number(entry.creditHours) || 0) : 0,
      },
      optimistic: () => {
        const prev = mandatory;
        if (listedCourse) {
          setMandatory((m) => ({
            listed: m.listed.filter((c) => c.courseCode !== listedCourse.courseCode),
            removed: [...m.removed, { ...listedCourse, removal: { status: 'APPROVED' } }],
          }));
        }
        return () => setMandatory(prev);
      },
      after: ['mandatory', 'eligible', 'student'],
    });
  }, [run, studentId, mandatory]);

  // Puts a removed course back and adds it to the draft. Both requests run at once: the draft save does
  // not depend on the removal being undone.
  const restoreMandatory = useCallback((course) => {
    const entries = [mandatoryEntry(course)];
    return run(async () => {
      const [, saved] = await Promise.all([
        advisorService.restoreMandatoryCourse(studentId, { courseId: course.courseId }),
        saveWithMandatory(entries),
      ]);
      return saved;
    }, 'Could not put the course back.', {
      change: addCoursesChange(entries),
      optimistic: () => {
        const prev = mandatory;
        setMandatory((m) => ({
          listed: [...m.listed, { ...course, removal: { status: 'RESTORED' } }],
          removed: m.removed.filter((c) => c.courseCode !== course.courseCode),
        }));
        return () => setMandatory(prev);
      },
      after: ['mandatory', 'eligible', 'student'],
    });
  }, [run, studentId, saveWithMandatory, mandatory]);

  const addEligibleCourse = useCallback((course) => {
    const entry = {
      course: course.courseId || course._id, courseCode: course.courseCode, courseName: course.courseName,
      creditHours: Number(course.creditHours) || 0, isMandatory: false,
    };
    return run(
      () => advisorService.addEligibleCourse(studentId, { term: termRef.current, courseId: entry.course, courseCode: course.courseCode }),
      'Could not add the course.',
      { change: addCoursesChange([entry]), after: ['student'] }
    );
  }, [run, studentId]);

  const removeCourse = useCallback((courseCode) => {
    const entry = (draftRef.current?.courses || []).find((c) => courseCodeOf(c) === courseCode);
    return run(
      () => advisorService.removeEligibleCourse(studentId, courseCode, termRef.current),
      'Could not remove the course.',
      {
        change: {
          apply: (d) => ({
            ...d,
            courses: (d.courses || []).filter((c) => courseCodeOf(c) !== courseCode),
            slots: (d.slots || []).filter((s) => s.courseCode !== courseCode),
          }),
          hours: -(Number(entry?.creditHours) || 0),
        },
        after: ['student'],
      }
    );
  }, [run, studentId]);

  // The switch and term change at once; the saved decision is put on the confirmed draft when the
  // server answers. The draft then reloads behind it: the allowance (Req. 60) and the workflow status (the
  // bachelor extra-hours request) follow the decision.
  const saveBachelorDecision = useCallback((takeProject, projectTerm) => {
    const decision = { takeProject, projectTerm: takeProject ? projectTerm : null };
    return run(async () => {
      const saved = unwrap(await advisorService.saveBachelorDecision(studentId, { term: termRef.current, ...decision }));
      setDraft((d) => {
        const next = d ? { ...d, bachelorDecision: saved } : d;
        serverDraftRef.current = next;
        return next;
      });
      return saved;
    }, 'Could not save the bachelor decision.', {
      change: { apply: (d) => ({ ...d, bachelorDecision: { ...(d?.bachelorDecision || {}), ...decision } }) },
      after: ['draft', 'student'],
    });
  }, [run, studentId]);


  // ---------------------------------------------------------------- slot actions
  // Req. 75: slots of one course with remaining capacity, cached per course until the next reload.
  const loadCourseSlots = useCallback(async (courseCode, { force = false } = {}) => {
    if (!force && slotsByCourse[courseCode]) return slotsByCourse[courseCode];
    const payload = unwrap(await shared(`slots:${studentId}:${courseCode}:${termRef.current}`,
      () => advisorService.getCourseAvailableSlots(studentId, courseCode, termRef.current)));
    setSlotsByCourse((prev) => ({ ...prev, [courseCode]: payload }));
    return payload;
  }, [studentId, slotsByCourse]);

  // The draft slot entry for a slot from the available-slots list.
  const toDraftSlot = (courseCode, slot) => ({
    slotId: slot.slotId || slot._id,
    courseCode,
    componentType: String(slot.type || slot.componentType || 'lecture').toLowerCase(),
    groupNumber: slot.groupNumber,
    day: slot.day,
    startTime: slot.startTime,
    endTime: slot.endTime,
    room: slot.room,
  });

  // The same draft slot: by slotId, or (an entry saved without one) by course, component and group.
  const sameSlot = (a, b) => (a.slotId && b.slotId
    ? String(a.slotId) === String(b.slotId)
    : a.courseCode === b.courseCode
      && String(a.componentType).toLowerCase() === String(b.componentType).toLowerCase()
      && String(a.groupNumber) === String(b.groupNumber));

  // Slot changes show in the Draft grid at once and are saved in click order (Reqs. 76-78); the
  // seats of the courses involved reload afterwards.
  const runSlotChange = useCallback((courseCodes, action, apply, fallbackError) => run(async () => {
    const data = await action();
    setSlotsByCourse((prev) => {
      const next = { ...prev };
      courseCodes.filter(Boolean).forEach((code) => { delete next[code]; });
      return next;
    });
    return data;
  }, fallbackError, { change: { apply }, after: ['student'] }), [run]);

  const assignSlot = useCallback((courseCode, slot) => {
    const entry = toDraftSlot(courseCode, slot);
    const payload = { term: termRef.current, academicTerm: termRef.current, slotIds: [entry.slotId] };
    if (entry.componentType === 'lecture') payload.lectureSlotId = entry.slotId;
    else if (entry.componentType === 'tutorial') payload.tutorialSlotId = entry.slotId;
    else if (entry.componentType === 'lab') payload.labSlotId = entry.slotId;
    return runSlotChange(
      [courseCode],
      () => advisorService.assignCourseSlots(studentId, courseCode, payload),
      (d) => ({ ...d, slots: [...(d.slots || []), entry] }),
      'Could not assign the slot.'
    );
  }, [runSlotChange, studentId]);

  // Replaces an assigned slot with another group of the same component (Req. 77).
  const changeSlot = useCallback((oldSlot, newSlot, newCourseCode) => {
    const entry = toDraftSlot(newCourseCode || oldSlot.courseCode, newSlot);
    return runSlotChange(
      [oldSlot.courseCode, newCourseCode],
      () => advisorService.changeAssignedSlot(studentId, {
        oldSlotId: oldSlot.slotId,
        currentSlotId: oldSlot.slotId,
        newSlotId: entry.slotId,
        term: termRef.current,
        academicTerm: termRef.current,
        allowCrossCourse: true,
      }),
      (d) => ({ ...d, slots: (d.slots || []).map((sl) => (sameSlot(sl, oldSlot) ? entry : sl)) }),
      'Could not change the slot.'
    );
  }, [runSlotChange, studentId]);

  // Clear all: every slot of the draft is removed in one call and one visible step.
  const clearSlots = useCallback((courseCodes) => runSlotChange(
    courseCodes,
    () => advisorService.clearAssignedSlots(studentId, termRef.current),
    (d) => ({ ...d, slots: [] }),
    'Could not clear the schedule.'
  ), [runSlotChange, studentId]);

  const removeSlot = useCallback((slot) => {
    return runSlotChange(
      [slot.courseCode],
      () => advisorService.removeAssignedSlot(studentId, slot.slotId, termRef.current),
      (d) => ({ ...d, slots: (d.slots || []).filter((sl) => !sameSlot(sl, slot)) }),
      'Could not remove the slot.'
    );
  }, [runSlotChange, studentId]);

  // ---------------------------------------------------------------- review actions
  const validate = useCallback(async () => {
    try {
      return { ok: true, data: unwrap(await advisorService.validateDraftSchedule(studentId, termRef.current)) };
    } catch (err) {
      return { ok: false, error: errorMessage(err, 'Could not validate the schedule.') };
    }
  }, [studentId]);

  // Save draft: stores the schedule as it stands (every change is already saved as it is made; this
  // waits for those writes, then confirms the whole draft and keeps the status at Draft). `saveCopy`
  // also makes it the draft's saved copy, the version the administrator's read-only view shows.
  const saveDraft = useCallback(
    () => run(() => {
      const base = serverDraftRef.current || {};
      return advisorService.saveDraftSchedule(studentId, {
        term: termRef.current,
        draftData: { courses: base.courses || [], slots: base.slots || [] },
        saveCopy: true,
      });
    }, 'Could not save the draft.', { background: true, after: ['student'] }),
    [run, studentId]
  );

  // The student shows as Ready for Student Review at once; the server answers behind it, and a failure puts the
  // previous status back.
  const markReady = useCallback(
    () => run(
      () => advisorService.markScheduleReadyForReview(studentId, { term: termRef.current, academicTerm: termRef.current }),
      'Could not mark the schedule ready.',
      {
        background: true,
        optimistic: () => {
          const prev = student;
          setStudent((st) => (st ? { ...st, workflowStatus: 'Ready for Student Review' } : st));
          return () => setStudent(prev);
        },
        after: ['draft', 'student'],
      }
    ),
    [run, studentId, student]
  );

  const processSchedule = useCallback(
    () => run(() => advisorService.processSchedule(studentId, { term: termRef.current, academicTerm: termRef.current }), 'Could not process the schedule.', { after: ['draft', 'student'] }),
    [run, studentId]
  );

  // The student shows as Reopened at once (the page can move on); the draft and status reload when the
  // server answers, and a failure puts the previous status back.
  const reopenSchedule = useCallback(
    (reason) => run(
      () => advisorService.reopenSchedule(studentId, { term: termRef.current, academicTerm: termRef.current, reason }),
      'Could not reopen the schedule.',
      {
        background: true,
        optimistic: () => {
          const prev = student;
          setStudent((st) => (st ? { ...st, workflowStatus: 'Reopened' } : st));
          return () => setStudent(prev);
        },
        after: ['draft', 'mandatory', 'eligible'],
      }
    ),
    [run, studentId, student]
  );

  return {
    // context
    userRole,
    isCoordinator: userRole === 'COORDINATOR',
    term,
    loading,
    loadError,
    busy,
    saving: writesInFlight > 0,
    reload: load,
    rowOrder,
    // data
    student,
    draft,
    savedDraft: serverDraft,
    draftExists,
    needsDraft,
    draftCourses,
    creditHours,
    mandatory,
    unresolvedMandatory,
    mandatoryResolved,
    eligibleCourses,
    preferences,
    bachelorEligibility,
    bachelorDecision,
    slotsByCourse,
    isProcessed,
    initialScreen,
    // actions
    createDraft,
    addMandatoryCourse,
    requestRemoval,
    removeMandatoryDirectly,
    restoreMandatory,
    addEligibleCourse,
    removeCourse,
    saveBachelorDecision,
    loadCourseSlots,
    assignSlot,
    changeSlot,
    removeSlot,
    clearSlots,
    validate,
    saveDraft,
    markReady,
    processSchedule,
    reopenSchedule,
  };
}
