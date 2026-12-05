import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { offeringService } from '../../services/offeringService';
import adminService from '../../services/adminService';
import { useToast } from '../../context/ToastContext';
import ConfirmDialog from '../../components/common/ConfirmDialog/ConfirmDialog';
import SlotFormModal from '../../components/administrator/SlotFormModal';
import OfferingFormModal from '../../components/administrator/OfferingFormModal';
import CourseSlotSchedule from '../../components/administrator/CourseSlotSchedule';
import '../../components/common/ProfileView/AccountProfileView.css';
import './adminOfferings.css';
import './offeringsTheme.css';

import './OfferingDetailsPage.css';
import SummerPublishDialog from '../../components/administrator/SummerPublishDialog';
import { summerService } from '../../services/summerService';
import { votingStateOf } from '../../utils/summerFormat';
function parseWarning(warningStr) {
  if (typeof warningStr !== 'string') return { type: 'Conflict', details: String(warningStr) };
  if (warningStr.startsWith('Room Conflict:')) {
    return { type: 'Room Conflict', details: warningStr.replace(/^Room Conflict:\s*/, '') };
  }
  if (warningStr.startsWith('Instructor Conflict:')) {
    return { type: 'Instructor Conflict', details: warningStr.replace(/^Instructor Conflict:\s*/, '') };
  }
  return { type: 'Warning', details: warningStr };
}

function formatCourseTypeSubtitle(courseType, creditHours) {
  let typeStr = 'Course';
  if (courseType) {
    const lower = String(courseType).toLowerCase();
    if (lower === 'huma') {
      typeStr = 'Humanities course';
    } else if (lower === 'core') {
      typeStr = 'Core course';
    } else if (lower === 'elective') {
      typeStr = 'Elective course';
    } else {
      typeStr = `${lower.charAt(0).toUpperCase() + lower.slice(1)} course`;
    }
  }

  const hours = Number(creditHours);
  const hoursStr = !isNaN(hours) && hours > 0
    ? `${hours} credit ${hours === 1 ? 'hour' : 'hours'}`
    : (creditHours ? `${creditHours} credit hours` : '');

  if (typeStr && hoursStr) {
    return `${typeStr} · ${hoursStr}`;
  }
  return typeStr || hoursStr;
}

function getContactHourSplit(creditHours) {
  const ch = Number(creditHours) || 0;
  if (ch === 6) return { lectureHours: 2, tutorialHours: 2, labHours: 2 };
  if (ch === 4) return { lectureHours: 2, tutorialHours: 2, labHours: 0 };
  if (ch === 8) return { lectureHours: 4, tutorialHours: 4, labHours: 0 };
  if (ch === 5) return { lectureHours: 3, tutorialHours: 2, labHours: 0 };
  if (ch === 3) return { lectureHours: 1, tutorialHours: 2, labHours: 0 };
  if (ch === 2) return { lectureHours: 2, tutorialHours: 0, labHours: 0 };
  if (ch === 7) return { lectureHours: 3, tutorialHours: 2, labHours: 2 };
  if (ch === 1) return { lectureHours: 1, tutorialHours: 0, labHours: 0 };
  const lectureHours = Math.ceil(ch / 2);
  const tutorialHours = Math.max(0, ch - lectureHours);
  return { lectureHours, tutorialHours, labHours: 0 };
}

function getCourseHourBreakdown(course) {
  const creditHours = Number(course?.creditHours) || 0;
  const rawLec = Number(course?.lectureHours) || 0;
  const rawTut = Number(course?.tutorialHours) || 0;
  const rawLab = Number(course?.labHours) || 0;
  const hasExplicitSplit = rawLec > 0 || rawTut > 0 || rawLab > 0;
  const split = hasExplicitSplit
    ? { lectureHours: rawLec, tutorialHours: rawTut, labHours: rawLab }
    : getContactHourSplit(creditHours);

  // slotsPerGroup: every 2 contact hours is one slot, rounded up (4 tutorial hours -> 2 tutorials per group).
  // Same rule as the server's offering checks and the advising validation.
  const components = [
    ['lecture', 'Lecture', 'LEC', split.lectureHours],
    ['tutorial', 'Tutorial', 'TUT', split.tutorialHours],
    ['lab', 'Lab', 'LAB', split.labHours]
  ].map(([type, label, shortLabel, hours]) => ({
    type,
    label,
    shortLabel,
    hours,
    slotsPerGroup: Math.ceil((Number(hours) || 0) / 2),
    required: hours > 0
  }));
  if (!components.some((c) => c.required)) {
    components[0].required = true;
    components[0].slotsPerGroup = 1;
  }

  return {
    creditHours,
    ...split,
    components,
    requiredComponents: components.filter((c) => c.required),
    slotsPerGroup: Object.fromEntries(components.map((c) => [c.type, c.slotsPerGroup]))
  };
}

