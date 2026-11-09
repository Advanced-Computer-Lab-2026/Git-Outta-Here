import React, { useState, useEffect, useRef } from 'react';
import Button from '../../components/common/Button/Button';
import Modal from '../../components/common/Modal/Modal';

// Default list of staff/instructors in the system
const DEFAULT_INSTRUCTORS = [
  'Dr. Ahmed Hassan',
  'Dr. Laila Mostafa',
  'Dr. Ahmed',
  'Dr. Sara',
  'Dr. Mohamed',
  'Dr. Khaled',
  'Prof. Albus Dumbledore',
  'Prof. Minerva McGonagall',
  'Prof. Severus Snape',
  'Dr. Mina Abdelmassih',
  'Dr. Mariam Fahmy',
  'Dr. Kirollos Emad',
  'Dr. Youssef El-Sherbiny',
  'Dr. Nourhan Ahmed'
];

// Styles for select fields: default vs selected
const baseSelectStyle = {
  padding: '0.55rem',
  borderRadius: '6px',
  border: '1px solid #cbd5e1',
  outline: 'none',
  fontSize: '0.9rem',
  width: '100%',
  boxSizing: 'border-box',
  backgroundColor: '#ffffff',
  color: '#1e293b',
  transition: 'border-color 0.2s, background-color 0.2s, box-shadow 0.2s',
  cursor: 'pointer',
};

/**
 * Multi-Select Dropdown Component for Instructors
 */
function InstructorMultiSelect({
  selectedInstructors = [],
  onChange,
  availableOptions = []
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const dropdownRef = useRef(null);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const allOptions = Array.from(new Set([
    ...availableOptions,
    ...DEFAULT_INSTRUCTORS,
    ...selectedInstructors
  ])).filter(Boolean);

  const filteredOptions = allOptions.filter(opt =>
    opt.toLowerCase().includes(searchTerm.toLowerCase().trim())
  );

  const toggleOption = (instructor) => {
    if (selectedInstructors.includes(instructor)) {
      onChange(selectedInstructors.filter(item => item !== instructor));
    } else {
      onChange([...selectedInstructors, instructor]);
    }
  };

  const removeInstructor = (instructor, e) => {
    e.stopPropagation();
    onChange(selectedInstructors.filter(item => item !== instructor));
  };

  const handleAddNew = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const trimmed = searchTerm.trim();
    if (trimmed && !selectedInstructors.includes(trimmed)) {
      onChange([...selectedInstructors, trimmed]);
      setSearchTerm('');
    }
  };

  const hasSelection = selectedInstructors.length > 0;

  return (
    <div className="admin-offerings__instructor-select" ref={dropdownRef}>
      <div
        className={`admin-offerings__dropdown-trigger admin-offerings__instructor-trigger${isOpen ? ' is-open' : ''}`}
        role="button"
        tabIndex={0}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            setIsOpen((open) => !open);
          }
        }}
      >
        {hasSelection ? (
          selectedInstructors.map((inst, index) => (
            <span
              key={index}
              className="admin-offerings__instructor-chip"
            >
              {inst}
              <button
                type="button"
                className="admin-offerings__instructor-chip-remove"
                onClick={(e) => removeInstructor(inst, e)}
                onKeyDown={(event) => event.stopPropagation()}
                aria-label={`Remove ${inst}`}
              >
                ×
              </button>
            </span>
          ))
        ) : (
          null
        )}
        {!hasSelection && <span className="admin-offerings__dropdown-placeholder">Select one or more instructors</span>}
      </div>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="admin-offerings__instructor-menu">
          {/* Search Bar inside Dropdown */}
          <div className="admin-offerings__dropdown-search">
            <input
              type="text"
              placeholder="Search or enter instructor name..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  handleAddNew(e);
                }
              }}
            />
          </div>

          {/* Options List */}
          <div className="admin-offerings__instructor-options">
            {filteredOptions.length > 0 ? (
              filteredOptions.map((option, idx) => {
                const isSelected = selectedInstructors.includes(option);
                return (
                  <div
                    key={idx}
                    className={`admin-offerings__instructor-option${isSelected ? ' is-selected' : ''}`}
                    onClick={() => toggleOption(option)}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => {}} // Handled by div onClick
                    />
                    <span>{option}</span>
                  </div>
                );
              })
            ) : (
              <div className="admin-offerings__dropdown-empty">
                No matching instructors.
              </div>
            )}
          </div>

          {/* Add New Custom Option Button if user types something not in list */}
          {searchTerm.trim() && !allOptions.includes(searchTerm.trim()) && (
            <div
              className="admin-offerings__instructor-add"
              onClick={handleAddNew}
            >
              + Add &quot;{searchTerm.trim()}&quot; as instructor
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function CourseSingleSelect({ options, selectedCourse, onChange, disabled }) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const dropdownRef = useRef(null);
  const filteredOptions = options.filter((course) => {
    const query = searchTerm.trim().toLowerCase();
    return !query
      || `${course.courseCode || course.code || ''} ${course.courseName || course.name || ''}`
        .toLowerCase()
        .includes(query);
  });

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="admin-offerings__course-select" ref={dropdownRef}>
      <button
        type="button"
        className="admin-offerings__dropdown-trigger"
        aria-expanded={isOpen}
        disabled={disabled}
        onClick={() => setIsOpen((open) => !open)}
      >
        <span>
          {selectedCourse
            ? `${selectedCourse.courseCode || selectedCourse.code || ''} — ${selectedCourse.courseName || selectedCourse.name || ''}`
            : 'Select a course'}
        </span>
      </button>
      {isOpen && (
        <div className="admin-offerings__course-select-menu">
          <input
            type="search"
            aria-label="Search courses"
            placeholder="Search courses"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
          />
          {selectedCourse && (
            <button
              type="button"
              className="admin-offerings__course-select-clear"
              onClick={() => {
                onChange('');
                setIsOpen(false);
                setSearchTerm('');
              }}
            >
              Clear selection
            </button>
          )}
          <div className="admin-offerings__course-select-options">
            {filteredOptions.map((course) => {
              const id = course._id || course.id;
              const code = course.courseCode || course.code;
              const name = course.courseName || course.name;
              const semesters = (course.recommendedSemester || []).map((semester) => `Semester ${semester}`).join(', ');
              return (
                <button
                  type="button"
                  key={id}
                  className={String(id) === String(selectedCourse?._id || selectedCourse?.id) ? 'is-selected' : ''}
                  onClick={() => {
                    onChange(id);
                    setIsOpen(false);
                    setSearchTerm('');
                  }}
                >
                  <strong>{code ? `${code} — ` : ''}{name}</strong>
                  {semesters && <span>{semesters}</span>}
                </button>
              );
            })}
            {filteredOptions.length === 0 && <p>No courses available.</p>}
          </div>
        </div>
      )}
    </div>
  );
}

