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

const selectedSelectStyle = {
  ...baseSelectStyle,
  borderColor: '#d6bd4c',
  backgroundColor: '#fcf9ec',
  boxShadow: '0 0 0 2px rgba(244,231,161,0.35)',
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
    <div ref={dropdownRef} style={{ position: 'relative', width: '100%' }}>
      {/* Trigger Box */}
      <div
        onClick={() => setIsOpen(prev => !prev)}
        style={{
          ...(hasSelection ? selectedSelectStyle : baseSelectStyle),
          minHeight: '42px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '0.35rem',
          cursor: 'pointer',
          padding: '0.35rem 0.5rem',
          userSelect: 'none',
        }}
      >
        {hasSelection ? (
          selectedInstructors.map((inst, index) => (
            <span
              key={index}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.25rem',
                background: '#f9f1c8',
                color: '#5e5223',
                fontSize: '0.8rem',
                fontWeight: 600,
                padding: '0.2rem 0.5rem',
                borderRadius: '4px',
                border: '1px solid #e5ce63',
              }}
            >
              {inst}
              <button
                type="button"
                onClick={(e) => removeInstructor(inst, e)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#5e5223',
                  fontSize: '0.9rem',
                  lineHeight: 1,
                  cursor: 'pointer',
                  padding: 0,
                  marginLeft: '0.15rem',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                ×
              </button>
            </span>
          ))
        ) : (
          <span style={{ color: '#94a3b8', fontSize: '0.9rem' }}>
            Select one or more instructors...
          </span>
        )}

        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', paddingLeft: '0.5rem' }}>
          <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
            {isOpen ? '▲' : '▼'}
          </span>
        </div>
      </div>

      {/* Dropdown Menu */}
      {isOpen && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 4px)',
            left: 0,
            right: 0,
            zIndex: 50,
            background: '#ffffff',
            border: '1px solid #cbd5e1',
            borderRadius: '8px',
            boxShadow: '0 10px 25px rgba(0,0,0,0.12)',
            maxHeight: '260px',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          {/* Search Bar inside Dropdown */}
          <div style={{ padding: '0.5rem', borderBottom: '1px solid #f1f5f9', background: '#f8fafc' }}>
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
              style={{
                width: '100%',
                padding: '0.4rem 0.6rem',
                borderRadius: '4px',
                border: '1px solid #cbd5e1',
                fontSize: '0.85rem',
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
          </div>

          {/* Options List */}
          <div style={{ overflowY: 'auto', maxHeight: '180px', padding: '0.25rem 0' }}>
            {filteredOptions.length > 0 ? (
              filteredOptions.map((option, idx) => {
                const isSelected = selectedInstructors.includes(option);
                return (
                  <div
                    key={idx}
                    onClick={() => toggleOption(option)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      padding: '0.45rem 0.75rem',
                      fontSize: '0.875rem',
                      cursor: 'pointer',
                      background: isSelected ? '#fcf9ec' : 'transparent',
                      color: isSelected ? '#5e5223' : '#292929',
                      transition: 'background-color 0.15s',
                    }}
                    onMouseEnter={(e) => {
                      if (!isSelected) e.currentTarget.style.backgroundColor = '#f1f5f9';
                    }}
                    onMouseLeave={(e) => {
                      if (!isSelected) e.currentTarget.style.backgroundColor = 'transparent';
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => {}} // Handled by div onClick
                      style={{ cursor: 'pointer', accentColor: '#c5ad43' }}
                    />
                    <span style={{ fontWeight: isSelected ? 600 : 400 }}>{option}</span>
                  </div>
                );
              })
            ) : (
              <div style={{ padding: '0.75rem', textAlign: 'center', color: '#64748b', fontSize: '0.85rem' }}>
                No matching instructors.
              </div>
            )}
          </div>

          {/* Add New Custom Option Button if user types something not in list */}
          {searchTerm.trim() && !allOptions.includes(searchTerm.trim()) && (
            <div
              onClick={handleAddNew}
              style={{
                padding: '0.5rem 0.75rem',
                borderTop: '1px solid #f1f5f9',
                background: '#f8fafc',
                fontSize: '0.85rem',
                color: '#D97706',
                cursor: 'pointer',
                fontWeight: 600,
              }}
            >
              + Add &quot;{searchTerm.trim()}&quot; as instructor
            </div>
          )}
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

  const [selectedSemester, setSelectedSemester] = useState(null);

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

        if (rawGroups.length > 0 && rawGroups[0].semester) {
          setSelectedSemester(rawGroups[0].semester);
        } else {
          setSelectedSemester(null);
        }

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
        setSelectedSemester(null);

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

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormError('');
    if (name === 'course' || name === 'courseId') {
      const selectedId = value;
      const foundCourse = (courses || []).find(c => String(c._id || c.id) === String(selectedId));
      const autoGroups = deriveEligibleGroupsFromCourse(foundCourse);
      setFormData(prev => ({
        ...prev,
        course: selectedId,
        courseId: selectedId,
        eligibleGroups: autoGroups
      }));
      return;
    }
    setFormData(prev => ({
      ...prev,
      [name]: value,
      ...(name === 'term' ? { termId: value } : {}),
      ...(name === 'termId' ? { term: value } : {}),
    }));
  };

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
    const recSems = Array.isArray(c.recommendedSemester) ? c.recommendedSemester : [];
    if (selectedSemester) {
      return recSems.includes(Number(selectedSemester));
    }
    // If no specific semester is clicked, show courses matching any allowed semester for this term
    return recSems.some(s => allowedSemesters.includes(s));
  });

  const content = (
    <>
      <div className="admin-offerings__form-intro">
        Assign instructors, publication status, and eligible student groups for {resolvedCurrentTerm?.name || 'the current academic term'}.
      </div>
      <form className="admin-offerings__form" onSubmit={handleSubmit} noValidate>

          {/* Semester Selector and Course Selector */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', width: '100%' }}>
            {/* Semester number selector */}
            <div className="admin-offerings__semester-filter">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                <label style={{ fontSize: '0.85rem', fontWeight: 600, color: '#1e293b' }}>
                  Select Semester Number:
                  <span style={{ fontSize: '0.8rem', fontWeight: 400, color: '#64748b', marginLeft: '6px' }}>
                    ({isWinter ? 'Winter: odd semesters' : isSpring ? 'Spring: even semesters' : 'All semesters'})
                  </span>
                </label>
                {selectedSemester && (
                  <button
                    type="button"
                    onClick={() => setSelectedSemester(null)}
                    className="admin-offerings__sem-clear-btn"
                  >
                    Show all semesters
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {allowedSemesters.map((sem) => {
                  const isSelected = selectedSemester === sem;
                  return (
                    <button
                      key={sem}
                      type="button"
                      onClick={() => {
                        const newSem = isSelected ? null : sem;
                        setSelectedSemester(newSem);
                        if (newSem && selectedCourseId) {
                          const currCourse = (courses || []).find(c => String(c._id || c.id) === String(selectedCourseId));
                          if (currCourse && !(currCourse.recommendedSemester || []).includes(newSem)) {
                            setFormData(prev => ({ ...prev, course: '', courseId: '', eligibleGroups: [] }));
                          }
                        }
                      }}
                      className={`admin-offerings__sem-btn ${isSelected ? 'is-active' : ''}`}
                      aria-pressed={isSelected}
                    >
                      Semester {sem}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Course select with selection feedback */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', minWidth: 0 }}>
              <label style={{ fontSize: '0.85rem', fontWeight: 600, color: '#334155' }}>
                Course <span style={{ color: '#ef4444' }}>*</span>
                {selectedSemester && (
                  <span style={{ fontSize: '0.78rem', fontWeight: 500, color: '#0369a1', marginLeft: '6px' }}>
                    (Filtered for Semester {selectedSemester})
                  </span>
                )}
              </label>
              <select
                name="course"
                value={selectedCourseId}
                onChange={handleChange}
                required
                style={selectedCourseId ? selectedSelectStyle : baseSelectStyle}
              >
                <option value="">
                  {selectedSemester
                    ? `-- Select Course for Semester ${selectedSemester} (${applicableCourses.length} available) --`
                    : `-- Select Course (${applicableCourses.length} available) --`}
                </option>
                {applicableCourses && applicableCourses.length > 0 ? (
                  applicableCourses.map(c => {
                    const id = c._id || c.id;
                    const code = c.courseCode || c.code;
                    const name = c.courseName || c.name;
                    const sems = (c.recommendedSemester || []).join(', ');
                    return (
                      <option key={id} value={id}>
                        {code ? `${code} - ${name} (Sem ${sems})` : name}
                      </option>
                    );
                  })
                ) : (
                  <option disabled value="">No courses available for selected semester</option>
                )}
              </select>
              {selectedCourseId && (
                <span className="admin-offerings__selection-note">
                  ✓ Course selected: {selectedCourse?.courseCode} - {selectedCourse?.courseName}
                </span>
              )}
            </div>
          </div>

          {/* Instructor Component — Multi-Select Dropdown */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <label style={{ fontSize: '0.85rem', fontWeight: 600, color: '#334155' }}>
              Instructors <span style={{ color: '#ef4444' }}>*</span>
            </label>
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

          {/* Publication Status */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <label style={{ fontSize: '0.85rem', fontWeight: 600, color: '#334155' }}>Publication Status</label>
            <select
              name="publicationStatus"
              value={formData.publicationStatus || 'draft'}
              onChange={handleChange}
              style={baseSelectStyle}
            >
              <option value="draft">Draft</option>
              <option value="published">Published</option>
            </select>
          </div>

          {/* Eligible Groups (Auto-detected from Course Info) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <label style={{ fontSize: '0.85rem', fontWeight: 600, color: '#334155' }}>
              Eligible Groups (Major &amp; Semester) <span style={{ color: '#ef4444' }}>*</span>
            </label>

            {selectedCourse ? (
              <div className="admin-offerings__auto-groups-container">
                <div className="admin-offerings__auto-groups-banner">
                  <span className="admin-offerings__auto-groups-icon" aria-hidden="true">✓</span>
                  <div className="admin-offerings__auto-groups-info">
                    <strong className="admin-offerings__auto-groups-title">
                      Auto-detected from course information
                    </strong>
                    <div className="admin-offerings__auto-groups-details">
                      <strong>{selectedCourse.courseCode}</strong> &bull; Major: <strong>{selectedCourse.major || 'BOTH'}</strong> &bull; Recommended Semester(s): <strong>{(selectedCourse.recommendedSemester || []).join(', ') || '1'}</strong>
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
    </>
  );

  if (presentation === 'page') {
    return isOpen ? (
      <section className="admin-offerings__create-card">
        <header className="admin-offerings__create-card-heading">
          <h2>Create Course Offering</h2>
          <p>Set the academic term, instructor assignments, publication status, and eligible student groups.</p>
        </header>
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