// Slots of one type already in one group.
function countGroupSlots(slots, type, groupNumber) {
  return slots.filter(
    (s) =>
      Number(s.groupNumber || s.group) === groupNumber &&
      String(s.type || s.componentType || '').toLowerCase() === type
  ).length;
}

function formatGroupList(nums) {
  if (nums.length === 1) return `Group ${nums[0]}`;
  if (nums.length === 2) return `Groups ${nums[0]} and ${nums[1]}`;
  const isConsecutive = nums.every((v, i) => i === 0 || v === nums[i - 1] + 1);
  return isConsecutive ? `Groups ${nums[0]}–${nums[nums.length - 1]}` : `Groups ${nums.join(', ')}`;
}

function getGroupedTargetList(groups) {
  if (!Array.isArray(groups) || groups.length === 0) return ['All students'];

  const map = {};
  groups.forEach((g) => {
    const major = String(g.major || 'All').trim().toUpperCase();
    const sem = Number(g.semester);
    if (!map[major]) map[major] = [];
    if (sem && !map[major].includes(sem)) {
      map[major].push(sem);
    }
  });

  return Object.entries(map).map(([major, sems]) => {
    sems.sort((a, b) => a - b);
    if (sems.length === 0) return major;
    if (sems.length === 1) return `${major} (Semester ${sems[0]})`;

    const isConsecutive = sems.every((v, i) => i === 0 || v === sems[i - 1] + 1);
    if (isConsecutive && sems.length > 2) {
      return `${major} (Semesters ${sems[0]}–${sems[sems.length - 1]})`;
    }
    return `${major} (Semesters ${sems.join(', ')})`;
  });
}

