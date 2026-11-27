import React, { useState, useEffect, useRef, useMemo } from 'react';
import Dropdown from '../common/Dropdown/Dropdown';
import { useNavigate } from 'react-router-dom';
import Modal from '../../components/common/Modal/Modal';
import { offeringService } from '../../services/offeringService';
import { courseService } from '../../services/courseService';
import '../../pages/administrator/adminCourses.css';
import '../../pages/administrator/adminOfferings.css';

import './OfferingFormModal.css';
// Default list of staff/instructors in the system
const DEFAULT_INSTRUCTORS = [
  'Dr. Ahmed Hassan',
  'Dr. Laila Mostafa',
  'Prof. Albus Dumbledore',
  'Prof. Minerva McGonagall',
  'Prof. Severus Snape',
  'Dr. Mina Abdelmassih',
  'Dr. Mariam Fahmy',
  'Dr. Kirollos Emad',
  'Dr. Youssef El-Sherbiny',
  'Dr. Nourhan Ahmed'
];

// The course picker: the shared Dropdown with the search box, the count of courses in the catalogue and Clear selection.
function CourseSingleSelect({ options = [], selectedCourse, onChange, disabled }) {
  // All catalogue courses, alphabetically by course code.
  const items = useMemo(() => {
    const list = Array.isArray(options) ? [...options] : [];
    return list
      .sort((a, b) => String(a.courseCode || a.code || '').trim().localeCompare(String(b.courseCode || b.code || '').trim(), undefined, { numeric: true, sensitivity: 'base' }))
      .map((course) => {
        const code = course.courseCode || course.code;
        const name = course.courseName || course.name;
        return { value: String(course._id || course.id), label: `${code ? `${code} — ` : ''}${name || ''}` };
      });
  }, [options]);

  return (
    <Dropdown
      id="offering-course-select"
      options={items}
      value={selectedCourse ? String(selectedCourse._id || selectedCourse.id) : ''}
      onChange={onChange}
      placeholder="Select a course from catalogue"
      noun="courses in catalogue"
      searchable
      clearable
      disabled={disabled}
    />
  );
}

export function deriveEligibleGroupsFromCourse(course) {
  if (!course) return [];
  const rawMajor = String(course.major || 'BOTH').toUpperCase();
  const majors = rawMajor === 'CS' ? ['CS']
               : rawMajor === 'DMET' ? ['DMET']
               : ['CS', 'DMET'];

  const semesters = (Array.isArray(course.recommendedSemester) && course.recommendedSemester.length > 0)
    ? course.recommendedSemester
    : [1];

  const groups = [];
  semesters.forEach((sem) => {
    const s = Number(sem);
    if (Number.isInteger(s) && s >= 1 && s <= 10) {
      majors.forEach((m) => {
        groups.push({ major: m, semester: s });
      });
    }
  });

  return groups.length > 0 ? groups : [{ major: 'CS', semester: 1 }];
}

const EMPTY_DATA = {};