export function deriveEligibleGroupsFromCourse(course) {
  if (!course) return [];
  const rawMajor = String(course.major || 'BOTH').toUpperCase();
  const majors = rawMajor === 'CS' ? ['CS']
               : rawMajor === 'DMET' ? ['DMET']
               : ['CS', 'DMET']; // 'BOTH' or default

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
  instructorsList = []
}) {
  const resolvedCurrentTerm = currentTerm
    || (initialData?.term && typeof initialData.term === 'object' ? initialData.term : null)
    || (terms || []).find(t => String(t._id || t.id) === String(initialData?.termId || initialData?.term))
    || (terms || []).find(t => t.status === 'ACTIVE' || t.isCurrent)
    || (terms || [])[0]
    || null;

  const currentTermId = resolvedCurrentTerm?._id || resolvedCurrentTerm?.id || initialData?.termId || initialData?.term || '';
  const termName = String(resolvedCurrentTerm?.name || '').trim();
  const isWinter = /winter/i.test(termName);
  const isSpring = /spring/i.test(termName);
  const allowedSemesters = isWinter
    ? [1, 3, 5, 7, 9]
    : isSpring
      ? [2, 4, 6, 8, 10]
      : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  const [selectedSemesters, setSelectedSemesters] = useState([]);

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

  // Re-sync form data ONLY when modal/panel is opened or editing record changes.
  // Never re-sync on regular typing/selection renders!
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

        setSelectedSemesters([...new Set(rawGroups.map((group) => Number(group.semester)).filter(Number.isInteger))]);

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
        setSelectedSemesters([]);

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
  }, [isOpen, initialData?._id, initialData?.id, currentTermId]);

  const handleGroupChange = (index, field, value) => {
    setFormData(prev => {
      const newGroups = [...(prev.eligibleGroups || [])];
      if (!newGroups[index]) {
        newGroups[index] = { major: 'CS', semester: 1 };
      }
      newGroups[index] = {
        ...newGroups[index],
        [field]: field === 'semester' ? Number(value) : value
      };
      return { ...prev, eligibleGroups: newGroups };
    });
  };

  const addGroup = () => {
    setFormData(prev => ({
      ...prev,
      eligibleGroups: [...(prev.eligibleGroups || []), { major: 'CS', semester: 1 }]
    }));
  };

  const removeGroup = (index) => {
    setFormData(prev => {
      const filtered = (prev.eligibleGroups || []).filter((_, i) => i !== index);
      return {
        ...prev,
        eligibleGroups: filtered
      };
    });
  };

  const resetToCourseDefaults = () => {
    const selectedId = formData.courseId || formData.course;
    const foundCourse = (courses || []).find(c => String(c._id || c.id) === String(selectedId))
      || (typeof initialData?.course === 'object' ? initialData.course : null);
    if (foundCourse) {
      setFormData(prev => ({
        ...prev,
        eligibleGroups: deriveEligibleGroupsFromCourse(foundCourse)
      }));
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!formData.course && !formData.courseId) {
      setFormError('Select a course before saving this offering.');
      return;
    }
    const termId = formData.termId || formData.term || currentTermId;
    if (!termId) {
      setFormError('No active academic term found.');
      return;
    }
    if (!formData.instructors || formData.instructors.length === 0) {
      setFormError('Select at least one instructor before saving this offering.');
      return;
    }
    const courseId = formData.courseId || formData.course;
    const selectedCourse = (courses || []).find(c => String(c._id || c.id) === String(courseId))
      || (typeof initialData?.course === 'object' ? initialData.course : null);

    const groupsToSend = (formData.eligibleGroups && formData.eligibleGroups.length > 0)
      ? formData.eligibleGroups
      : deriveEligibleGroupsFromCourse(selectedCourse);

    if (!groupsToSend || groupsToSend.length === 0) {
      setFormError('At least one eligible major/semester group is required.');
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
      setFormError(error.message || 'Could not save this course offering. Please try again.');
    });
  };

  if (!isOpen) return null;

  const selectedCourseId = formData.courseId || formData.course || '';

  const isEditing = Boolean(initialData._id || initialData.id);
  const selectedCourse = (courses || []).find(c => String(c._id || c.id) === String(selectedCourseId))
    || (typeof initialData?.course === 'object' ? initialData.course : null);

  const applicableCourses = (courses || []).filter((c) => {
    const recSems = Array.isArray(c.recommendedSemester) ? c.recommendedSemester.map(Number) : [];
    if (selectedSemesters.length > 0) {
      return selectedSemesters.some((semester) => recSems.includes(semester));
    }
    // If no specific semester is clicked, show courses matching any allowed semester for this term
    return recSems.some(s => allowedSemesters.includes(s));
  });

  const handleCourseSelect = (courseId) => {
    setFormError('');
    const foundCourse = (courses || []).find((course) => String(course._id || course.id) === String(courseId));
    setFormData((previous) => ({
      ...previous,
      course: courseId,
      courseId,
      eligibleGroups: deriveEligibleGroupsFromCourse(foundCourse),
    }));
  };

  const content = (
      <form className="admin-offerings__form" onSubmit={handleSubmit} noValidate>

          <div className="admin-offerings__form-grid">
            <div className="admin-offerings__semester-filter">
              <label id="offering-semesters-label">Select Semester(s)</label>
              <details
                id="offering-semesters"
                className="admin-offerings__semester-dropdown"
                aria-labelledby="offering-semesters-label"
              >
                <summary>
                  {selectedSemesters.length > 0
                    ? selectedSemesters.join(', ')
                    : 'Select semesters'}
                </summary>
                <div className="admin-offerings__semester-options">
                  {allowedSemesters.map((semester) => (
                    <label key={semester}>
                      <input
                        type="checkbox"
                        checked={selectedSemesters.includes(semester)}
                        onChange={(event) => {
                          const nextSemesters = event.target.checked
                            ? [...selectedSemesters, semester].sort((a, b) => a - b)
                            : selectedSemesters.filter((selected) => selected !== semester);
                          setSelectedSemesters(nextSemesters);
                          if (selectedCourseId) {
                            const course = (courses || []).find((item) => String(item._id || item.id) === String(selectedCourseId));
                            const courseSemesters = (course?.recommendedSemester || []).map(Number);
                            if (nextSemesters.length > 0 && !nextSemesters.some((selected) => courseSemesters.includes(selected))) {
                              setFormData((previous) => ({ ...previous, course: '', courseId: '', eligibleGroups: [] }));
                            }
                          }
                        }}
                      />
                      <span>{semester}</span>
                    </label>
                  ))}
                </div>
              </details>
            </div>
            <div>
              <label>Course</label>
              <CourseSingleSelect
                options={applicableCourses}
                selectedCourse={selectedCourse}
                onChange={handleCourseSelect}
                disabled={isEditing}
              />
            </div>
            <div>
              <label>Publication Status</label>
              <div className="admin-offerings__publication-toggle" role="group" aria-label="Publication status">
                {['draft', 'published'].map((status) => (
                  <button
                    type="button"
                    key={status}
                    className={formData.publicationStatus === status ? 'is-active' : ''}
                    aria-pressed={formData.publicationStatus === status}
                    onClick={() => setFormData((previous) => ({ ...previous, publicationStatus: status }))}
                  >
                    {status === 'draft' ? 'Draft' : 'Published'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Instructor Component — Multi-Select Dropdown */}
          <div className="admin-offerings__form-wide">
            <label>Instructors</label>
            <InstructorMultiSelect
              selectedInstructors={formData.instructors || []}
              onChange={(newList) => {
                setFormError('');
                setFormData(prev => ({ ...prev, instructors: newList }));
              }}
              availableOptions={instructorsList}
            />
            {formData.instructors && formData.instructors.length > 0 && (
              <span className="admin-offerings__selection-note">
                ✓ {formData.instructors.length} instructor{formData.instructors.length > 1 ? 's' : ''} selected
              </span>
            )}
          </div>

          {/* Eligible Groups (Auto-detected from Course Info) */}
          <div className="admin-offerings__form-wide">
            <label>Eligible Groups (Major &amp; Semester)</label>

            {selectedCourse ? (
              <div className="admin-offerings__auto-groups-container">
                <div className="admin-offerings__auto-groups-banner">
                  <div className="admin-offerings__auto-groups-info">
                    <div className="admin-offerings__auto-groups-details">
                      <strong>{selectedCourse.courseCode}</strong> · {selectedCourse.major || 'BOTH'} · {(selectedCourse.recommendedSemester || []).map((semester) => `Semester ${semester}`).join(', ') || 'Semester 1'}
                    </div>
                  </div>
                </div>

                {formData.eligibleGroups && formData.eligibleGroups.length > 0 ? (
                  <div className="admin-offerings__auto-groups-list">
                    {formData.eligibleGroups.map((group, idx) => (
                      <div key={idx} className="admin-offerings__eligible-row">
                        {/* Major Dropdown */}
                        <select
                          value={group.major || 'CS'}
                          onChange={(e) => handleGroupChange(idx, 'major', e.target.value)}
                          required
                          className="admin-offerings__eligible-major"
                          style={{ ...baseSelectStyle }}
                        >
                          <option value="CS">CS (Computer Science)</option>
                          <option value="DMET">DMET (Digital Media Engineering)</option>
                          <option value="BOTH">BOTH (CS &amp; DMET)</option>
                        </select>

                        {/* Semester Dropdown */}
                        <select
                          value={group.semester || 1}
                          onChange={(e) => handleGroupChange(idx, 'semester', e.target.value)}
                          required
                          className="admin-offerings__eligible-semester"
                          style={{ ...baseSelectStyle }}
                        >
                          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(s => (
                            <option key={s} value={s}>Semester {s}</option>
                          ))}
                        </select>

                        {formData.eligibleGroups.length > 1 ? (
                          <button
                            className="admin-offerings__group-remove"
                            type="button"
                            onClick={() => removeGroup(idx)}
                            aria-label={`Remove eligible group ${idx + 1}`}
                            title="Remove group"
                          >
                            ×
                          </button>
                        ) : (
                          <span className="admin-offerings__group-remove-placeholder" aria-hidden="true" />
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="admin-offerings__auto-groups-empty">
                    No eligible groups currently assigned. Click &ldquo;Reset to Course Defaults&rdquo; or &ldquo;+ Add Group&rdquo;.
                  </div>
                )}

                <div className="admin-offerings__auto-groups-actions">
                  <button
                    type="button"
                    onClick={resetToCourseDefaults}
                    className="admin-offerings__auto-groups-reset-btn"
                  >
                    ↺ Reset to Course Defaults
                  </button>
                  <button
                    type="button"
                    onClick={addGroup}
                    className="admin-offerings__auto-groups-add-btn"
                  >
                    + Add Group
                  </button>
                </div>
              </div>
            ) : (
              <div className="admin-offerings__auto-groups-hint">
                <span className="admin-offerings__auto-groups-hint-icon">ℹ</span>
                <span>Select a course above to automatically determine eligible student groups based on the course&rsquo;s major and recommended semesters.</span>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          {formError && <div className="admin-offerings__form-error" role="alert">{formError}</div>}
          <div className="admin-offerings__form-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem', paddingTop: '0.75rem', borderTop: '1px solid #f1f5f9' }}>
            <Button variant="secondary" type="button" onClick={onClose}>Cancel</Button>
            <button
              type="submit"
              style={{
                padding: '0.6rem 1.2rem',
                borderRadius: '6px',
                border: 'none',
                background: '#FFCB05',
                color: '#000000',
                fontWeight: 600,
                cursor: 'pointer',
                boxShadow: '0 2px 4px rgba(251, 191, 36, 0.4)'
              }}
            >
              {isEditing ? 'Save Changes' : 'Create Offering'}
            </button>
          </div>
        </form>
  );

  if (presentation === 'page') {
    return isOpen ? (
      <section className="admin-offerings__create-card">
        {content}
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
      {content}
    </Modal>
  );
}
