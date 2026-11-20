import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { offeringService } from '../../services/offeringService';
import adminService from '../../services/adminService';
import { useToast } from '../../context/ToastContext';
import Loading from '../../components/common/Loading/Loading';
import SlotFormModal from '../../components/administrator/SlotFormModal';
import OfferingFormModal from '../../components/administrator/OfferingFormModal';
import CourseSlotSchedule from '../../components/administrator/CourseSlotSchedule';
import '../../components/common/ProfileView/ProfileView.css';
import './adminOfferings.css';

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

  const components = [
    {
      type: 'lecture',
      label: 'Lecture',
      shortLabel: 'LEC',
      hours: split.lectureHours,
      required: split.lectureHours > 0
    },
    {
      type: 'tutorial',
      label: 'Tutorial',
      shortLabel: 'TUT',
      hours: split.tutorialHours,
      required: split.tutorialHours > 0
    },
    {
      type: 'lab',
      label: 'Lab',
      shortLabel: 'LAB',
      hours: split.labHours,
      required: split.labHours > 0
    }
  ];

  return {
    creditHours,
    ...split,
    components,
    requiredComponents: components.filter((c) => c.required)
  };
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
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const { showSuccess, showError } = useToast();

  const notifyError = (msg) => {
    setActionError(msg || '');
    if (msg) showError(msg);
  };

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setIsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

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

  const handleToggleStatus = async () => {
    if (!offering) return;
    const targetStatus = offering.publicationStatus === 'draft' ? 'published' : 'draft';
    try {
      await offeringService.toggleStatus(id, targetStatus);
      showSuccess(`Offering marked as ${targetStatus}.`);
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
      showSuccess('Course offering updated successfully.');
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
      showSuccess('Course offering deleted.');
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
      showSuccess('Course slot created successfully.');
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
      showSuccess('Course slot updated successfully.');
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
      showSuccess('Course slot deleted.');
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

  const handleConfirmAction = async () => {
    const action = confirmation;
    if (!action) return;
    setActionError('');

    try {
      if (action.type === 'status') {
        await handleToggleStatus();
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
        const exists = slots.some(
          (s) =>
            Number(s.groupNumber || s.group) === g &&
            String(s.type || s.componentType || '').toLowerCase() === comp.type
        );
        if (!exists) {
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

  // Explicit Loading State
  if (loading) {
    return (
      <div className="admin-offering-details__state">
        <Loading message="Loading course offering details…" />
      </div>
    );
  }

  // Explicit Fallback Error State
  if (error || !offering) {
    return (
      <div className="admin-offering-details__fallback">
        <div className="admin-offering-details__fallback-card">
          <div className="admin-offering-details__fallback-icon" aria-hidden="true">!</div>
          <h2>Offering Details Error</h2>
          <p>{error || 'The requested course offering could not be found or loaded.'}</p>
          <div className="admin-offering-details__fallback-actions">
            <button
              type="button"
              onClick={loadData}
              className="btn btn--secondary admin-offerings__secondary"
            >
              Try Again
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin/offerings')}
              className="admin-offerings__primary"
            >
              Back to Course Offerings
            </button>
          </div>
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

  const missingMessages = courseBreakdown.requiredComponents
    .map((comp) => {
      const nums = plannedGroupNums.filter(
        (groupNum) =>
          !slots.some(
            (s) =>
              Number(s.groupNumber || s.group) === groupNum &&
              String(s.type || s.componentType || '').toLowerCase() === comp.type
          )
      );
      if (nums.length === 0) return null;

      let groupLabel = '';
      if (nums.length === 1) {
        groupLabel = `Group ${nums[0]}`;
      } else if (nums.length === 2) {
        groupLabel = `Groups ${nums[0]} and ${nums[1]}`;
      } else {
        const isConsecutive = nums.every((v, i) => i === 0 || v === nums[i - 1] + 1);
        groupLabel = isConsecutive
          ? `Groups ${nums[0]}–${nums[nums.length - 1]}`
          : `Groups ${nums.join(', ')}`;
      }
      return `Add ${comp.label.toLowerCase()} for ${groupLabel}`;
    })
    .filter(Boolean);

  const allSlotsCompleted = missingMessages.length === 0;

  return (
    <div className="profile-page admin-offering-details">
      <header className="admin-offerings__heading">
        <p className="admin-offerings__eyebrow">Academic</p>
        <div className="admin-offerings__title-row">
          <h2>Course Offering &amp; Slots</h2>

          <div className="admin-offerings__heading-actions">
            <div className="kebab-menu-wrapper" ref={menuRef}>
              <button
                type="button"
                className="kebab-trigger-btn"
                onClick={() => setIsMenuOpen((prev) => !prev)}
                title="Actions"
                aria-label="Actions for course offering"
                aria-expanded={isMenuOpen}
                aria-haspopup="menu"
              >
                ⋮
              </button>
              {isMenuOpen && (
                <div className="kebab-dropdown-panel" role="menu">
                  <button
                    type="button"
                    className="kebab-dropdown-item"
                    onClick={() => {
                      setIsMenuOpen(false);
                      navigate(`/admin/offerings/${id}/edit`);
                    }}
                  >
                    Edit Offering Info
                  </button>
                  <button
                    type="button"
                    className="kebab-dropdown-item"
                    onClick={() => {
                      setIsMenuOpen(false);
                      requestConfirmation('status');
                    }}
                  >
                    {offering.publicationStatus === 'published' ? 'Unpublish' : 'Publish'}
                  </button>
                  <div className="kebab-dropdown-divider" />
                  <button
                    type="button"
                    className="kebab-dropdown-item is-danger"
                    style={{ color: '#dc2626' }}
                    onClick={() => {
                      setIsMenuOpen(false);
                      requestConfirmation('delete-offering');
                    }}
                  >
                    Delete Offering
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Course Offering Card */}
      <article className="profile-dossier admin-offering-dossier">
        <div className="profile-dossier__header">
          <div className="profile-dossier__identity-copy">
            <div className="admin-offering-dossier__title-row">
              <h1 className="profile-dossier__name">{courseCode} &mdash; {courseName}</h1>

              <div className="profile-dossier__chips admin-offering-dossier__meta">
                <span className="admin-offering-dossier__term">
                  {termName}
                </span>
                <span className={`admin-offerings__status-text ${offering.publicationStatus === 'published' ? 'is-published' : 'is-draft'} ${Array.isArray(offering.conflicts) && offering.conflicts.length > 0 ? 'is-conflict' : ''}`}>
                  <span className="admin-offerings__status-dot" aria-hidden="true" />
                  {Array.isArray(offering.conflicts) && offering.conflicts.length > 0
                    ? 'Conflict'
                    : (offering.publicationStatus === 'published' ? 'Published' : 'Draft')}
                </span>
              </div>
            </div>

            <p className="profile-dossier__email admin-offering-dossier__subtitle">
              {formatCourseTypeSubtitle(courseType, creditHours)}
            </p>
          </div>
        </div>

        <div className="profile-dossier__section admin-offering-dossier__section">
          <h2 className="profile-dossier__section-title">Academic Information</h2>

          <div className="profile-dossier__grid profile-dossier__grid--cols-2 admin-offering-dossier__split">
            <div className="profile-dossier__field admin-offering-dossier__column">
              <span className="profile-dossier__label">Instructors</span>
              <div className="profile-dossier__value">
                {instructors.length > 0 ? (
                  instructors.length === 1 ? (
                    instructors[0]
                  ) : (
                    <div className="admin-offering-dossier__lines">
                      {instructors.map((name, idx) => (
                        <div key={idx} className="admin-offering-dossier__line-item">
                          {name}
                        </div>
                      ))}
                    </div>
                  )
                ) : (
                  <span className="admin-offering-dossier__empty">None assigned</span>
                )}
              </div>
            </div>

            <div className="profile-dossier__field admin-offering-dossier__column">
              <span className="profile-dossier__label">Target Students</span>
              <div className="profile-dossier__value">
                {(() => {
                  const targetList = getGroupedTargetList(eligibleGroups);
                  if (targetList.length === 1) return targetList[0];
                  return (
                    <div className="admin-offering-dossier__lines">
                      {targetList.map((item, idx) => (
                        <div key={idx} className="admin-offering-dossier__line-item">
                          {item}
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      </article>

      {/* Schedule & Timetable (Merged with Group Count & Slot Reminder) */}
      <section className="admin-offering-details__slots">
        <div className="admin-offering-details__section-heading">
          <div className="admin-offering-details__slots-title-block">
            <h2>Course Slots &amp; Timetable</h2>
            <div className="admin-offering-groups__list">
              {missingMessages.length > 0 ? (
                missingMessages.map((msg) => (
                  <p key={msg} className="admin-offering-groups__reminder-line">
                    {msg}
                  </p>
                ))
              ) : (
                <p className="admin-offering-groups__all-good">
                  All required slots are added for {targetGroupCount === 1 ? 'Group 1' : `all ${targetGroupCount} groups`}.
                </p>
              )}
            </div>
          </div>

          <div className="admin-offering-groups__controls">
            <label htmlFor="target-group-count-input" className="admin-offering-groups__label">
              Number of groups
            </label>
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
                title="One more group"
              >
                +
              </button>
            </div>
          </div>
        </div>

        {Array.isArray(offering.conflicts) && offering.conflicts.length > 0 && (
          <div className="admin-offerings__dup-conflicts" style={{ margin: '0 0 16px 0' }}>
            {offering.conflicts.map((warning, idx) => {
              const { type, details } = parseWarning(warning);
              return (
                <div key={idx} className="admin-offerings__dup-conflict-item">
                  <span className="admin-offerings__dup-conflict-badge">{type}</span>
                  <span className="admin-offerings__dup-conflict-text">{details}</span>
                </div>
              );
            })}
          </div>
        )}

        <div className="offering-slots-grid">
          <CourseSlotSchedule
            slots={slots}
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

      {/* Confirmation Dialog */}
      {confirmation && (
        <div
          className="admin-offering-confirm__backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setConfirmation(null);
          }}
        >
          <section
            className="admin-offering-confirm"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="offering-confirm-title"
            aria-describedby="offering-confirm-description"
          >
            <div className="admin-offering-confirm__icon" aria-hidden="true">!</div>
            <p className="admin-offering-confirm__eyebrow">
              {confirmation.type === 'delete-offering'
                ? 'Course Offering'
                : confirmation.type === 'delete-slot'
                ? 'Course Slot'
                : 'Publication Status'}
            </p>
            <h2 id="offering-confirm-title">
              {confirmation.type === 'delete-offering'
                ? 'Delete this entire course offering?'
                : confirmation.type === 'delete-slot'
                ? 'Delete this course slot?'
                : `${offering.publicationStatus === 'draft' ? 'Publish' : 'Unpublish'} this offering?`}
            </h2>
            <p id="offering-confirm-description">
              {confirmation.type === 'delete-offering'
                ? 'All associated timetable slots will also be removed. This action cannot be undone.'
                : confirmation.type === 'delete-slot'
                ? 'Are you sure you want to remove this course slot from the timetable? This action cannot be undone.'
                : `This will change the offering status to ${offering.publicationStatus === 'draft' ? 'Published' : 'Draft'}.`}
            </p>
            {confirmation.type === 'status' && offering.publicationStatus === 'draft' && offering.conflicts?.length > 0 && (
              <div className="admin-offerings__guard-body" style={{ marginTop: '12px', textAlign: 'left' }}>
                <div className="admin-offerings__guard-alert">
                  <div>
                    <strong className="admin-offerings__guard-alert-title">Schedule Conflicts Detected</strong>
                    <p className="admin-offerings__guard-alert-desc">
                      This offering has {offering.conflicts.length} timetable {offering.conflicts.length === 1 ? 'clash' : 'clashes'}. Publishing it will expose conflicting slots to students.
                    </p>
                  </div>
                </div>
                <div className="admin-offerings__dup-conflicts" style={{ maxHeight: '180px', margin: '10px 0' }}>
                  {offering.conflicts.map((warning, idx) => {
                    const { type, details } = parseWarning(warning);
                    return (
                      <div key={idx} className="admin-offerings__dup-conflict-item">
                        <span className="admin-offerings__dup-conflict-badge">{type}</span>
                        <span className="admin-offerings__dup-conflict-text">{details}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {actionError && <p className="admin-offering-confirm__error" role="alert">{actionError}</p>}
            <div className="admin-offering-confirm__actions">
              <button
                type="button"
                className="btn btn--secondary admin-offerings__secondary"
                onClick={() => setConfirmation(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={confirmation.type.startsWith('delete') ? 'admin-offerings__danger' : (confirmation.type === 'status' && offering.publicationStatus === 'draft' && offering.conflicts?.length > 0 ? 'admin-offerings__danger' : 'admin-offerings__primary')}
                onClick={handleConfirmAction}
              >
                {confirmation.type.startsWith('delete') ? 'Delete' : (confirmation.type === 'status' && offering.publicationStatus === 'draft' && offering.conflicts?.length > 0 ? 'Publish Anyway' : 'Confirm')}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