export default function OfferingFormModal({
  isOpen,
  onClose,
  onSubmit,
  presentation = 'modal',
  initialData = EMPTY_DATA,
  courses = [],
  terms = [],
  currentTerm = null,
  instructorsList = [],
  excludedInstructorNames = [], // lower-case names without titles (administrators and coordinators)
  isEditing: isEditingProp
}) {
  const navigate = useNavigate();
  const [existingOffering, setExistingOffering] = useState(null);
  const [checkingExisting, setCheckingExisting] = useState(false);

  const isEditing = isEditingProp !== undefined ? Boolean(isEditingProp) : Boolean(initialData?._id || initialData?.id);

  const resolvedCurrentTerm = currentTerm
    || (initialData?.term && typeof initialData.term === 'object' ? initialData.term : null)
    || (terms || []).find(t => String(t._id || t.id) === String(initialData?.termId || initialData?.term))
    || (terms || []).find(t => t.status === 'ACTIVE' || t.isCurrent)
    || (terms || [])[0]
    || null;

  const currentTermId = resolvedCurrentTerm?._id || resolvedCurrentTerm?.id || initialData?.termId || initialData?.term || '';

  const [formData, setFormData] = useState({
    course: '',
    courseId: '',
    term: '',
    termId: '',
    instructors: [],
    publicationStatus: 'draft',
    eligibleGroups: []
  });
  const [formError, setFormError] = useState('');
  const [instructorSearch, setInstructorSearch] = useState('');
  const [catalogueCourses, setCatalogueCourses] = useState([]);

  useEffect(() => {
    let isCancelled = false;
    if (courses && courses.length > 0) {
      setCatalogueCourses(courses);
    } else {
      courseService.getAll({ includeInactive: true })
        .then((res) => {
          if (isCancelled) return;
          let list = [];
          if (Array.isArray(res?.data)) list = res.data;
          else if (Array.isArray(res)) list = res;
          else if (Array.isArray(res?.courses)) list = res.courses;
          setCatalogueCourses(list);
        })
        .catch((err) => console.error('Failed to load courses catalogue in OfferingFormModal', err));
    }
    return () => {
      isCancelled = true;
    };
  }, [courses]);

  const allCatalogueCourses = (catalogueCourses && catalogueCourses.length > 0) ? catalogueCourses : (courses || []);

  const selectedTermId = formData.termId || formData.term || currentTermId;
  const resolvedTerm = (terms || []).find(t => String(t._id || t.id) === String(selectedTermId)) || resolvedCurrentTerm;

  // Re-sync form data ONLY when modal/panel is opened or editing record changes.
  useEffect(() => {
    if (isOpen) {
      setFormError('');
      if (initialData && (initialData._id || initialData.id)) {
        const courseId = initialData.course?._id || initialData.course || initialData.courseId || '';
        const termId = initialData.term?._id || initialData.term || initialData.termId || currentTermId;
        const foundCourse = (courses || []).find(c => String(c._id || c.id) === String(courseId))
          || (typeof initialData.course === 'object' ? initialData.course : null);
        const rawGroups = (initialData.eligibleGroups && initialData.eligibleGroups.length > 0)
          ? initialData.eligibleGroups
          : deriveEligibleGroupsFromCourse(foundCourse);
        const instructors = Array.isArray(initialData.instructors)
          ? initialData.instructors
          : (initialData.instructors ? [initialData.instructors] : []);

        setFormData({
          ...initialData,
          course: courseId,
          courseId: courseId,
          term: termId,
          termId: termId,
          instructors: instructors,
          publicationStatus: initialData.publicationStatus || 'draft',
          eligibleGroups: rawGroups.length > 0 ? rawGroups : deriveEligibleGroupsFromCourse(foundCourse)
        });
      } else {
        const presetCourseId = initialData?.course?._id || initialData?.course || initialData?.courseId || '';
        const foundCourse = (courses || []).find(c => String(c._id || c.id) === String(presetCourseId));
        const autoGroups = foundCourse ? deriveEligibleGroupsFromCourse(foundCourse) : [];

        setFormData({
          course: presetCourseId,
          courseId: presetCourseId,
          term: currentTermId,
          termId: currentTermId,
          instructors: [],
          publicationStatus: 'draft',
          eligibleGroups: autoGroups
        });
      }
    }
  }, [isOpen, initialData?._id, initialData?.id, currentTermId, courses]);

  // Live conflict detection: check if course is already offered in selected term (only in create mode)
  useEffect(() => {
    let isCancelled = false;
    const checkDuplicate = async () => {
      const activeTermId = formData.termId || formData.term || currentTermId;
      const activeCourseId = formData.courseId || formData.course;
      if (!activeTermId || !activeCourseId || isEditing) {
        setExistingOffering(null);
        return;
      }
      try {
        setCheckingExisting(true);
        const termOfferings = await offeringService.getByTerm(activeTermId);
        if (isCancelled) return;
        const list = Array.isArray(termOfferings) ? termOfferings : (termOfferings?.data || []);
        const match = list.find((o) => {
          const cId = o.course?._id || o.courseId || o.course;
          return String(cId) === String(activeCourseId);
        });
        setExistingOffering(match || null);
      } catch (err) {
        console.error('Failed to check existing offering', err);
      } finally {
        if (!isCancelled) setCheckingExisting(false);
      }
    };
    checkDuplicate();
    return () => {
      isCancelled = true;
    };
  }, [formData.termId, formData.term, currentTermId, formData.courseId, formData.course, isEditing]);

  const selectedCourseId = formData.courseId || formData.course || '';
  const selectedCourse = (allCatalogueCourses || []).find(c => String(c._id || c.id) === String(selectedCourseId))
    || (typeof initialData?.course === 'object' ? initialData.course : null);

  const handleCourseSelect = (courseId) => {
    setFormError('');
    const foundCourse = (allCatalogueCourses || []).find((course) => String(course._id || course.id) === String(courseId));
    setFormData((previous) => ({
      ...previous,
      course: courseId,
      courseId,
      eligibleGroups: deriveEligibleGroupsFromCourse(foundCourse),
    }));
  };

  const handleTermChange = (newTermId) => {
    setFormError('');
    setFormData((prev) => ({
      ...prev,
      term: newTermId,
      termId: newTermId
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const errors = [];
    const termId = formData.termId || formData.term || currentTermId;
    const courseId = formData.courseId || formData.course;
    const groupsToSend = (formData.eligibleGroups && formData.eligibleGroups.length > 0)
      ? formData.eligibleGroups
      : deriveEligibleGroupsFromCourse(selectedCourse);

    if (!termId) {
      errors.push('Academic Term is required: Please select the academic term in which this course will be offered.');
    }

    if (!courseId) {
      errors.push(`Course is required: Please select a course from the catalogue to offer in ${resolvedTerm?.name || 'the selected term'}.`);
    } else if (!isEditing && existingOffering) {
      const codeLabel = selectedCourse?.courseCode
        ? `${selectedCourse.courseCode}${selectedCourse.courseName ? ` (${selectedCourse.courseName})` : ''}`
        : 'This course';
      errors.push(
        `Duplicate Course Offering: ${codeLabel} is already offered in ${resolvedTerm?.name || 'the selected term'}. Each course can only be offered once per academic term.`
      );
    }

    if (!formData.instructors || formData.instructors.length === 0) {
      errors.push(
        `Instructor assignment is required: Please select at least one instructor to assign to ${selectedCourse?.courseCode || 'this course offering'}.`
      );
    }

    if (courseId && (!groupsToSend || groupsToSend.length === 0)) {
      errors.push('Eligible student groups required: Please ensure at least one target major (CS, DMET) and semester (1–10) is specified for this offering.');
    }

    if (errors.length > 0) {
      setFormError(errors.length === 1 ? errors[0] : `• ${errors.join('\n• ')}`);
      return;
    }

    const payload = {
      ...formData,
      courseId,
      course: courseId,
      termId,
      term: termId,
      eligibleGroups: groupsToSend.map(g => ({
        major: String(g.major || 'CS').toUpperCase(),
        semester: Number(g.semester) || 1
      }))
    };

    Promise.resolve(onSubmit(payload)).catch((error) => {
      setFormError(error.message || 'Could not save this course offering. Please verify the selected course, term, and instructors and try again.');
    });
  };

  if (!isOpen) return null;

  const stripTitle = (name) => String(name || '').replace(/^(dr|prof|eng|ms|mr|mrs)\.?\s+/i, '').trim().toLowerCase();
  const selectedInstructors = formData.instructors || [];
  // Administrators and coordinators never teach: they are not offered, unless the offering already has them.
  const allInstructors = Array.from(new Set([
    ...instructorsList,
    ...DEFAULT_INSTRUCTORS,
    ...selectedInstructors,
  ]))
    .filter(Boolean)
    .filter((name) => selectedInstructors.includes(name) || !excludedInstructorNames.includes(stripTitle(name)));

  const filteredInstructors = allInstructors.filter((opt) =>
    opt.toLowerCase().includes(instructorSearch.toLowerCase().trim())
  );

  const formContent = (
    <form className="admin-courses__form" onSubmit={handleSubmit} noValidate>
      <div
        className="admin-courses__form-grid offering-form-modal__div-2"
        
      >
        <div className="admin-courses__field">
          <span id="offering-term-label">Academic Term</span>
          <Dropdown
            id="offering-term-select"
            ariaLabel="Academic Term"
            options={[
              ...terms.map((t) => ({
                value: String(t._id || t.id),
                label: `${t.name}${t.status === 'ACTIVE' ? ' (Active)' : t.status === 'UPCOMING' ? ' (Upcoming)' : ''}`,
              })),
              ...(isEditing && typeof initialData?.term === 'object' && initialData.term?._id && !terms.some((t) => String(t._id || t.id) === String(initialData.term._id))
                ? [{ value: String(initialData.term._id), label: initialData.term.name }]
                : []),
            ]}
            value={String(formData.termId || formData.term || currentTermId || '')}
            onChange={handleTermChange}
            disabled={isEditing}
          />
        </div>

        <div className="admin-courses__field">
          <span id="offering-course-label">Course</span>
          {isEditing ? (
            <input
              type="text"
              id="offering-course-display"
              value={selectedCourse ? `${selectedCourse.courseCode || selectedCourse.code || ''} — ${selectedCourse.courseName || selectedCourse.name || ''}` : 'Loading course…'}
              disabled
              readOnly
              className="offering-form-modal__input-1"
            />
          ) : (
            <CourseSingleSelect
              options={allCatalogueCourses}
              selectedCourse={selectedCourse}
              onChange={handleCourseSelect}
            />
          )}
        </div>
      </div>

      {!isEditing && existingOffering && (
        <div className="admin-courses__notice is-error offering-form-modal__div-3"  role="alert">
          <div>
            <strong>Notice:</strong> {selectedCourse?.courseCode || 'This course'} is already offered in {resolvedTerm?.name || 'this term'}. Duplicate offerings are not allowed.
          </div>
          <button
            type="button"
            className="btn btn--primary admin-courses__small-button offering-form-modal__button-1"
            
            onClick={() => {
              if (onClose) onClose();
              navigate(`/admin/offerings/${existingOffering._id || existingOffering.id}`);
            }}
          >
            View Existing Offering
          </button>
        </div>
      )}

      <section className="admin-courses__section admin-courses__prerequisites-section offering-form-modal__section-1">
        <span className="offering-form-modal__label" id="offering-instructors-label">Instructor(s)</span>

        <div className="admin-courses__prereq-search-row">
          <input
            type="search"
            className="admin-courses__prerequisite-search"
            value={instructorSearch}
            onChange={(e) => setInstructorSearch(e.target.value)}
            placeholder="Search instructors by name…"
            aria-label="Search instructors"
          />
          {instructorSearch && (
            <button
              type="button"
              className="admin-courses__search-clear"
              onClick={() => setInstructorSearch('')}
              aria-label="Clear search"
              title="Clear search"
            >
              ×
            </button>
          )}
        </div>

        {(formData.instructors || []).length > 0 && (
          <div className="active-filters offering-form-modal__chips" aria-label="Selected instructors">
            {(formData.instructors || []).map((inst) => (
              <span key={inst} className="active-filters__chip">
                {inst}
                <button
                  type="button"
                  aria-label={`Remove ${inst}`}
                  onClick={() => {
                    setFormError('');
                    setFormData((prev) => ({
                      ...prev,
                      instructors: (prev.instructors || []).filter((name) => name !== inst),
                    }));
                  }}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}

        <div className="admin-courses__prereq-table">
          {filteredInstructors.map((inst) => {
            const isSelected = (formData.instructors || []).includes(inst);
            return (
              <label
                key={inst}
                className={`admin-courses__prereq-row${isSelected ? ' is-selected' : ''}`}
              >
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => {
                    setFormError('');
                    setFormData((prev) => {
                      const cur = prev.instructors || [];
                      const updated = cur.includes(inst)
                        ? cur.filter((i) => i !== inst)
                        : [...cur, inst];
                      return { ...prev, instructors: updated };
                    });
                  }}
                />
                <span className="admin-courses__prereq-cell-name">{inst}</span>
              </label>
            );
          })}
          {filteredInstructors.length === 0 && (
            <div className="admin-courses__prereq-empty">
              {instructorSearch.trim() ? (
                <div className="offering-form-modal__div-4">
                  <span>No matching instructors found.</span>
                  <button
                    type="button"
                    className="btn btn--primary admin-courses__small-button"
                    onClick={() => {
                      const trimmed = instructorSearch.trim();
                      if (trimmed && !formData.instructors?.includes(trimmed)) {
                        setFormError('');
                        setFormData((prev) => ({
                          ...prev,
                          instructors: [...(prev.instructors || []), trimmed]
                        }));
                        setInstructorSearch('');
                      }
                    }}
                  >
                    + Add &quot;{instructorSearch.trim()}&quot; as instructor
                  </button>
                </div>
              ) : (
                'No instructors available.'
              )}
            </div>
          )}
        </div>
      </section>

      {formError && (
        <div className="admin-courses__form-error offering-form-modal__div-5" role="alert">
          {formError}
        </div>
      )}

      <div className="admin-courses__modal-actions">
        <button
          type="button"
          className="btn btn--secondary admin-courses__secondary"
          onClick={onClose}
        >
          Cancel
        </button>
        <button
          type="submit"
          className="btn btn--accent admin-courses__submit"
          disabled={checkingExisting}
        >
          {isEditing ? 'Save Changes' : 'Create Offering'}
        </button>
      </div>
    </form>
  );

  if (presentation === 'page') {
    return isOpen ? (
      <section className="admin-courses__create-page-card" aria-label={isEditing ? 'Edit course offering details' : 'New course offering details'}>
        {formContent}
      </section>
    ) : null;
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? 'Edit Course Offering' : 'Create Course Offering'}
      className="admin-offerings__form-modal"
    >
      {formContent}
    </Modal>
  );
}
