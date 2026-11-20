import React, { useState, useEffect, useMemo } from 'react';
import Modal from '../../components/common/Modal/Modal';
import { DAYS, SCHEDULE_SLOTS, getSlotNumber } from './CourseSlotSchedule';

const SLOT_TYPES = [
  { value: 'lecture', label: 'Lecture' },
  { value: 'tutorial', label: 'Tutorial' },
  { value: 'lab', label: 'Lab' }
];

export default function SlotFormModal({
  isOpen,
  onClose,
  onSubmit,
  initialData = {},
  allowedTypes = ['lecture', 'tutorial', 'lab'],
  allowedGroupCount = 1,
  instructors = [],
  existingSlots = [],
  termSlots = []
}) {
  const editingSlotId = initialData?._id || initialData?.id || null;
  const isEditing = Boolean(editingSlotId);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [formData, setFormData] = useState({
    type: 'lecture',
    groupNumber: 1,
    day: 'Sunday',
    startTime: '08:15',
    endTime: '09:45',
    instructor: '',
    room: '',
    maxCapacity: 30
  });

  const maxGroups = Math.max(
    1,
    Number(allowedGroupCount) || 1,
    isEditing ? Number(formData.groupNumber) || 1 : 1
  );
  const allowedGroups = useMemo(
    () => Array.from({ length: maxGroups }, (_, idx) => idx + 1),
    [maxGroups]
  );

  // Combine offering instructors with any instructor already saved on the slot
  const availableInstructors = useMemo(() => {
    const list = Array.isArray(instructors)
      ? instructors.map((i) => String(i || '').trim()).filter(Boolean)
      : [];
    const initialInst = String(initialData?.instructor || '').trim();
    if (initialInst && !list.some((i) => i.toLowerCase() === initialInst.toLowerCase())) {
      list.push(initialInst);
    }
    return list;
  }, [instructors, initialData?.instructor]);

  // All slots in the term (falling back to existingSlots of this offering)
  const allSlotsToCheck = useMemo(() => {
    if (Array.isArray(termSlots) && termSlots.length > 0) {
      return termSlots;
    }
    return Array.isArray(existingSlots) ? existingSlots : [];
  }, [termSlots, existingSlots]);

  const findInstructorConflict = (instName, day, startTime, endTime) => {
    if (!instName || !day || !startTime || !endTime) return null;
    const norm = String(instName).trim().toLowerCase();
    return allSlotsToCheck.find((s) => {
      const sId = String(s._id || s.id || '');
      if (editingSlotId && sId === String(editingSlotId)) return false;
      if (s.day !== day) return false;
      if (!(s.startTime < endTime && s.endTime > startTime)) return false;
      const slotInsts = s.instructor
        ? [s.instructor]
        : (Array.isArray(s.offeringInstructors) ? s.offeringInstructors : []);
      return slotInsts.some((i) => String(i || '').trim().toLowerCase() === norm);
    }) || null;
  };

  const findLocationConflict = (roomName, day, startTime, endTime) => {
    const normRoom = String(roomName || '').trim().toUpperCase();
    if (!normRoom || !day || !startTime || !endTime) return null;
    return allSlotsToCheck.find((s) => {
      const sId = String(s._id || s.id || '');
      if (editingSlotId && sId === String(editingSlotId)) return false;
      if (s.day !== day) return false;
      if (!(s.startTime < endTime && s.endTime > startTime)) return false;
      return String(s.room || '').trim().toUpperCase() === normRoom;
    }) || null;
  };

  /**
   * Determine whether a section type button is disabled.
   * Requirement: "if a course doesnt provide a lecture for example or all groups already have lectures then disable that button but keep it"
   */
  const getTypeStatus = (typeVal) => {
    const normType = String(typeVal || '').toLowerCase();

    // 1. Check if course provides this type (e.g. non-zero hours)
    const isProvidedByCourse = Array.isArray(allowedTypes) && allowedTypes.length > 0
      ? allowedTypes.some((t) => String(t || '').toLowerCase() === normType)
      : true;

    if (!isProvidedByCourse) {
      const label = SLOT_TYPES.find((t) => t.value === normType)?.label || normType;
      return {
        disabled: true,
        reason: `Course does not offer ${label}s.`
      };
    }

    // 2. If editing this existing slot and it is currently this type, allow it
    const initialType = String(initialData?.type || initialData?.componentType || '').toLowerCase();
    if (isEditing && initialType === normType) {
      return { disabled: false, reason: '' };
    }

    // 3. Check if all groups already have this section type scheduled
    const otherSlots = existingSlots.filter(
      (s) => String(s._id || s.id || '') !== String(editingSlotId || '')
    );
    const groupsWithThisType = new Set(
      otherSlots
        .filter((s) => String(s.type || s.componentType || '').toLowerCase() === normType)
        .map((s) => Number(s.groupNumber || s.group))
    );

    const allGroupsFilled = allowedGroups.length > 0 && allowedGroups.every((g) => groupsWithThisType.has(g));
    if (allGroupsFilled) {
      const label = SLOT_TYPES.find((t) => t.value === normType)?.label || normType;
      return {
        disabled: true,
        reason: `All groups already have ${label}s scheduled.`
      };
    }

    return { disabled: false, reason: '' };
  };

  /**
   * Determine whether a group button is disabled for the currently selected section type.
   */
  const getGroupStatus = (gNum) => {
    if (isEditing) {
      const initialGroup = Number(initialData?.groupNumber !== undefined ? initialData.groupNumber : (initialData?.group || 1));
      const initialType = String(initialData?.type || initialData?.componentType || '').toLowerCase();
      if (initialGroup === gNum && initialType === String(formData.type).toLowerCase()) {
        return { disabled: false, reason: '' };
      }
    }

    const otherSlots = existingSlots.filter(
      (s) => String(s._id || s.id || '') !== String(editingSlotId || '')
    );

    const existingSlot = otherSlots.find(
      (s) =>
        String(s.type || s.componentType || '').toLowerCase() === String(formData.type).toLowerCase() &&
        Number(s.groupNumber || s.group) === gNum
    );

    if (existingSlot) {
      const typeLabel = SLOT_TYPES.find((t) => t.value === formData.type)?.label || formData.type;
      return {
        disabled: true,
        reason: `Group ${gNum} already has a ${typeLabel} (${existingSlot.day} ${existingSlot.startTime}–${existingSlot.endTime}).`
      };
    }

    return { disabled: false, reason: '' };
  };

  useEffect(() => {
    if (isOpen) {
      setFieldErrors({});
      setFormError('');
      const rawDay = initialData?.day || 'Sunday';
      const day = DAYS.find((d) => d.toLowerCase() === String(rawDay).toLowerCase()) || 'Sunday';
      const startTime = initialData?.startTime || '08:15';
      const endTime = initialData?.endTime || '09:45';

      // Determine initial section type:
      const rawType = String(initialData?.type || initialData?.componentType || '').toLowerCase();
      let selectedType = 'lecture';
      if (rawType && !getTypeStatus(rawType).disabled) {
        selectedType = rawType;
      } else {
        const firstEnabled = SLOT_TYPES.find((t) => !getTypeStatus(t.value).disabled);
        selectedType = firstEnabled ? firstEnabled.value : (rawType || 'lecture');
      }

      // Determine initial group number:
      const rawGroup = Number(initialData?.groupNumber !== undefined ? initialData.groupNumber : (initialData?.group || 1));
      let selectedGroup = Math.max(1, Math.min(maxGroups, rawGroup));
      // If adding a new slot and this group is already taken for selectedType, pick the first free group
      if (!isEditing) {
        const otherSlots = existingSlots.filter((s) => String(s._id || s.id || '') !== String(editingSlotId || ''));
        const isTaken = otherSlots.some(
          (s) =>
            String(s.type || s.componentType || '').toLowerCase() === selectedType &&
            Number(s.groupNumber || s.group) === selectedGroup
        );
        if (isTaken) {
          const freeGroup = allowedGroups.find(
            (g) =>
              !otherSlots.some(
                (s) =>
                  String(s.type || s.componentType || '').toLowerCase() === selectedType &&
                  Number(s.groupNumber || s.group) === g
              )
          );
          if (freeGroup) selectedGroup = freeGroup;
        }
      }

      let defaultInstructor = String(initialData?.instructor || '').trim();
      if (!defaultInstructor && availableInstructors.length > 0) {
        const freeInst = availableInstructors.find(
          (inst) => !findInstructorConflict(inst, day, startTime, endTime)
        );
        defaultInstructor = freeInst || availableInstructors[0];
      }

      setFormData({
        type: selectedType,
        groupNumber: selectedGroup,
        day,
        startTime,
        endTime,
        instructor: defaultInstructor,
        room: initialData?.room || '',
        maxCapacity: initialData?.maxCapacity !== undefined ? initialData.maxCapacity : (initialData?.capacity || 30)
      });
    }
  }, [
    isOpen,
    editingSlotId,
    initialData?.type,
    initialData?.groupNumber,
    initialData?.day,
    initialData?.startTime,
    initialData?.endTime,
    initialData?.instructor,
    allowedGroupCount,
    availableInstructors
  ]);

  const handleSelectType = (nextType) => {
    const status = getTypeStatus(nextType);
    if (status.disabled) return;

    setFieldErrors((prev) => ({ ...prev, type: '', groupNumber: '' }));
    setFormData((prev) => {
      let nextGroup = prev.groupNumber;
      if (!isEditing) {
        const otherSlots = existingSlots.filter((s) => String(s._id || s.id || '') !== String(editingSlotId || ''));
        const currentTaken = otherSlots.some(
          (s) =>
            String(s.type || s.componentType || '').toLowerCase() === nextType &&
            Number(s.groupNumber || s.group) === Number(prev.groupNumber)
        );
        if (currentTaken) {
          const freeGroup = allowedGroups.find(
            (g) =>
              !otherSlots.some(
                (s) =>
                  String(s.type || s.componentType || '').toLowerCase() === nextType &&
                  Number(s.groupNumber || s.group) === g
              )
          );
          if (freeGroup) nextGroup = freeGroup;
        }
      }
      return { ...prev, type: nextType, groupNumber: nextGroup };
    });
  };

  const handleSelectGroup = (gNum) => {
    const status = getGroupStatus(gNum);
    if (status.disabled) return;

    setFieldErrors((prev) => ({ ...prev, groupNumber: '' }));
    setFormData((prev) => ({ ...prev, groupNumber: gNum }));
  };

  const handleSelectDay = (dayName) => {
    setFieldErrors((prev) => ({ ...prev, day: '', instructor: '', room: '' }));
    setFormData((prev) => ({ ...prev, day: dayName }));
  };

  const handleSelectSlot = (slotItem) => {
    setFieldErrors((prev) => ({ ...prev, slot: '', instructor: '', room: '' }));
    setFormData((prev) => ({
      ...prev,
      startTime: slotItem.startTime,
      endTime: slotItem.endTime,
    }));
  };

  const handleSelectInstructor = (instName) => {
    setFieldErrors((prev) => ({ ...prev, instructor: '' }));
    setFormData((prev) => ({ ...prev, instructor: instName }));
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFieldErrors((prev) => ({ ...prev, [name]: '' }));
    setFormData((prev) => ({
      ...prev,
      [name]: name === 'maxCapacity' ? (value === '' ? '' : Number(value)) : value
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const newFieldErrors = {};
    const typeObj = SLOT_TYPES.find((t) => t.value === formData.type);
    const typeLabel = typeObj ? typeObj.label : 'Slot';

    const typeStatus = getTypeStatus(formData.type);
    if (typeStatus.disabled) {
      newFieldErrors.type = typeStatus.reason || 'This section type is not available.';
    }

    const parsedGroup = Number(formData.groupNumber);
    if (!formData.groupNumber || !Number.isInteger(parsedGroup) || parsedGroup < 1 || parsedGroup > maxGroups) {
      newFieldErrors.groupNumber = 'Please select an allowed group.';
    }

    if (!formData.day || !DAYS.includes(formData.day)) {
      newFieldErrors.day = 'Please select a day.';
    }

    if (!formData.startTime || !formData.endTime) {
      newFieldErrors.slot = 'Please select a time slot.';
    }

    if (availableInstructors.length > 0 && !String(formData.instructor || '').trim()) {
      newFieldErrors.instructor = 'Instructor is required.';
    }

    if (!String(formData.room || '').trim()) {
      newFieldErrors.room = `Location is required for ${typeLabel.toLowerCase()}.`;
    }

    const rawCap = formData.maxCapacity;
    const parsedCap = Number(rawCap);
    if (rawCap === '' || rawCap === null || rawCap === undefined) {
      newFieldErrors.maxCapacity = 'Max capacity is required.';
    } else if (!Number.isInteger(parsedCap) || parsedCap < 1) {
      newFieldErrors.maxCapacity = 'Must be a positive number.';
    } else if (isEditing && Number(initialData?.assignedCount || 0) > parsedCap) {
      newFieldErrors.maxCapacity = `Cannot be less than assigned (${initialData.assignedCount}).`;
    }

    // Check duplicate (type, groupNumber) in current offering
    if (formData.type && Number.isInteger(parsedGroup) && parsedGroup >= 1) {
      const duplicateGroupSlot = existingSlots.find(
        (s) =>
          String(s._id || s.id || '') !== String(editingSlotId || '') &&
          String(s.type || s.componentType || '').toLowerCase() === formData.type &&
          Number(s.groupNumber || s.group) === parsedGroup
      );
      if (duplicateGroupSlot) {
        newFieldErrors.groupNumber = `Group ${parsedGroup} already scheduled (${duplicateGroupSlot.day} ${duplicateGroupSlot.startTime}–${duplicateGroupSlot.endTime} in ${duplicateGroupSlot.room || 'TBD'}).`;
      }
    }

    // Check instructor overlap across any course in the term for the same day and time
    if (String(formData.instructor || '').trim() && formData.day && formData.startTime && formData.endTime) {
      const instConflict = findInstructorConflict(formData.instructor, formData.day, formData.startTime, formData.endTime);
      if (instConflict) {
        const courseLabel = instConflict.courseCode || 'another course';
        const compRaw = String(instConflict.type || instConflict.componentType || 'slot');
        const compLabel = compRaw.charAt(0).toUpperCase() + compRaw.slice(1);
        newFieldErrors.instructor = `Busy in ${courseLabel} (${compLabel} Group ${instConflict.groupNumber || instConflict.group}) ${instConflict.startTime}–${instConflict.endTime}.`;
      }
    }

    // Check location overlap across any course in the term for the same day and time
    if (String(formData.room || '').trim() && formData.day && formData.startTime && formData.endTime) {
      const locConflict = findLocationConflict(formData.room, formData.day, formData.startTime, formData.endTime);
      if (locConflict) {
        const courseLabel = locConflict.courseCode || 'another course';
        const compRaw = String(locConflict.type || locConflict.componentType || 'slot');
        const compLabel = compRaw.charAt(0).toUpperCase() + compRaw.slice(1);
        newFieldErrors.room = `Occupied ${locConflict.startTime}–${locConflict.endTime} by ${courseLabel} (${compLabel} Group ${locConflict.groupNumber || locConflict.group}).`;
      }
    }

    if (Object.keys(newFieldErrors).length > 0) {
      setFieldErrors(newFieldErrors);
      setFormError('');
      return;
    }

    setFieldErrors({});
    setFormError('');

    const payload = {
      type: formData.type || 'lecture',
      groupNumber: Number(formData.groupNumber) || 1,
      day: formData.day || 'Sunday',
      startTime: formData.startTime,
      endTime: formData.endTime,
      instructor: String(formData.instructor || '').trim(),
      room: String(formData.room || '').trim().toUpperCase(),
      maxCapacity: Number(formData.maxCapacity) || 30
    };

    Promise.resolve(onSubmit(payload)).catch((error) => {
      const msg = error.message || 'Could not save this slot.';
      const lower = msg.toLowerCase();
      if (lower.includes('location') || lower.includes('room')) {
        setFieldErrors((prev) => ({ ...prev, room: msg }));
      } else if (lower.includes('instructor')) {
        setFieldErrors((prev) => ({ ...prev, instructor: msg }));
      } else if (lower.includes('duplicate') || lower.includes('group')) {
        setFieldErrors((prev) => ({ ...prev, groupNumber: msg }));
      } else {
        setFormError(msg);
      }
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? 'Edit slot' : 'Create slot'}
      subtitle={isEditing ? 'Update section details for this course.' : 'Create a new section for this course.'}
      className="admin-offerings__slot-modal"
    >
      <form className="admin-offerings__slot-form" onSubmit={handleSubmit} noValidate>
        {/* 1. Day and Time Slot (First thing to choose) */}
        <div className="admin-slot-modal__filter-row-2">
          <div className="admin-slot-modal__filter-section">
            <div className="admin-slot-modal__field-heading-row">
              <label htmlFor="slot-day-select" className="admin-slot-modal__filter-heading">DAY</label>
              {fieldErrors.day && (
                <span className="admin-slot-modal__field-error" role="alert">{fieldErrors.day}</span>
              )}
            </div>
            <select
              id="slot-day-select"
              value={formData.day}
              onChange={(e) => handleSelectDay(e.target.value)}
              className={`admin-slot-modal__filter-input${fieldErrors.day ? ' is-invalid' : ''}`}
            >
              {DAYS.map((dayName) => (
                <option key={dayName} value={dayName}>
                  {dayName}
                </option>
              ))}
            </select>
          </div>

          <div className="admin-slot-modal__filter-section">
            <div className="admin-slot-modal__field-heading-row">
              <label htmlFor="slot-time-select" className="admin-slot-modal__filter-heading">TIME SLOT</label>
              {fieldErrors.slot && (
                <span className="admin-slot-modal__field-error" role="alert">{fieldErrors.slot}</span>
              )}
            </div>
            <select
              id="slot-time-select"
              value={getSlotNumber(formData)}
              onChange={(e) => {
                const selectedNum = Number(e.target.value);
                const match = SCHEDULE_SLOTS.find((s) => s.slotNum === selectedNum);
                if (match) handleSelectSlot(match);
              }}
              className={`admin-slot-modal__filter-input${fieldErrors.slot ? ' is-invalid' : ''}`}
            >
              {SCHEDULE_SLOTS.map((s) => (
                <option key={s.slotNum} value={s.slotNum}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 2. Section Type and Group */}
        <div className="admin-slot-modal__filter-row-2">
          <div className="admin-slot-modal__filter-section">
            <div className="admin-slot-modal__field-heading-row">
              <label htmlFor="slot-type-select" className="admin-slot-modal__filter-heading">SECTION TYPE</label>
              {fieldErrors.type && (
                <span className="admin-slot-modal__field-error" role="alert">{fieldErrors.type}</span>
              )}
            </div>
            <select
              id="slot-type-select"
              value={formData.type}
              onChange={(e) => handleSelectType(e.target.value)}
              className={`admin-slot-modal__filter-input${fieldErrors.type ? ' is-invalid' : ''}`}
            >
              {SLOT_TYPES.map((t) => {
                const status = getTypeStatus(t.value);
                return (
                  <option key={t.value} value={t.value} disabled={status.disabled}>
                    {t.label}{status.disabled && status.reason ? ` (${status.reason})` : ''}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="admin-slot-modal__filter-section">
            <div className="admin-slot-modal__field-heading-row">
              <label htmlFor="slot-group-select" className="admin-slot-modal__filter-heading">GROUP</label>
              {fieldErrors.groupNumber && (
                <span className="admin-slot-modal__field-error" role="alert">{fieldErrors.groupNumber}</span>
              )}
            </div>
            <select
              id="slot-group-select"
              value={formData.groupNumber}
              onChange={(e) => handleSelectGroup(Number(e.target.value))}
              className={`admin-slot-modal__filter-input${fieldErrors.groupNumber ? ' is-invalid' : ''}`}
            >
              {allowedGroups.map((gNum) => {
                const status = getGroupStatus(gNum);
                return (
                  <option key={gNum} value={gNum} disabled={status.disabled}>
                    Group {gNum}{status.disabled && status.reason ? ` (${status.reason})` : ''}
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        {/* 3. Instructor */}
        <div className="admin-slot-modal__filter-section">
          <div className="admin-slot-modal__field-heading-row">
            <label htmlFor="slot-instructor-select" className="admin-slot-modal__filter-heading">INSTRUCTOR</label>
            {fieldErrors.instructor && (
              <span className="admin-slot-modal__field-error" role="alert">{fieldErrors.instructor}</span>
            )}
          </div>
          {availableInstructors.length > 0 ? (
            <select
              id="slot-instructor-select"
              value={formData.instructor}
              onChange={(e) => handleSelectInstructor(e.target.value)}
              className={`admin-slot-modal__filter-input${fieldErrors.instructor ? ' is-invalid' : ''}`}
            >
              <option value="">Select Instructor</option>
              {availableInstructors.map((instName) => (
                <option key={instName} value={instName}>
                  {instName}
                </option>
              ))}
            </select>
          ) : (
            <div className="admin-slot-modal__filter-empty">No instructors assigned to this course offering</div>
          )}
        </div>

        {/* 4. Location and Max Capacity side by side */}
        <div className="admin-slot-modal__filter-row-2">
          <div className="admin-slot-modal__filter-section">
            <div className="admin-slot-modal__field-heading-row">
              <label htmlFor="slot-location-input" className="admin-slot-modal__filter-heading">LOCATION</label>
            </div>
            <input
              id="slot-location-input"
              type="text"
              name="room"
              placeholder="e.g. C7.02, H14"
              value={formData.room}
              onChange={handleChange}
              className={`admin-slot-modal__filter-input${fieldErrors.room ? ' is-invalid' : ''}`}
            />
            {fieldErrors.room && (
              <span className="admin-slot-modal__input-error" role="alert">{fieldErrors.room}</span>
            )}
          </div>

          <div className="admin-slot-modal__filter-section">
            <div className="admin-slot-modal__field-heading-row">
              <label htmlFor="slot-capacity-input" className="admin-slot-modal__filter-heading">MAX CAPACITY</label>
            </div>
            <input
              id="slot-capacity-input"
              type="number"
              name="maxCapacity"
              min="1"
              placeholder="30"
              value={formData.maxCapacity}
              onChange={handleChange}
              className={`admin-slot-modal__filter-input${fieldErrors.maxCapacity ? ' is-invalid' : ''}`}
            />
            {fieldErrors.maxCapacity && (
              <span className="admin-slot-modal__input-error" role="alert">{fieldErrors.maxCapacity}</span>
            )}
          </div>
        </div>

        {formError && (
          <div className="admin-slot-modal__form-error" role="alert">
            {formError}
          </div>
        )}

        <div className="admin-slot-modal__actions">
          <button
            type="button"
            className="admin-slot-modal__action-btn is-cancel"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="admin-slot-modal__action-btn is-submit"
          >
            {isEditing ? 'Save changes' : 'Create slot'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
