import React, { useState, useEffect, useRef } from 'react';
import Button from '../../components/common/Button/Button';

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
  borderColor: '#22c55e',
  backgroundColor: '#f0fdf4',
  boxShadow: '0 0 0 2px rgba(34,197,94,0.15)',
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
                background: '#dcfce7',
                color: '#166534',
                fontSize: '0.8rem',
                fontWeight: 600,
                padding: '0.2rem 0.5rem',
                borderRadius: '4px',
                border: '1px solid #86efac',
              }}
            >
              {inst}
              <button
                type="button"
                onClick={(e) => removeInstructor(inst, e)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#166534',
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
                      background: isSelected ? '#f0fdf4' : 'transparent',
                      color: isSelected ? '#166534' : '#1e293b',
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
                      style={{ cursor: 'pointer', accentColor: '#22c55e' }}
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

const EMPTY_DATA = {};

export default function OfferingFormPanel({
  isOpen,
  onClose,
  onSubmit,
  initialData = EMPTY_DATA,
  courses = [],
  terms = [],
  instructorsList = []
}) {
  const [formData, setFormData] = useState({
    course: '',
    courseId: '',
    term: '',
    termId: '',
    instructors: [],
    publicationStatus: 'draft',
    eligibleGroups: [{ major: 'CS', semester: 1 }]
  });

  // Re-sync form data ONLY when modal/panel is opened or editing record changes.
  // Never re-sync on regular typing/selection renders!
  useEffect(() => {
    if (isOpen) {
      if (initialData && (initialData._id || initialData.id)) {
        const rawGroups = initialData.eligibleGroups || [];
        const courseId = initialData.course?._id || initialData.course || initialData.courseId || '';
        const termId = initialData.term?._id || initialData.term || initialData.termId || '';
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
          eligibleGroups: rawGroups.length > 0 ? rawGroups : [{ major: 'CS', semester: 1 }]
        });
      } else {
        setFormData({
          course: '',
          courseId: '',
          term: '',
          termId: '',
          instructors: [],
          publicationStatus: 'draft',
          eligibleGroups: [{ major: 'CS', semester: 1 }]
        });
      }
    }
  }, [isOpen, initialData?._id, initialData?.id]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value,
      ...(name === 'course' ? { courseId: value } : {}),
      ...(name === 'courseId' ? { course: value } : {}),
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
        eligibleGroups: filtered.length > 0 ? filtered : [{ major: 'CS', semester: 1 }]
      };
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!formData.instructors || formData.instructors.length === 0) {
      alert('Please select at least one instructor.');
      return;
    }
    const courseId = formData.courseId || formData.course;
    const termId = formData.termId || formData.term;
    const payload = {
      ...formData,
      courseId,
      course: courseId,
      termId,
      term: termId,
      eligibleGroups: (formData.eligibleGroups || []).map(g => ({
        major: g.major || 'CS',
        semester: Number(g.semester) || 1
      }))
    };
    onSubmit(payload);
  };

  if (!isOpen) return null;

  const selectedCourseId = formData.courseId || formData.course || '';
  const selectedTermId = formData.termId || formData.term || '';

  return (
    <div style={{
      border: '1px solid #e2e8f0',
      borderRadius: '12px',
      background: '#ffffff',
      boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
      overflow: 'hidden',
    }}>
      {/* Panel header with title and × close button */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '1rem 1.25rem',
        borderBottom: '1px solid #e2e8f0',
        background: '#f8fafc',
      }}>
        <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 600, color: '#0f172a' }}>
          {initialData._id || initialData.id ? 'Edit Course Offering' : 'Create Course Offering'}
        </h3>
        <button
          onClick={onClose}
          type="button"
          aria-label="Close panel"
          style={{
            background: 'none',
            border: '1px solid #e2e8f0',
            borderRadius: '6px',
            width: '32px',
            height: '32px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '1.15rem',
            cursor: 'pointer',
            color: '#64748b',
            lineHeight: 1,
            transition: 'background 0.15s, color 0.15s',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = '#fee2e2'; e.currentTarget.style.color = '#dc2626'; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = 'none'; e.currentTarget.style.color = '#64748b'; }}
        >
          ×
        </button>
      </div>

      {/* Form body */}
      <div style={{ padding: '1.25rem' }}>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>

          {/* Course + Academic Term — two-column grid, both contained */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '1rem',
            width: '100%',
            boxSizing: 'border-box',
          }}>
            {/* Course select with selection feedback */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', minWidth: 0 }}>
              <label style={{ fontSize: '0.85rem', fontWeight: 600, color: '#334155' }}>
                Course <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <select
                name="course"
                value={selectedCourseId}
                onChange={handleChange}
                required
                style={selectedCourseId ? selectedSelectStyle : baseSelectStyle}
              >
                <option value="">Select Course</option>
                {courses && courses.length > 0 ? (
                  courses.map(c => {
                    const id = c._id || c.id;
                    const code = c.courseCode || c.code;
                    const name = c.courseName || c.name;
                    return (
                      <option key={id} value={id}>
                        {code ? `${code} - ${name}` : name}
                      </option>
                    );
                  })
                ) : (
                  <option disabled value="">No courses available</option>
                )}
              </select>
              {selectedCourseId && (
                <span style={{ fontSize: '0.75rem', color: '#16a34a', fontWeight: 500 }}>
                  ✓ Course selected
                </span>
              )}
            </div>

            {/* Academic Term select — contained inside the panel, with selection feedback */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', minWidth: 0 }}>
              <label style={{ fontSize: '0.85rem', fontWeight: 600, color: '#334155' }}>
                Academic Term <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <select
                name="term"
                value={selectedTermId}
                onChange={handleChange}
                required
                style={selectedTermId ? selectedSelectStyle : baseSelectStyle}
              >
                <option value="">Select Term</option>
                {terms && terms.length > 0 ? (
                  terms.map(t => {
                    const id = t._id || t.id;
                    return (
                      <option key={id} value={id}>
                        {t.name || t.code || id}
                      </option>
                    );
                  })
                ) : (
                  <option disabled value="">No terms available</option>
                )}
              </select>
              {selectedTermId && (
                <span style={{ fontSize: '0.75rem', color: '#16a34a', fontWeight: 500 }}>
                  ✓ Term selected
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
              onChange={(newList) => setFormData(prev => ({ ...prev, instructors: newList }))}
              availableOptions={instructorsList}
            />
            {formData.instructors && formData.instructors.length > 0 && (
              <span style={{ fontSize: '0.75rem', color: '#16a34a', fontWeight: 500 }}>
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

          {/* Eligible Groups (Major & Semester) Dropdowns */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <label style={{ fontSize: '0.85rem', fontWeight: 600, color: '#334155' }}>
              Eligible Groups (Major &amp; Semester) <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {(formData.eligibleGroups || []).map((group, idx) => (
                <div key={idx} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  {/* Major Dropdown */}
                  <select
                    value={group.major || 'CS'}
                    onChange={(e) => handleGroupChange(idx, 'major', e.target.value)}
                    required
                    style={{ ...baseSelectStyle, flex: 1 }}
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
                    style={{ ...baseSelectStyle, width: '150px' }}
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(s => (
                      <option key={s} value={s}>Semester {s}</option>
                    ))}
                  </select>

                  <Button
                    variant="danger"
                    size="sm"
                    type="button"
                    onClick={() => removeGroup(idx)}
                    title="Remove group"
                  >
                    ×
                  </Button>
                </div>
              ))}
              <div>
                <button
                  type="button"
                  onClick={addGroup}
                  style={{
                    padding: '0.35rem 0.75rem',
                    borderRadius: '6px',
                    border: '1px solid #F59E0B',
                    background: '#FFFBEB',
                    color: '#92400E',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  + Add Group
                </button>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem', paddingTop: '0.75rem', borderTop: '1px solid #f1f5f9' }}>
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
              Save Offering
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