export default function OfferingDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [offering, setOffering] = useState(null);
  const [slots, setSlots] = useState([]);
  const [termSlots, setTermSlots] = useState([]);
  const [courses, setCourses] = useState([]);
  const [terms, setTerms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [isSlotModalOpen, setIsSlotModalOpen] = useState(false);
  const [slotEditingData, setSlotEditingData] = useState({});
  const [isEditOfferingModalOpen, setIsEditOfferingModalOpen] = useState(false);
  const [actionError, setActionError] = useState('');
  const [confirmation, setConfirmation] = useState(null);
  const [targetGroupCount, setTargetGroupCount] = useState(1);
  const { showSuccess, showError } = useToast();
  // Reqs. 131, 132: this offering's votes and eligibility when its term is a Summer term.
  const [summerResult, setSummerResult] = useState(null);
  const summerState = votingStateOf(offering?.term);

  useEffect(() => {
    setSummerResult(null);
    if (!votingStateOf(offering?.term)) return undefined;
    let stale = false;
    summerService.getResults(offering.term._id)
      .then((data) => {
        if (!stale) setSummerResult((data?.offerings || []).find((o) => String(o.id) === String(offering._id)) || null);
      })
      .catch(() => {});
    return () => { stale = true; };
  }, [offering, slots]);

  const notifyError = (msg) => {
    setActionError(msg || '');
    if (msg) showError(msg);
  };

  const courseLabel = offering?.course?.courseCode || 'This offering';
  const describeSlot = (slot) => {
    if (!slot) return 'The slot';
    const type = slot.type ? `${String(slot.type).charAt(0).toUpperCase()}${String(slot.type).slice(1)}` : 'Slot';
    const when = slot.day ? ` on ${slot.day}${slot.startTime ? ` ${slot.startTime}–${slot.endTime}` : ''}` : '';
    return `${type} group ${slot.groupNumber ?? ''}${when}`.replace('group  ', 'group ').trim();
  };

  useEffect(() => {
    if (id) {
      loadData();
    }
  }, [id]);

  useEffect(() => {
    if (offering?.course) {
      const code = offering.course?.courseCode || offering.course?.code || '';
      document.title = code ? `${code} — Course Offering & Slots` : 'Course Offering & Slots';
    }
  }, [offering]);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);

      // Fetch offering details (which includes slots and summary) plus terms/courses for editing
      const [res, termsData, coursesData] = await Promise.all([
        offeringService.getById(id),
        adminService.getTerms().catch(() => []),
        adminService.getCourses().catch(() => [])
      ]);

      const offeringData = res?.data || res;

      if (!offeringData || (!offeringData._id && !offeringData.id)) {
        throw new Error('Course offering not found.');
      }

      const offeringSlots = Array.isArray(offeringData.slots) ? offeringData.slots : [];
      const maxExistingGroup = offeringSlots.reduce(
        (max, s) => Math.max(max, Number(s.groupNumber || s.group || 0)),
        0
      );

      let savedCount = 0;
      try {
        savedCount = Number(localStorage.getItem(`offering_target_groups_${id}`)) || 0;
      } catch {
        savedCount = 0;
      }
      const resolvedGroupCount = Math.max(
        savedCount > 0 ? savedCount : 0,
        maxExistingGroup,
        1
      );

      setOffering(offeringData);
      setSlots(offeringSlots);
      setTargetGroupCount(resolvedGroupCount);
      setTerms(Array.isArray(termsData) ? termsData : []);
      setCourses(Array.isArray(coursesData) ? coursesData : []);

      const resolvedTermId = offeringData.term?._id || offeringData.term?.id || offeringData.term;
      if (resolvedTermId) {
        offeringService
          .getAll({ termId: resolvedTermId })
          .then((termOffs) => {
            const list = Array.isArray(termOffs) ? termOffs : [];
            const flattened = [];
            list.forEach((offItem) => {
              const cCode = offItem.course?.courseCode || offItem.course?.code || '';
              const offInsts = Array.isArray(offItem.instructors) ? offItem.instructors : [];
              (offItem.slots || []).forEach((s) => {
                flattened.push({
                  ...s,
                  courseCode: cCode,
                  offeringInstructors: offInsts
                });
              });
            });
            setTermSlots(flattened);
          })
          .catch(() => {});
      }
    } catch (err) {
      console.error('Failed to load offering details:', err);
      const msg = err.response?.data?.message || err.message || 'Failed to load course offering details.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const updateTargetGroupCount = async (nextVal) => {
    const parsed = Math.max(1, Math.min(30, Math.floor(Number(nextVal) || 1)));
    const slotsToRemove = slots.filter(
      (s) => Number(s.groupNumber || s.group || 1) > parsed
    );

    const blockedSlots = slotsToRemove.filter((s) => Number(s.assignedCount || 0) > 0);
    if (blockedSlots.length > 0) {
      const totalStudents = blockedSlots.reduce((sum, s) => sum + Number(s.assignedCount || 0), 0);
      notifyError(
        `Cannot reduce to ${parsed} group${parsed === 1 ? '' : 's'}: Removed slots have ${totalStudents} assigned student${totalStudents === 1 ? '' : 's'}. Unassign students first.`
      );
      return;
    }

    setTargetGroupCount(parsed);
    if (id) {
      try {
        localStorage.setItem(`offering_target_groups_${id}`, String(parsed));
      } catch {
        // Ignore storage errors
      }
    }

    if (slotsToRemove.length > 0) {
      setActionError('');
      setSlots((prev) =>
        prev.filter((s) => Number(s.groupNumber || s.group || 1) <= parsed)
      );
      try {
        for (const slot of slotsToRemove) {
          const slotId = slot._id || slot.id;
          if (slotId) {
            await offeringService.deleteSlot(id, slotId);
          }
        }
        await loadData();
      } catch (err) {
        console.error('Failed to remove slots for decreased groups:', err);
        const details = err.response?.data?.details;
        const message =
          err.response?.data?.message ||
          err.message ||
          'Could not remove slots for the removed group(s).';
        const fullMsg =
          Array.isArray(details) && details.length > 0
            ? `${message}\n• ${details.join('\n• ')}`
            : message;
        notifyError(fullMsg);
        await loadData();
      }
    }
  };

  const handleToggleStatus = async (minEnrollment) => {
    if (!offering) return;
    const targetStatus = offering.publicationStatus === 'draft' ? 'published' : 'draft';
    const publishedText = summerState
      ? `${courseLabel} is open for Summer registration.`
      : `${courseLabel} now appears in schedule creation, graduation planning and slot-change requests.`;
    try {
      await offeringService.toggleStatus(id, targetStatus, { minEnrollment });
      showSuccess(
        targetStatus === 'published'
          ? publishedText
          : `${courseLabel} is a draft again and is hidden from schedule creation, graduation planning and slot-change requests.`,
        targetStatus === 'published' ? 'Offering published' : 'Offering unpublished'
      );
      await loadData();
    } catch (err) {
      console.error('Failed to toggle status:', err);
      const details = err.response?.data?.details;
      const message = err.response?.data?.message || err.message || 'Operation failed.';
      const fullMsg = Array.isArray(details) && details.length > 0
        ? `${message}\n• ${details.join('\n• ')}`
        : message;
      notifyError(fullMsg);
    }
  };

  const handleUpdateOffering = async (formData) => {
    try {
      const payload = {
        instructors: (formData.instructors || []).map((name) => String(name).trim()).filter(Boolean),
        eligibleGroups: (formData.eligibleGroups || []).map((group) => ({
          major: String(group.major || 'CS').trim().toUpperCase(),
          semester: Number(group.semester) || 1,
        })),
        publicationStatus: formData.publicationStatus || offering?.publicationStatus || 'draft',
      };
      await offeringService.update(id, payload);
      showSuccess(`The instructors, eligible groups and publication status of ${courseLabel} were saved.`, 'Offering updated');
      setIsEditOfferingModalOpen(false);
      await loadData();
    } catch (err) {
      console.error('Failed to update offering:', err);
      const details = err.response?.data?.details;
      const message = err.response?.data?.message || err.message || 'Failed to update offering.';
      const fullMsg = Array.isArray(details) && details.length > 0
        ? `${message}\n• ${details.join('\n• ')}`
        : message;
      notifyError(fullMsg);
      throw new Error(fullMsg);
    }
  };

  const handleDeleteOffering = async () => {
    try {
      await offeringService.delete(id);
      showSuccess(`${courseLabel} and all of its slots were removed from ${offering?.term?.name || 'the term'}.`, 'Offering deleted');
      navigate(offering?.term?._id ? `/admin/offerings?termId=${offering.term._id}` : '/admin/offerings');
    } catch (err) {
      console.error('Failed to delete offering:', err);
      const details = err.response?.data?.details;
      const message = err.response?.data?.message || err.message || 'Could not delete offering.';
      const fullMsg = Array.isArray(details) && details.length > 0
        ? `${message}\n• ${details.join('\n• ')}`
        : message;
      notifyError(fullMsg);
      throw err;
    }
  };

  const handleAddSlot = async (slotData) => {
    try {
      await offeringService.createSlot(id, slotData);
      // No message for an added slot: the dialog closes and the slot appears in the grid.
      await loadData();
      setIsSlotModalOpen(false);
    } catch (err) {
      console.error('Failed to create slot:', err);
      const details = err.response?.data?.details;
      const message = err.response?.data?.message || err.message || 'Failed to create slot.';
      const fullMsg = Array.isArray(details) && details.length > 0
        ? `${message}\n• ${details.join('\n• ')}`
        : message;
      notifyError(fullMsg);
      throw new Error(fullMsg);
    }
  };

  const handleUpdateSlot = async (slotData) => {
    const slotId = slotEditingData._id || slotEditingData.id;
    try {
      await offeringService.updateSlot(id, slotId, slotData);
      showSuccess(`${describeSlot(slotData)} of ${courseLabel} was saved.`, 'Slot updated');
      await loadData();
      setIsSlotModalOpen(false);
    } catch (err) {
      console.error('Failed to update slot:', err);
      const details = err.response?.data?.details;
      const message = err.response?.data?.message || err.message || 'Failed to update slot.';
      const fullMsg = Array.isArray(details) && details.length > 0
        ? `${message}\n• ${details.join('\n• ')}`
        : message;
      notifyError(fullMsg);
      throw new Error(fullMsg);
    }
  };

  const handleDeleteSlot = async (slotId) => {
    try {
      await offeringService.deleteSlot(id, slotId);
      showSuccess(
        `${describeSlot(slots.find((s) => (s._id || s.id) === slotId))} was removed from ${courseLabel}.`,
        'Slot deleted'
      );
      await loadData();
    } catch (err) {
      console.error('Failed to delete slot:', err);
      const details = err.response?.data?.details;
      const message = err.response?.data?.message || err.message || 'Could not delete slot.';
      const fullMsg = Array.isArray(details) && details.length > 0
        ? `${message}\n• ${details.join('\n• ')}`
        : message;
      notifyError(fullMsg);
      throw err;
    }
  };

  const requestConfirmation = (type, slotId) => {
    setActionError('');

    if (type === 'delete-slot') {
      const targetSlot = slots.find((s) => String(s._id || s.id) === String(slotId));
      const assignedCount = Number(targetSlot?.assignedCount || 0);
      if (assignedCount > 0) {
        const rawType = targetSlot?.type || targetSlot?.componentType || 'slot';
        const typeLabel = rawType.charAt(0).toUpperCase() + rawType.slice(1).toLowerCase();
        const groupLabel = `Group ${targetSlot?.groupNumber || targetSlot?.group || 1}`;
        notifyError(
          `Cannot delete ${typeLabel} (${groupLabel}): ${assignedCount} student${assignedCount === 1 ? ' is' : 's are'} assigned. Unassign students first.`
        );
        return;
      }
    }

    if (type === 'delete-offering') {
      const assignedSlots = slots.filter((s) => Number(s.assignedCount || 0) > 0);
      if (assignedSlots.length > 0) {
        const totalStudents = assignedSlots.reduce((sum, s) => sum + Number(s.assignedCount || 0), 0);
        notifyError(
          `Cannot delete offering: ${totalStudents} student${totalStudents === 1 ? ' is' : 's are'} assigned. Unassign students first.`
        );
        return;
      }
    }

    // Req. 132: a Summer offering is published after voting, with enough votes.
    if (type === 'status' && summerState && offering?.publicationStatus !== 'published') {
      if (offering.publicationStatus === 'cancelled') {
        notifyError('This offering was cancelled at finalization and cannot be published again.');
        return;
      }
      if (summerState !== 'CLOSED') {
        notifyError(`Summer offerings can be published after the ${offering.term.name} voting deadline.`);
        return;
      }
      if (summerResult?.eligibleToOffer === false) {
        notifyError(`Ineligible to Offer: this course received ${summerResult.votes} of the ${offering.term.summer.minVotes} votes it needs.`);
        return;
      }
    }

    if (type === 'status' && offering?.publicationStatus === 'published') {
      const assignedSlots = slots.filter((s) => Number(s.assignedCount || 0) > 0);
      if (assignedSlots.length > 0) {
        notifyError(
          'Cannot unpublish: Students are assigned to slots. Unassign students first.'
        );
        return;
      }
    }

    setConfirmation({ type, slotId });
  };

  const handleConfirmAction = async (minEnrollment) => {
    const action = confirmation;
    if (!action) return;
    setActionError('');

    try {
      if (action.type === 'status') {
        await handleToggleStatus(minEnrollment);
      } else if (action.type === 'delete-slot') {
        await handleDeleteSlot(action.slotId);
      } else if (action.type === 'delete-offering') {
        await handleDeleteOffering();
      }
      setConfirmation(null);
    } catch {
      // actionError is already set by the specific handler and displays in dialog/page
    }
  };

  const getNextMissingSlotTarget = () => {
    const breakdown = getCourseHourBreakdown(offering?.course);
    for (let g = 1; g <= targetGroupCount; g += 1) {
      for (const comp of breakdown.requiredComponents) {
        if (countGroupSlots(slots, comp.type, g) < comp.slotsPerGroup) {
          return { type: comp.type, groupNumber: g };
        }
      }
    }
    return null;
  };

  const handleOpenAddSlot = (day, slotInfo) => {
    setActionError('');
    const nextTarget = getNextMissingSlotTarget();
    if (!nextTarget) return;
    setSlotEditingData({
      type: nextTarget.type,
      groupNumber: nextTarget.groupNumber,
      day: day || 'Sunday',
      startTime: slotInfo?.startTime || '08:15',
      endTime: slotInfo?.endTime || '09:45'
    });
    setIsSlotModalOpen(true);
  };

  if (loading) {
    return <div className="offering-state">Loading course offering details…</div>;
  }

  if (error || !offering) {
    return (
      <div className="offering-state is-error" role="alert">
        <p>{error || 'The requested course offering could not be found or loaded.'}</p>
        <div className="offering-state__actions">
          <button type="button" className="offering-btn offering-btn--cancel" onClick={loadData}>Try Again</button>
          <button type="button" className="offering-btn offering-btn--primary" onClick={() => navigate('/admin/offerings')}>
            Back to Course Offerings
          </button>
        </div>
      </div>
    );
  }

  const courseCode = offering.course?.courseCode || offering.course?.code || 'Course Code';
  const courseName = offering.course?.courseName || offering.course?.name || 'Course Name';
  const termName = offering.term?.name || 'Term';
  const creditHours = offering.course?.creditHours;
  const courseType = offering.course?.courseType;
  const faculty = offering.course?.faculty || 'MET';
  const instructors = Array.isArray(offering.instructors) ? offering.instructors : [];
  const eligibleGroups = Array.isArray(offering.eligibleGroups) ? offering.eligibleGroups : [];

  const courseBreakdown = getCourseHourBreakdown(offering.course);
  const plannedGroupNums = Array.from({ length: Math.max(1, targetGroupCount) }, (_, idx) => idx + 1);

  // One line per type and shortfall, e.g. "Add 1 more tutorial for Groups 1–3" once each group has one of two.
  const missingMessages = courseBreakdown.requiredComponents.flatMap((comp) => {
    const byShortfall = new Map();
    plannedGroupNums.forEach((groupNum) => {
      const have = countGroupSlots(slots, comp.type, groupNum);
      const short = comp.slotsPerGroup - have;
      if (short > 0) byShortfall.set(`${short}|${have > 0}`, [...(byShortfall.get(`${short}|${have > 0}`) || []), groupNum]);
    });
    return [...byShortfall].map(([key, nums]) => {
      const [short, hasSome] = [Number(key.split('|')[0]), key.endsWith('true')];
      const name = comp.label.toLowerCase();
      const what = short === 1
        ? (hasSome ? `1 more ${name}` : `${name}`)
        : `${short} ${hasSome ? 'more ' : ''}${name}s`;
      return `Add ${what} for ${formatGroupList(nums)}`;
    });
  });

  const allSlotsCompleted = missingMessages.length === 0;

  const hasConflicts = Array.isArray(offering.conflicts) && offering.conflicts.length > 0;
  const isPublished = offering.publicationStatus === 'published';
  // A status inside a field is coloured text with no dot (the Academic standing style): green published, grey draft, red conflict.
  const isCancelled = offering.publicationStatus === 'cancelled';
  const isIneligible = !isPublished && summerResult?.eligibleToOffer === false;
  const statusTone = isCancelled || hasConflicts || isIneligible ? 'danger' : isPublished ? 'active' : 'muted';
  const statusLabel = (isCancelled && 'Cancelled') || (hasConflicts && 'Conflict')
    || (isPublished && 'Published') || (isIneligible && 'Ineligible to Offer') || 'Draft';
  const typeLabels = { core: 'Core', elective: 'Elective', huma: 'Humanities' };
  const targetList = getGroupedTargetList(eligibleGroups);

  const fields = [
    { label: 'Term', value: termName },
    { label: 'Course type', value: typeLabels[String(courseType || '').toLowerCase()] || courseType || '—' },
    { label: 'Faculty', value: faculty },
    {
      label: 'Publication status',
      value: statusLabel,
      tone: statusTone,
    },
    {
      label: 'Instructors',
      value: instructors.length > 0 ? instructors : null,
      lines: true,
    },
    { label: 'Target students', value: targetList, lines: true },
    ...(summerState ? [
      {
        label: 'Summer votes',
        value: summerState === 'CLOSED'
          ? `${summerResult?.votes ?? '—'} of ${offering.term.summer.minVotes} needed`
          : 'Shown after the voting deadline',
      },
      { label: 'Minimum enrolment', value: offering.minEnrollment || 'Set when published' },
    ] : []),
  ];

  return (
    <section className="acct-page offering-details">
      <article className="acct-card">
        <div className="acct-identity acct-identity--in-card">
          <div className="acct-identity__copy offering-details__identity">
            <div className="offering-details__name-row">
              <h3 className="acct-identity__name">{courseCode} &mdash; {courseName}</h3>
              <div className="offering-details__tools">
                <button
                  type="button"
                  role="switch"
                  aria-checked={isPublished}
                  aria-label={isPublished ? 'Unpublish this offering' : 'Publish this offering'}
                  title={isPublished ? 'Unpublish' : 'Publish'}
                  className={`switch${isPublished ? ' is-on' : ''}`}
                  onClick={() => requestConfirmation('status')}
                >
                  <span className="switch__knob" aria-hidden="true" />
                </button>
              </div>
            </div>
            <p className="acct-identity__meta">{creditHours ?? '—'} {Number(creditHours) === 1 ? 'Credit hour' : 'Credit hours'}</p>
          </div>
        </div>

        <div className="acct-tabs" role="tablist" aria-label="Offering sections">
          <button type="button" role="tab" aria-selected="true" className="acct-tab is-active is-fixed">
            Offering details
          </button>
        </div>

        <div role="tabpanel" className="acct-panel">
          <dl className="acct-grid">
            {fields.map((field) => (
              <div key={field.label} className="acct-field">
                <dt className="acct-label">{field.label}</dt>
                <dd className="acct-value">
                  {field.lines && Array.isArray(field.value)
                    ? field.value.map((line) => <span key={line} className="offering-details__line">{line}</span>)
                    : field.tone
                      ? <span className={`acct-status acct-status--${field.tone}`}>{field.value}</span>
                      : (field.value ?? '—')}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </article>

      {/* Schedule card: group count, what is still missing, conflicts, then the timetable (Req. 22, 25) */}
      <section className="offering-slots-card" aria-label="Course slots and timetable">
        <div className="offering-slots-card__head">
          <div className="offering-slots-card__copy">
            <h3 className="offering-slots-card__title">Course Slots &amp; Timetable</h3>
            {missingMessages.length > 0 ? (
              missingMessages.map((msg) => (
                <p key={msg} className="offering-slots-card__note is-missing">{msg}</p>
              ))
            ) : (
              <p className="offering-slots-card__note is-done">
                All required slots are added for {targetGroupCount === 1 ? 'Group 1' : `all ${targetGroupCount} groups`}.
              </p>
            )}
          </div>

          <div className="admin-offering-groups__controls">
            <label htmlFor="target-group-count-input" className="admin-offering-groups__label">Groups:</label>
            <div className="admin-offering-groups__stepper" role="group" aria-label="Number of groups">
              <button
                type="button"
                className="admin-offering-groups__stepper-btn"
                onClick={() => updateTargetGroupCount(targetGroupCount - 1)}
                disabled={targetGroupCount <= 1}
                aria-label="Decrease group count"
                title="One group fewer"
              >
                &minus;
              </button>
              <input
                id="target-group-count-input"
                type="number"
                min="1"
                max="30"
                value={targetGroupCount}
                onChange={(e) => updateTargetGroupCount(e.target.value)}
                className="admin-offering-groups__stepper-input"
              />
              <button
                type="button"
                className="admin-offering-groups__stepper-btn"
                onClick={() => updateTargetGroupCount(targetGroupCount + 1)}
                disabled={targetGroupCount >= 30}
                aria-label="Increase group count"
                title="One group more"
              >
                +
              </button>
            </div>
          </div>
        </div>

        {hasConflicts && (
          <ul className="offering-conflicts" aria-label="Schedule conflicts">
            {offering.conflicts.map((warning, idx) => {
              const { type, details } = parseWarning(warning);
              return <li key={idx}><strong>{type}:</strong> {details}</li>;
            })}
          </ul>
        )}

        <div className="offering-slots-grid">
          <CourseSlotSchedule
            slots={slots}
            showRemaining
            onSlotClick={(slot) => {
              setActionError('');
              setSlotEditingData(slot);
              setIsSlotModalOpen(true);
            }}
            onAddSlot={allSlotsCompleted ? null : handleOpenAddSlot}
            onSlotDelete={(slotId) => requestConfirmation('delete-slot', slotId)}
          />
        </div>
      </section>

      {/* Add / Edit Slot Modal */}
      <SlotFormModal
        isOpen={isSlotModalOpen}
        onClose={() => setIsSlotModalOpen(false)}
        onSubmit={slotEditingData._id || slotEditingData.id ? handleUpdateSlot : handleAddSlot}
        initialData={slotEditingData}
        allowedTypes={courseBreakdown.requiredComponents.map((c) => c.type)}
        slotsPerGroup={courseBreakdown.slotsPerGroup}
        allowedGroupCount={targetGroupCount}
        instructors={instructors}
        existingSlots={slots}
        termSlots={termSlots}
      />

      {/* Edit Offering Info Modal (Unified Modal for Instructors & Groups) */}
      {isEditOfferingModalOpen && (
        <OfferingFormModal
          isOpen={isEditOfferingModalOpen}
          presentation="modal"
          isEditing={true}
          onClose={() => setIsEditOfferingModalOpen(false)}
          onSubmit={handleUpdateOffering}
          courses={courses}
          terms={terms}
          currentTerm={offering.term}
          initialData={offering}
        />
      )}

      {confirmation?.type === 'status' && summerState && offering.publicationStatus === 'draft' && (
        <SummerPublishDialog
          courseCode={courseCode}
          result={summerResult}
          minVotes={offering.term.summer.minVotes}
          warning={hasConflicts ? `It has ${offering.conflicts.length} timetable ${offering.conflicts.length === 1 ? 'clash' : 'clashes'}.` : ''}
          error={actionError}
          onCancel={() => setConfirmation(null)}
          onConfirm={handleConfirmAction}
        />
      )}

      {confirmation && !(confirmation.type === 'status' && summerState && offering.publicationStatus === 'draft') && (() => {
        const isDelete = confirmation.type.startsWith('delete');
        const publishing = confirmation.type === 'status' && offering.publicationStatus === 'draft';
        const guarded = publishing && hasConflicts;
        const title = confirmation.type === 'delete-offering'
          ? 'Delete this course offering?'
          : confirmation.type === 'delete-slot'
            ? 'Delete this course slot?'
            : publishing ? (guarded ? 'Publish despite timetable conflicts?' : 'Publish this offering?') : 'Unpublish this offering?';
        const description = confirmation.type === 'delete-offering'
          ? 'The offering and all of its timetable slots will be permanently removed. This cannot be undone.'
          : confirmation.type === 'delete-slot'
            ? 'This slot will be removed from the timetable. This cannot be undone.'
            : publishing
              ? (guarded
                ? `This offering has ${offering.conflicts.length} timetable ${offering.conflicts.length === 1 ? 'clash' : 'clashes'}. Publishing it will expose the conflicting slots to students.`
                : 'Published offerings appear in schedule creation, graduation planning and slot-change requests.')
              : 'It will no longer appear in schedule creation, graduation planning or slot-change requests.';
        return (
          <ConfirmDialog
            idPrefix="offering-confirm"
            eyebrow={confirmation.type === 'delete-slot' ? 'Course Offering Slot' : 'Course Offering'}
            title={title}
            description={description}
            tone={isDelete || guarded ? 'danger' : 'primary'}
            confirmLabel={isDelete ? 'Delete' : guarded ? 'Publish Anyway' : publishing ? 'Publish' : 'Unpublish'}
            error={actionError}
            onCancel={() => setConfirmation(null)}
            onConfirm={handleConfirmAction}
          >
            {guarded && (
              <ul className="confirm-dialog__list">
                {offering.conflicts.map((warning, idx) => {
                  const { type, details } = parseWarning(warning);
                  return <li key={idx}><strong>{type}:</strong> {details}</li>;
                })}
              </ul>
            )}
          </ConfirmDialog>
        );
      })()}
    </section>
  );
}
