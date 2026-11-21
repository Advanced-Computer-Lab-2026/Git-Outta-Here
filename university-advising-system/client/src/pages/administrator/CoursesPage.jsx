import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { courseService } from '../../services/courseService';
import Table from '../../components/common/Table/Table';
import Modal from '../../components/common/Modal/Modal';
import SearchBar from '../../components/common/SearchBar/SearchBar';
import Filter from '../../components/common/Filter/Filter';
import { AuthContext } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ImportCoursesPanel } from './ImportCoursesPage';
import './adminCourses.css';

import './CoursesPage.css';
import './courseFormTheme.css';
const emptyCourse = {
  courseCode: '',
  courseName: '',
  creditHours: '',
  courseType: 'core',
  faculty: 'MET',
  major: 'BOTH',
  recommendedSemester: [],
  offeringSeason: [],
  prerequisites: [],
  lectureHours: '',
  tutorialHours: '',
  labHours: '',
};

const courseTypes = {
  core: 'Core',
  elective: 'Elective',
  huma: 'Humanities',
};

const TYPE_OPTIONS = [
  { label: 'All', value: 'all' },
  { label: 'Core', value: 'core' },
  { label: 'Elective', value: 'elective' },
  { label: 'Humanities', value: 'huma' },
];

// File with a plus: create a course.
function CreateCourseIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <path d="M12 18v-6" />
      <path d="M9 15h6" />
    </svg>
  );
}

// Arrow down into a tray: import a CSV file. (Export is the same tray with the arrow pointing up.)
function ImportIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3v12" />
      <path d="M7 11l5 5 5-5" />
      <path d="M5 21h14" />
    </svg>
  );
}

const seasons = ['Winter', 'Spring', 'Summer'];
const semesterNumbers = Array.from({ length: 10 }, (_, index) => index + 1);

function getAllowedSemesters(offeringSeasons) {
  if (offeringSeasons.includes('Winter') && offeringSeasons.includes('Spring')) {
    return semesterNumbers;
  }
  if (offeringSeasons.includes('Winter')) {
    return semesterNumbers.filter((semester) => semester % 2 === 1);
  }
  if (offeringSeasons.includes('Spring')) {
    return semesterNumbers.filter((semester) => semester % 2 === 0);
  }
  return [];
}

function normalizePrerequisites(prerequisites, courses) {
  if (!Array.isArray(prerequisites)) return [];
  return prerequisites
    .map((prerequisite) => {
      const prerequisiteCode = typeof prerequisite === 'string'
        ? prerequisite
        : prerequisite?.courseCode || prerequisite?.course?.courseCode;
      if (typeof prerequisiteCode === 'string') {
        return courses?.find?.(
          (course) => course.courseCode?.toLowerCase() === prerequisiteCode.toLowerCase()
        )?.courseCode || prerequisiteCode;
      }
      const prerequisiteId = prerequisite?._id || prerequisite?.id || prerequisite?.course;
      return courses?.find?.((course) => String(course._id) === String(prerequisiteId))?.courseCode || '';
    })
    .filter(Boolean);
}

function getCourseCodeNumber(code) {
  if (!code || typeof code !== 'string') return null;
  const match = code.match(/\d+/);
  return match ? parseInt(match[0], 10) : null;
}

function isGermanCourse(course) {
  const code = (course?.courseCode || '').toUpperCase().trim();
  const name = (course?.courseName || '').toLowerCase().trim();
  return code.startsWith('DE') || name.includes('german');
}

function isEnglishCourse(course) {
  const code = (course?.courseCode || '').toUpperCase().trim();
  const name = (course?.courseName || '').toLowerCase().trim();
  const prefixes = ['AS', 'SM', 'CPS', 'RPW'];
  return prefixes.some((p) => code.startsWith(p))
    || name.includes('english')
    || name.includes('communication')
    || name.includes('scientific method')
    || name.includes('research paper');
}

function isHumanitiesCourse(course) {
  if (course?.courseType === 'huma') return true;
  const code = (course?.courseCode || '').toUpperCase().trim();
  return code.startsWith('DE')
    || code.startsWith('HUMA')
    || code.startsWith('SEM')
    || code.startsWith('MNGT')
    || isGermanCourse(course)
    || isEnglishCourse(course);
}

function getContactHourSplit(creditHours, courses = [], selectedCourse = null) {
  const ch = Number(creditHours);
  switch (ch) {
    case 6:
      return { lectureHours: 2, tutorialHours: 2, labHours: 2 };
    case 4:
      return { lectureHours: 2, tutorialHours: 2, labHours: 0 };
    case 8:
      return { lectureHours: 4, tutorialHours: 4, labHours: 0 };
    case 5:
      return { lectureHours: 3, tutorialHours: 2, labHours: 0 };
    case 3:
      return { lectureHours: 1, tutorialHours: 2, labHours: 0 };
    case 2:
      return { lectureHours: 2, tutorialHours: 0, labHours: 0 };
    case 7:
      return { lectureHours: 3, tutorialHours: 2, labHours: 2 };
    case 1:
      return { lectureHours: 1, tutorialHours: 0, labHours: 0 };
    default: {
      if (Array.isArray(courses) && courses.length > 0) {
        const splits = new Map();
        courses.forEach((course) => {
          if (
            (selectedCourse?._id && String(course._id) === String(selectedCourse._id))
            || Number(course.creditHours) !== ch
          ) return;
          const split = {
            lectureHours: Number(course.lectureHours || 0),
            tutorialHours: Number(course.tutorialHours || 0),
            labHours: Number(course.labHours || 0),
          };
          const values = Object.values(split);
          if (
            values.some((value) => !Number.isFinite(value) || value < 0)
            || values.reduce((total, value) => total + value, 0) > ch
          ) return;
          const key = values.join(':');
          splits.set(key, (splits.get(key) || 0) + 1);
        });

        const mostCommon = [...splits.entries()].sort((first, second) => second[1] - first[1])[0];
        const totalCourses = [...splits.values()].reduce((total, count) => total + count, 0);
        if (mostCommon && mostCommon[1] > totalCourses / 2) {
          const [lectureHours, tutorialHours, labHours] = mostCommon[0].split(':').map(Number);
          return { lectureHours, tutorialHours, labHours };
        }
      }

      const lectureHours = Math.ceil(ch / 2);
      return {
        lectureHours,
        tutorialHours: Math.max(0, ch - lectureHours),
        labHours: 0,
      };
    }
  }
}

function getRecommendedSemesters(courseCode, offeringSeasons = []) {
  if (Array.isArray(offeringSeasons) && offeringSeasons.length === 1 && offeringSeasons[0] === 'Summer') {
    return [];
  }
  const num = getCourseCodeNumber(courseCode);
  if (!num) return [1];
  let baseSemester = 1;
  if (num >= 100 && num <= 1099) {
    baseSemester = Math.floor(num / 100);
  } else if (num >= 1 && num <= 10) {
    baseSemester = num;
  }
  baseSemester = Math.max(1, Math.min(10, baseSemester));

  const seasons = Array.isArray(offeringSeasons) ? offeringSeasons : [];
  const hasWinter = seasons.includes('Winter');
  const hasSpring = seasons.includes('Spring');

  if (hasWinter && !hasSpring) {
    return [baseSemester % 2 === 1 ? baseSemester : Math.max(1, baseSemester - 1)];
  }
  if (hasSpring && !hasWinter) {
    return [baseSemester % 2 === 0 ? baseSemester : Math.min(10, baseSemester + 1)];
  }
  return [baseSemester];
}

function normalizeCourseItem(course) {
  if (!course || typeof course !== 'object') return course;
  const rawSemesters = course.recommendedSemester || course.recommendedSemesters || [];
  const semList = Array.isArray(rawSemesters)
    ? rawSemesters.map(Number).filter((s) => Number.isInteger(s) && s >= 1 && s <= 10)
    : [Number(rawSemesters)].filter((s) => Number.isInteger(s) && s >= 1 && s <= 10);
  const seasons = Array.isArray(course.offeringSeason) ? course.offeringSeason : [];
  const resolvedSemesters = semList.length > 0 ? semList : getRecommendedSemesters(course.courseCode, seasons);

  const creditHours = Number(course.creditHours || 0);
  const hasHours = [course.lectureHours, course.tutorialHours, course.labHours]
    .some((h) => h !== undefined && h !== null && Number(h) > 0);
  const defaultHours = !hasHours && creditHours > 0 ? getContactHourSplit(creditHours) : null;

  return {
    ...course,
    recommendedSemester: resolvedSemesters,
    recommendedSemesters: resolvedSemesters,
    lectureHours: hasHours ? Number(course.lectureHours ?? 0) : (defaultHours?.lectureHours ?? 0),
    tutorialHours: hasHours ? Number(course.tutorialHours ?? 0) : (defaultHours?.tutorialHours ?? 0),
    labHours: hasHours ? Number(course.labHours ?? 0) : (defaultHours?.labHours ?? 0),
  };
}

function normalizeCourses(response) {
  let list = [];
  if (Array.isArray(response?.data)) list = response.data;
  else if (Array.isArray(response)) list = response;
  else if (Array.isArray(response?.courses)) list = response.courses;
  return list.map(normalizeCourseItem);
}

const majorLabels = { CS: 'CS', DMET: 'DMET', BOTH: 'CS & DMET' };

const prerequisiteCode = (prerequisite) => (
  typeof prerequisite === 'string' ? prerequisite : prerequisite?.courseCode || ''
).trim();

const sameCode = (a, b) => a.toLowerCase() === b.toLowerCase();

// Course details in the catalog. Flat on purpose: no chips, pills or boxed items
// inside the modal, and short enough that the modal never scrolls.
function CourseDetailsView({ course, courses, canOffer, onOpenCourse, onOffer }) {
  const contact = [
    ['Lecture', Number(course.lectureHours) || 0],
    ['Tutorial', Number(course.tutorialHours) || 0],
    ['Lab', Number(course.labHours) || 0],
  ];
  const offered = seasons.filter((season) => (course.offeringSeason || []).includes(season));
  const semesters = (Array.isArray(course.recommendedSemester) ? course.recommendedSemester : [])
    .map(Number)
    .sort((a, b) => a - b);
  const schedule = [
    offered.join(', '),
    semesters.length ? `Semester ${semesters.join(', ')}` : '',
  ].filter(Boolean).join(' · ');

  const findCourse = (courseCode) => courses.find((item) => item.courseCode && sameCode(item.courseCode.trim(), courseCode));
  const prerequisites = (Array.isArray(course.prerequisites) ? course.prerequisites : [])
    .map(prerequisiteCode)
    .filter(Boolean)
    .map((prerequisite) => ({ code: prerequisite, course: findCourse(prerequisite) }));

  // Plain text links. With more than 2, codes only (name in the tooltip) so the line stays short.
  const renderCourseLinks = (links) => {
    if (links.length === 0) return <span className="admin-courses__view-muted">None</span>;
    const withNames = links.length <= 2;
    return (
      <span className="admin-courses__view-links">
        {links.map(({ code: linkCode, course: linked }, index) => (
          <React.Fragment key={linkCode}>
            {index > 0 && <span className="admin-courses__view-sep">, </span>}
            {linked ? (
              <button
                type="button"
                className="admin-courses__view-link"
                onClick={() => onOpenCourse(linked)}
                title={`${linked.courseCode} · ${linked.courseName}`}
              >
                {linked.courseCode}
              </button>
            ) : (
              <span className="admin-courses__view-code">{linkCode}</span>
            )}
            {withNames && linked && <span className="admin-courses__view-link-name"> {linked.courseName}</span>}
          </React.Fragment>
        ))}
      </span>
    );
  };

  return (
    <div className="admin-courses__view">
      {/* Hours as four big numbers side by side, split by thin dividers. */}
      <dl className="admin-courses__view-stats">
        <div className="is-credit">
          <dd>{course.creditHours ?? '—'}</dd>
          <dt>Credit hours</dt>
        </div>
        {contact.map(([label, hours]) => (
          <div key={label}>
            <dd>{hours}</dd>
            <dt>{label}</dt>
          </div>
        ))}
      </dl>

      <dl className="admin-courses__view-list">
        <div>
          <dt>Type</dt>
          <dd>{courseTypes[course.courseType] || course.courseType || '—'}</dd>
        </div>
        <div>
          <dt>Major</dt>
          <dd>{majorLabels[course.major] || course.major || '—'}</dd>
        </div>
        <div>
          <dt>Offered in</dt>
          <dd>{schedule || <span className="admin-courses__view-muted">Not set</span>}</dd>
        </div>
        <div>
          <dt>Prerequisites</dt>
          <dd>{renderCourseLinks(prerequisites)}</dd>
        </div>
      </dl>

      {canOffer && (
        <div className="admin-courses__view-actions">
          <button type="button" className="btn btn--primary admin-courses__submit is-dark" onClick={() => onOffer(course)}>
            Offer Course
          </button>
        </div>
      )}
    </div>
  );
}

// Row action icons, drawn like the other admin icon buttons (16px, round strokes).
const iconProps = {
  width: 16,
  height: 16,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
};

const PenIcon = () => (
  <svg {...iconProps}>
    <path d="M12 20h9"/>
    <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>
  </svg>
);

const TrashIcon = () => (
  <svg {...iconProps}>
    <path d="M3 6h18"/>
    <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/>
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
    <path d="M10 11v6"/>
    <path d="M14 11v6"/>
  </svg>
);

function CourseField({ id, label, children, wide = false, span2 = false, group = false, error = '', hint = '' }) {
  const spanClass = wide ? ' is-wide' : span2 ? ' is-span-2' : '';
  const messageId = `${id}-message`;
  const className = `admin-courses__field${spanClass}${error ? ' is-invalid' : ''}`;
  const hasMessage = Boolean(error || hint);
  // Point the control at its message so screen readers read it with the field.
  // A group (dropdown or several inputs) only gets the description, not aria-invalid.
  const control = hasMessage && React.isValidElement(children)
    ? React.cloneElement(children, {
      'aria-describedby': messageId,
      ...(error && !group ? { 'aria-invalid': true } : {}),
    })
    : children;
  // The message line is always there (empty when there is nothing to say), so an
  // error never changes the row height and the fields beside it stay aligned.
  const message = (
    <span
      id={hasMessage ? messageId : undefined}
      className={`admin-courses__field-message${error ? ' is-error' : ''}`}
      title={error || hint || undefined}
    >
      {error || hint}
    </span>
  );
  if (group) {
    return (
      <div className={className}>
        <span id={`${id}-label`}>{label}</span>
        {control}
        {message}
      </div>
    );
  }
  return (
    <label className={className} htmlFor={id}>
      <span>{label}</span>
      {control}
      {message}
    </label>
  );
}

export default function CoursesPage() {
  const { user, loading: authLoading } = useContext(AuthContext);
  const navigate = useNavigate();
  const location = useLocation();
  const { id: courseId } = useParams();
  const isCreatePage = location.pathname === '/admin/courses/new';
  const isEditPage = location.pathname.endsWith('/edit');
  const isFormPage = isCreatePage || isEditPage;
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [courseToDelete, setCourseToDelete] = useState(null);
  const [modalType, setModalType] = useState('create');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState(emptyCourse);
  const [prerequisiteSearch, setPrerequisiteSearch] = useState('');
  const [formError, setFormError] = useState('');
  // Validation messages shown under each field, keyed by field name.
  const [fieldErrors, setFieldErrors] = useState({});
  // Create/Edit Course page is split into 1 = Course details, 2 = Prerequisites.
  const [formStep, setFormStep] = useState(1);
  const [actionError, setActionError] = useState('');
  const { showSuccess } = useToast();
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importing, setImporting] = useState(false);

  const loadCourses = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      setCourses(normalizeCourses(await courseService.getAll({ includeInactive: true })));
    } catch (err) {
      console.error('Fetch error:', err);
      setLoadError(err.response?.data?.message || 'Could not load the course catalog. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  useEffect(() => {
    if (isCreatePage) {
      setSelectedCourse(null);
      setFormData(emptyCourse);
      setFormError('');
      setModalType('create');
      setIsModalOpen(false);
      setPrerequisiteSearch('');
      setFormStep(1);
      setFieldErrors({});
    }
  }, [isCreatePage]);

  // The catalog can reload while the edit page is open; fill the form only once per
  // course so a reload doesn't throw away what the admin has typed or the current step.
  const filledEditCourseIdRef = useRef(null);

  useEffect(() => {
    if (!isEditPage) {
      filledEditCourseIdRef.current = null;
      return;
    }
    if (loading || authLoading || loadError) return;
    if (!courseId) {
      setActionError('No course specified to edit.');
      return;
    }
    const cleanId = decodeURIComponent(String(courseId)).trim().toLowerCase();
    const course = courses.find((item) =>
      String(item._id) === String(courseId)
      || String(item.id) === String(courseId)
      || item.courseCode?.trim().toLowerCase() === cleanId
    );
    if (!course) {
      if (courses.length === 0) {
        return;
      }
      setActionError('Could not find this course in the catalog.');
      return;
    }
    const offeringSeason = Array.isArray(course.offeringSeason)
      ? course.offeringSeason.filter((season) => seasons.includes(season))
      : [];
    const allowedSemesters = getAllowedSemesters(offeringSeason);
    const hasExistingHours = [course.lectureHours, course.tutorialHours, course.labHours]
      .some((hours) => hours !== undefined && hours !== null && Number(hours) > 0);
    const defaultHours = getContactHourSplit(Number(course.creditHours), courses, course);
    const resolvedSemesters = Array.isArray(course.recommendedSemester) && course.recommendedSemester.length > 0
      ? course.recommendedSemester.filter((semester) => allowedSemesters.includes(semester))
      : getRecommendedSemesters(course.courseCode, offeringSeason);
    if (filledEditCourseIdRef.current === String(course._id)) return;
    filledEditCourseIdRef.current = String(course._id);
    setSelectedCourse(course);
    setFormData({
      ...emptyCourse,
      ...course,
      lectureHours: hasExistingHours ? (course.lectureHours ?? 0) : defaultHours.lectureHours,
      tutorialHours: hasExistingHours ? (course.tutorialHours ?? 0) : defaultHours.tutorialHours,
      labHours: hasExistingHours ? (course.labHours ?? 0) : defaultHours.labHours,
      recommendedSemester: resolvedSemesters,
      offeringSeason,
      prerequisites: normalizePrerequisites(course.prerequisites, courses),
      faculty: 'MET',
    });
    setModalType('edit');
    setIsModalOpen(false);
    setPrerequisiteSearch('');
    setFormStep(1);
    setFieldErrors({});
    setActionError('');
  }, [authLoading, courseId, courses, isEditPage, loadError, loading]);

  // The season and semester dropdowns are <details>: close them on a click outside them, on Escape,
  // and when the other one opens.
  useEffect(() => {
    const closeOthers = (keep) => {
      document.querySelectorAll('details.admin-courses__prerequisite-dropdown[open]').forEach((dropdown) => {
        if (dropdown !== keep) dropdown.removeAttribute('open');
      });
    };
    const handlePointerDown = (event) => {
      const inside = event.target.closest?.('details.admin-courses__prerequisite-dropdown');
      closeOthers(inside || null);
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') closeOthers(null);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const filteredCourses = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return courses.filter((course) => {
      const matchesSearch = !query
        || course.courseName?.toLowerCase().includes(query)
        || course.courseCode?.toLowerCase().includes(query);
      const matchesType = typeFilter === 'all' || course.courseType === typeFilter;
      return matchesSearch && matchesType;
    });
  }, [courses, searchTerm, typeFilter]);

  const hasFilters = Boolean(searchTerm.trim() || typeFilter !== 'all');
  const clearFilters = () => {
    setSearchTerm('');
    setTypeFilter('all');
  };

  const openCreatePage = () => {
    navigate('/admin/courses/new');
  };

  const openViewModal = (course) => {
    setSelectedCourse(course);
    setFormError('');
    setModalType('view');
    setIsModalOpen(true);
  };

  const openEditPage = (course) => {
    navigate(`/admin/courses/${course._id}/edit`);
  };

  const closeModal = () => {
    if (!saving) setIsModalOpen(false);
  };

  const clearFieldErrors = (...fields) => {
    setFieldErrors((current) => {
      if (!fields.some((field) => current[field])) return current;
      const next = { ...current };
      fields.forEach((field) => delete next[field]);
      return next;
    });
  };

  const updateFormField = (event) => {
    const { name, value, type } = event.target;
    const updatedValue = type === 'number' ? (value === '' ? '' : Number(value)) : value;
    setFormData((current) => ({
      ...current,
      [name]: updatedValue,
      ...(name === 'creditHours' && Number.isInteger(Number(updatedValue)) && Number(updatedValue) > 0
        ? getContactHourSplit(Number(updatedValue), courses, selectedCourse)
        : {}),
    }));
    setFormError('');
    clearFieldErrors(
      name,
      ...(['creditHours', 'lectureHours', 'tutorialHours', 'labHours'].includes(name) ? ['contactHours'] : []),
    );
  };

  const toggleOfferingSeason = (season, checked) => {
    setFormData((current) => {
      const offeringSeason = checked
        ? [...current.offeringSeason, season]
        : current.offeringSeason.filter((item) => item !== season);
      const allowedSemesters = getAllowedSemesters(offeringSeason);
      return {
        ...current,
        offeringSeason,
        recommendedSemester: current.recommendedSemester.filter((semester) => allowedSemesters.includes(semester)),
      };
    });
    setFormError('');
    clearFieldErrors('offeringSeason', 'recommendedSemester');
  };

  const toggleRecommendedSemester = (semester, checked) => {
    setFormData((current) => ({
      ...current,
      recommendedSemester: checked
        ? [...current.recommendedSemester, semester]
        : current.recommendedSemester.filter((item) => item !== semester),
    }));
    setFormError('');
    clearFieldErrors('recommendedSemester');
  };

  const togglePrerequisite = (courseCode, checked) => {
    setFormData((current) => {
      const selected = current.prerequisites.some(
        (code) => code.toLowerCase() === courseCode.toLowerCase()
      );
      if (checked && !selected && current.prerequisites.length >= 3) {
        setFieldErrors((errors) => ({ ...errors, prerequisites: 'Select no more than 3 courses.' }));
        return current;
      }
      setFormError('');
      clearFieldErrors('prerequisites');
      return {
        ...current,
        prerequisites: checked
          ? selected ? current.prerequisites : [...current.prerequisites, courseCode]
          : current.prerequisites.filter((code) => code.toLowerCase() !== courseCode.toLowerCase()),
      };
    });
  };

  // Checks for step 1 (everything except prerequisites). Returns { fieldName: message }
  // so each message can be shown under its own field.
  const getDetailsErrors = () => {
    const errors = {};

    const trimmedCode = String(formData.courseCode || '').trim();
    const trimmedName = String(formData.courseName || '').trim();
    const normalizedCode = trimmedCode.toLowerCase();
    const normalizedName = trimmedName.toLowerCase();

    if (!trimmedCode) {
      errors.courseCode = 'Enter a course code, e.g. CSEN 401.';
    } else if (!selectedCourse || selectedCourse.courseCode?.trim().toLowerCase() !== normalizedCode) {
      const duplicate = courses.find(
        (course) => course._id !== selectedCourse?._id && course.courseCode?.trim().toLowerCase() === normalizedCode
      );
      if (duplicate) errors.courseCode = `${duplicate.courseCode} already exists. Use another code.`;
    }

    if (!trimmedName) {
      errors.courseName = 'Enter the course name.';
    } else if (!selectedCourse || selectedCourse.courseName?.trim().toLowerCase() !== normalizedName) {
      const duplicate = courses.find(
        (course) => course._id !== selectedCourse?._id && course.courseName?.trim().toLowerCase() === normalizedName
      );
      if (duplicate) errors.courseName = `Already used by ${duplicate.courseCode}.`;
    }

    const rawCredits = formData.creditHours;
    const parsedCredits = Number(rawCredits);
    const creditsValid = Number.isInteger(parsedCredits) && parsedCredits >= 1 && parsedCredits <= 8;
    if (rawCredits === '' || rawCredits === null || rawCredits === undefined || !creditsValid) {
      errors.creditHours = 'Use a whole number from 1 to 8.';
    }

    const hourValues = ['lectureHours', 'tutorialHours', 'labHours'].map((field) => Number(formData[field] || 0));
    const totalContact = hourValues.reduce((total, hours) => total + hours, 0);
    if (hourValues.some((hours) => !Number.isFinite(hours) || hours < 0)) {
      errors.contactHours = "Hours can't be negative.";
    } else if (creditsValid && totalContact > parsedCredits) {
      errors.contactHours = `Total is ${totalContact}, more than the ${parsedCredits} credit hours. Lower them.`;
    }

    if (!Array.isArray(formData.offeringSeason) || formData.offeringSeason.length === 0) {
      errors.offeringSeason = 'Select at least one season.';
    } else {
      const allowedSemesters = getAllowedSemesters(formData.offeringSeason);
      const invalidSemesters = (formData.recommendedSemester || []).filter(
        (semester) => !allowedSemesters.includes(Number(semester))
      );
      if (invalidSemesters.length > 0) {
        errors.recommendedSemester = `Semester ${invalidSemesters.join(', ')} doesn't match the season.`;
      }
    }

    return errors;
  };

  const goToPrerequisitesStep = () => {
    const errors = getDetailsErrors();
    setFieldErrors(errors);
    setFormError('');
    if (Object.keys(errors).length > 0) return false;
    setFormStep(2);
    return true;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    // On the page, Enter or Next on step 1 moves to step 2 instead of saving.
    if (isFormPage && formStep === 1) {
      goToPrerequisitesStep();
      return;
    }

    const detailsErrors = getDetailsErrors();
    const prerequisiteError = Array.isArray(formData.prerequisites) && formData.prerequisites.length > 3
      ? 'Select no more than 3 courses.'
      : '';
    const allErrors = prerequisiteError ? { ...detailsErrors, prerequisites: prerequisiteError } : detailsErrors;
    setFieldErrors(allErrors);
    if (Object.keys(detailsErrors).length > 0) {
      if (isFormPage) setFormStep(1);
      return;
    }
    if (prerequisiteError) return;

    setSaving(true);
    setFormError('');
    setActionError('');
    try {
      const submittedForm = {
        ...formData,
        faculty: 'MET',
        lectureHours: Number(formData.lectureHours || 0),
        tutorialHours: Number(formData.tutorialHours || 0),
        labHours: Number(formData.labHours || 0),
      };
      if (modalType === 'create') {
        await courseService.createCourse(submittedForm);
      } else {
        await courseService.updateCourse(selectedCourse._id, submittedForm);
      }
      await loadCourses();
      if (isFormPage) {
        showSuccess(modalType === 'create' ? 'Course created successfully.' : 'Course updated successfully.');
        navigate('/admin/courses', { replace: true });
      } else {
        setIsModalOpen(false);
        showSuccess('Course updated successfully.');
      }
    } catch (err) {
      console.error('Course save error:', err);
      const details = err.response?.data?.details;
      const msg = err.response?.data?.message || err.message || 'Could not save this course. Please verify all course details and try again.';
      setFormError(Array.isArray(details) && details.length > 0 ? `${msg}\n• ${details.join('\n• ')}` : msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!courseToDelete) return;
    setDeleting(true);
    setActionError('');
    try {
      await courseService.deleteCourse(courseToDelete._id);
      await loadCourses();
      showSuccess(`${courseToDelete.courseCode} was removed from the course catalog.`);
      setCourseToDelete(null);
    } catch (err) {
      console.error('Course delete error:', err);
      setActionError(err.response?.data?.message || 'Could not delete this course. Please try again.');
    } finally {
      setDeleting(false);
    }
  };

  const columns = [
    {
      key: 'courseCode',
      title: 'Code',
      render: (value) => <span className="admin-courses__code">{value || '—'}</span>,
    },
    {
      key: 'courseName',
      title: 'Course Name',
      render: (value) => <span className="admin-courses__name">{value || '—'}</span>,
    },
    { key: 'creditHours', title: 'Credits' },
    {
      key: 'courseType',
      title: 'Type',
      render: (value) => (
        <span className="admin-courses__type">{courseTypes[value] || value || '—'}</span>
      ),
    },
    {
      key: 'actions',
      title: 'Actions',
      nowrap: true,
      render: (_, course) => {
        const label = course.courseCode || course.courseName || 'course';
        return user?.role === 'administrator' ? (
          <div className="admin-courses__row-actions" onClick={(event) => event.stopPropagation()}>
            <button
              type="button"
              className="icon-btn"
              onClick={() => openEditPage(course)}
              title="Edit"
              aria-label={`Edit ${label}`}
            >
              <PenIcon/>
            </button>
            <button
              type="button"
              className="icon-btn is-danger"
              onClick={() => {
                setActionError('');
                setCourseToDelete(course);
              }}
              title="Delete"
              aria-label={`Delete ${label}`}
            >
              <TrashIcon/>
            </button>
          </div>
        ) : null;
      },
    },
  ];

  const modalTitle = modalType === 'create'
    ? 'Create Course'
    : modalType === 'edit'
      ? `Edit ${selectedCourse?.courseCode || 'Course'}`
      : selectedCourse ? (
        // Course details title: the code (olive) and the name on one line, same size.
        <>
          {selectedCourse.courseCode && <span className="admin-courses__view-title-code">{selectedCourse.courseCode}</span>}
          {selectedCourse.courseName || 'Course Details'}
        </>
      ) : 'Course Details';
  const isSummerOnly = formData.offeringSeason.length === 1 && formData.offeringSeason[0] === 'Summer';
  const allowedSemesters = getAllowedSemesters(formData.offeringSeason);
  const currentCodeNum = getCourseCodeNumber(formData.courseCode);
  const currentIsHuma = formData.courseType === 'huma' || isHumanitiesCourse(formData);
  const currentIsGerman = isGermanCourse(formData);
  const currentIsEnglish = isEnglishCourse(formData);
  const prerequisiteQuery = prerequisiteSearch.trim().toLowerCase();
  // A prerequisite must be taken before this course, so only courses recommended
  // for an earlier semester than this course's earliest semester are listed.
  const earliestSemester = !isSummerOnly && formData.recommendedSemester.length
    ? Math.min(...formData.recommendedSemester.map(Number))
    : null;
  const availablePrerequisites = useMemo(() => {
    return courses
      .filter((course) => {
        if (
          String(course._id) === String(selectedCourse?._id)
          || (formData.courseCode && course.courseCode?.trim().toLowerCase() === formData.courseCode.trim().toLowerCase())
        ) {
          return false;
        }

        const isSelected = formData.prerequisites.some(
          (code) => code.toLowerCase() === course.courseCode?.toLowerCase()
        );

        if (currentCodeNum !== null && !isSelected) {
          const courseNum = getCourseCodeNumber(course.courseCode);
          if (courseNum === null || courseNum >= currentCodeNum) {
            return false;
          }
        }

        if (earliestSemester !== null && !isSelected) {
          const candidateSemesters = (course.recommendedSemester || course.recommendedSemesters || [])
            .map(Number)
            .filter((semester) => !Number.isNaN(semester));
          if (candidateSemesters.length && Math.min(...candidateSemesters) >= earliestSemester) {
            return false;
          }
        }

        const candidateIsHuma = isHumanitiesCourse(course);
        if (!currentIsHuma) {
          if (candidateIsHuma && !isSelected) return false;
        } else {
          if (!candidateIsHuma && !isSelected) return false;
          if (currentIsGerman && !isGermanCourse(course) && !isSelected) return false;
          if (currentIsEnglish && !isEnglishCourse(course) && !isSelected) return false;
        }

        if (prerequisiteQuery) {
          const matchesCode = course.courseCode?.toLowerCase().includes(prerequisiteQuery);
          const matchesName = course.courseName?.toLowerCase().includes(prerequisiteQuery);
          if (!matchesCode && !matchesName) return false;
        }

        return true;
      })
      .sort((a, b) => {
        const aSelected = formData.prerequisites.some((code) => code.toLowerCase() === a.courseCode?.toLowerCase());
        const bSelected = formData.prerequisites.some((code) => code.toLowerCase() === b.courseCode?.toLowerCase());
        if (aSelected && !bSelected) return -1;
        if (!aSelected && bSelected) return 1;
        const aNum = getCourseCodeNumber(a.courseCode) || 0;
        const bNum = getCourseCodeNumber(b.courseCode) || 0;
        if (aNum !== bNum) return aNum - bNum;
        return (a.courseCode || '').localeCompare(b.courseCode || '');
      });
  }, [
    courses,
    currentCodeNum,
    currentIsEnglish,
    currentIsGerman,
    currentIsHuma,
    earliestSemester,
    formData.courseCode,
    formData.prerequisites,
    prerequisiteQuery,
    selectedCourse?._id,
  ]);
  const isPrerequisiteSelected = (courseCode) => formData.prerequisites.some(
    (code) => code.toLowerCase() === courseCode?.toLowerCase()
  );
  const courseForm = (
    <form className="admin-courses__form" onSubmit={handleSubmit} noValidate>
      {isFormPage && (
        <ol className="admin-courses__steps" aria-label="Course form steps">
          {[
            [1, 'Course details'],
            [2, 'Prerequisites'],
          ].map(([step, label]) => {
            // Opening step 2 runs the same checks as Next.
            return (
              <li key={step} className={`admin-courses__step${formStep === step ? ' is-current' : ''}${formStep > step ? ' is-done' : ''}`}>
                <button
                  type="button"
                  onClick={() => (step === 1 ? setFormStep(1) : goToPrerequisitesStep())}
                  disabled={saving}
                  aria-current={formStep === step ? 'step' : undefined}
                >
                  <span className="admin-courses__step-number" aria-hidden="true">{step}</span>
                  <span>{label}</span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
      {(!isFormPage || formStep === 1) && (
        <>
          <div className="admin-courses__form-grid">
            <CourseField id="course-code" label="Course Code" error={fieldErrors.courseCode}>
              <input id="course-code" name="courseCode" value={formData.courseCode} onChange={updateFormField} placeholder="e.g. CSEN 401"/>
            </CourseField>
            <CourseField id="course-name" label="Course Name" error={fieldErrors.courseName}>
              <input id="course-name" name="courseName" value={formData.courseName} onChange={updateFormField} placeholder="Course name"/>
            </CourseField>
            <CourseField id="course-type" label="Course Type">
              <select id="course-type" name="courseType" value={formData.courseType} onChange={updateFormField}>
                <option value="core">Core</option>
                <option value="elective">Elective</option>
                <option value="huma">Humanities</option>
              </select>
            </CourseField>
            <CourseField id="major" label="Major">
              <select id="major" name="major" value={formData.major} onChange={updateFormField}>
                <option value="CS">CS</option>
                <option value="DMET">DMET</option>
                <option value="BOTH">Both</option>
              </select>
            </CourseField>
            <CourseField id="offering-seasons" label="Offering Seasons" group error={fieldErrors.offeringSeason}>
              {/* Same control as the Season input on the term form; several seasons can be on. */}
              <div className="course-form__segmented" role="group" aria-labelledby="offering-seasons-label">
                {seasons.map((season) => {
                  const selected = formData.offeringSeason.includes(season);
                  return (
                    <button
                      key={season}
                      type="button"
                      aria-pressed={selected}
                      className={`course-form__segment${selected ? ' is-selected' : ''}`}
                      onClick={() => toggleOfferingSeason(season, !selected)}
                    >
                      {season}
                    </button>
                  );
                })}
              </div>
            </CourseField>
            <CourseField id="recommended-semesters" label="Recommended Semester(s)" group error={fieldErrors.recommendedSemester}>
              <details
                id="recommended-semesters"
                className={`admin-courses__prerequisite-dropdown${isSummerOnly ? ' is-disabled' : ''}`}
                aria-labelledby="recommended-semesters-label"
              >
                <summary onClick={(event) => {
                  if (isSummerOnly) event.preventDefault();
                }}>
                  <span>
                    {isSummerOnly
                      ? 'Not required for Summer'
                      : formData.recommendedSemester.length
                        ? formData.recommendedSemester.join(', ')
                        : 'Select semesters'}
                  </span>
                </summary>
                {!isSummerOnly && (
                  <div className="admin-courses__prerequisite-options admin-courses__semester-options">
                    {allowedSemesters.map((semester) => (
                      <label key={semester}>
                        <input
                          type="checkbox"
                          checked={formData.recommendedSemester.includes(semester)}
                          onChange={(event) => toggleRecommendedSemester(semester, event.target.checked)}
                        />
                        <span>{semester}</span>
                      </label>
                    ))}
                    {allowedSemesters.length === 0 && (
                      <span className="admin-courses__prerequisite-empty">Select a season first.</span>
                    )}
                  </div>
                )}
              </details>
            </CourseField>
            <CourseField id="credit-hours" label="Credit Hours" error={fieldErrors.creditHours}>
              <input
                id="credit-hours"
                type="number"
                min="1"
                max="8"
                step="1"
                name="creditHours"
                value={formData.creditHours}
                onChange={updateFormField}
                placeholder="e.g. 4"
              />
            </CourseField>
            {/* Lecture, tutorial and lab as one field, so the grid stays 3 x 3 with no gaps. */}
            <CourseField
              id="contact-hours"
              label="Weekly Contact Hours"
              group
              span2
              error={fieldErrors.contactHours}
                    >
              <div className="admin-courses__contact-hours" role="group" aria-labelledby="contact-hours-label">
                {[
                  ['lectureHours', 'Lecture'],
                  ['tutorialHours', 'Tutorial'],
                  ['labHours', 'Lab'],
                ].map(([field, label]) => (
                  <label className="admin-courses__contact-segment" htmlFor={`hours-${field}`} key={field}>
                    <span>{label}</span>
                    <input
                      id={`hours-${field}`}
                      type="number"
                      min="0"
                      name={field}
                      value={formData[field] ?? 0}
                      placeholder="0"
                      onChange={updateFormField}
                      aria-invalid={fieldErrors.contactHours ? true : undefined}
                    />
                  </label>
                ))}
              </div>
            </CourseField>
          </div>
        </>
      )}

      {(!isFormPage || formStep === 2) && (
        <section className="admin-courses__section admin-courses__prerequisites-section">
          {/* Search, then the chosen courses as bubbles and the eligible courses. */}
          <div className="admin-courses__prereq-search-row">
            <div className="admin-courses__prereq-search">
              <input
                type="search"
                className="admin-courses__prerequisite-search"
                value={prerequisiteSearch}
                onChange={(event) => setPrerequisiteSearch(event.target.value)}
                placeholder="Search eligible courses by code or name…"
                aria-label="Search prerequisite courses"
              />
              {prerequisiteSearch && (
                <button
                  type="button"
                  className="admin-courses__search-clear"
                  onClick={() => setPrerequisiteSearch('')}
                  aria-label="Clear search"
                  title="Clear search"
                >
                  ×
                </button>
              )}
            </div>
          </div>

          {/* Chosen courses as bubbles, like the instructors on the offering form. */}
          {formData.prerequisites.length > 0 && (
            <div className="active-filters course-form__chips" aria-label="Selected prerequisites">
              {formData.prerequisites.map((code) => (
                <span key={code} className="active-filters__chip">
                  {code}
                  <button type="button" aria-label={`Remove ${code}`} onClick={() => togglePrerequisite(code, false)}>×</button>
                </span>
              ))}
            </div>
          )}

          {/* Two courses per row so the short code + name pairs use the full width. */}
          <div className="admin-courses__prereq-grid" role="group" aria-label="Eligible prerequisite courses">
            {availablePrerequisites.map((course) => {
              const isSelected = isPrerequisiteSelected(course.courseCode);
              const isDisabled = !isSelected && formData.prerequisites.length >= 3;
              return (
                <label
                  key={course._id}
                  className={`admin-courses__prereq-grid-item${isSelected ? ' is-selected' : ''}${isDisabled ? ' is-disabled' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={isSelected}
                    disabled={isDisabled}
                    onChange={(event) => togglePrerequisite(course.courseCode, event.target.checked)}
                  />
                  <span className="admin-courses__prereq-grid-code">{course.courseCode}</span>
                  <span className="admin-courses__prereq-grid-name" title={course.courseName}>{course.courseName}</span>
                </label>
              );
            })}
            {availablePrerequisites.length === 0 && (
              <div className="admin-courses__prereq-grid-empty">
                {prerequisiteQuery
                  ? 'No matching courses found.'
                  : earliestSemester !== null
                    ? `No eligible courses from semesters before ${earliestSemester}.`
                    : 'No eligible courses available with lower codes.'}
              </div>
            )}
          </div>
          {fieldErrors.prerequisites && (
            <span className="admin-courses__field-error" role="alert">{fieldErrors.prerequisites}</span>
          )}
        </section>
      )}
      {formError && <div className="admin-courses__form-error administrator-courses-page__div-1" role="alert">{formError}</div>}
      <div className="admin-courses__modal-actions">
        {/* Step 2 has no Back button: the "Course details" step at the top goes back. */}
        {!(isFormPage && formStep === 2) && (
          <button
            type="button"
            className="btn btn--secondary admin-courses__secondary"
            onClick={() => {
              if (isFormPage) navigate('/admin/courses');
              else closeModal();
            }}
            disabled={saving}
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          className="btn btn--primary admin-courses__submit is-dark"
          disabled={saving}
        >
          {isFormPage && formStep === 1
            ? 'Next'
            : saving ? 'Saving…' : modalType === 'create' ? 'Create' : 'Save Changes'}
        </button>
      </div>
    </form>
  );

  return (
    <div className="admin-courses">
      {isFormPage ? (
        <section className="admin-courses__create-page-card" aria-label={isCreatePage ? 'New course details' : 'Edit course details'}>
          {actionError && <div className="admin-courses__notice is-error" role="alert">{actionError}</div>}
          {isEditPage && loadError && <div className="admin-courses__notice is-error" role="alert">{loadError}</div>}
          {isEditPage && !loadError && (authLoading || loading) ? (
            <div className="admin-courses__state">Loading course details…</div>
          ) : isEditPage && (loadError || !selectedCourse) ? (
            <div className="admin-courses__modal-actions administrator-courses-page__div-2">
              <button
                type="button"
                className="btn btn--secondary admin-courses__secondary"
                onClick={() => navigate('/admin/courses')}
              >
                ← Back to Courses Catalog
              </button>
            </div>
          ) : (
            courseForm
          )}
        </section>
      ) : (
      <>
      <div className="filter-bar" aria-label="Course filters">
        <div className="filter-bar__field filter-bar__field--grow">
          <label htmlFor="course-search">Search Courses</label>
          <SearchBar
            id="course-search"
            value={searchTerm}
            onChange={setSearchTerm}
            placeholder="Search course code or name"
          />
        </div>
        <Filter
          className="filter-bar__field filter-bar__field--fixed"
          label="Type"
          options={TYPE_OPTIONS}
          selected={typeFilter}
          onChange={setTypeFilter}
        />
        {user?.role === 'administrator' && (
          <div className="filter-bar__actions">
            <button
              type="button"
              className="icon-btn filter-bar__icon-btn"
              onClick={openCreatePage}
              title="Create course"
              aria-label="Create course"
            >
              <CreateCourseIcon />
            </button>
            <button
              type="button"
              className="icon-btn filter-bar__icon-btn"
              onClick={() => {
                setActionError('');
                setIsImportModalOpen(true);
              }}
              title="Import courses from CSV"
              aria-label="Import courses from CSV"
            >
              <ImportIcon />
            </button>
          </div>
        )}
      </div>

      {hasFilters && (
        <div className="active-filters" aria-label="Active filters">
          {searchTerm.trim() && (
            <span className="active-filters__chip">
              Search: {searchTerm.trim()}
              <button type="button" aria-label="Remove search filter" onClick={() => setSearchTerm('')}>×</button>
            </span>
          )}
          {typeFilter !== 'all' && (
            <span className="active-filters__chip">
              Type: {courseTypes[typeFilter] || typeFilter}
              <button type="button" aria-label="Remove type filter" onClick={() => setTypeFilter('all')}>×</button>
            </span>
          )}
          <button type="button" className="active-filters__clear" onClick={clearFilters}>
            Clear All
          </button>
        </div>
      )}

      {actionError && !courseToDelete && (
        <div className="admin-courses__notice is-error" role="alert">{actionError}</div>
      )}
      {loadError ? (
        <div className="admin-courses__state is-error" role="alert">
          <span>{loadError}</span>
          <button type="button" className="btn btn--primary admin-courses__small-button" onClick={loadCourses}>Try Again</button>
        </div>
      ) : authLoading || loading ? (
        <div className="admin-courses__state">
          {authLoading ? 'Authenticating…' : 'Loading courses…'}
        </div>
      ) : (
        <Table
          columns={columns}
          data={filteredCourses}
          keyField="_id"
          className="admin-courses__table"
          onRowClick={openViewModal}
        />
      )}
      </>
      )}

      <Modal
        isOpen={isModalOpen && !isFormPage}
        onClose={closeModal}
        title={modalTitle}
        className={`admin-courses__modal${modalType === 'view' ? ' admin-courses__modal--details admin-courses__modal--course' : ''}`}
      >
        {modalType === 'view' && selectedCourse ? (
          <CourseDetailsView
            course={selectedCourse}
            courses={courses}
            canOffer={user?.role === 'administrator'}
            onOpenCourse={openViewModal}
            onOffer={(course) => navigate(`/admin/offerings/new?courseId=${course._id}&from=courses`)}
          />
        ) : courseForm}
      </Modal>

      <Modal
        isOpen={isImportModalOpen && !isFormPage}
        onClose={() => {
          if (!importing) setIsImportModalOpen(false);
        }}
        title="Import Courses"
        className="admin-courses__modal admin-courses__modal--details admin-courses__modal--import"
      >
        <ImportCoursesPanel
          embedded
          onUploadingChange={setImporting}
          onSuccess={async (message) => {
            await loadCourses();
            showSuccess(message || 'Courses imported successfully.');
            setIsImportModalOpen(false);
          }}
        />
      </Modal>

      {courseToDelete && (
        <div
          className="admin-courses__confirm-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !deleting) setCourseToDelete(null);
          }}
        >
          <section
            className="admin-courses__confirm-card"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-course-title"
            aria-describedby="delete-course-description"
          >
            <div className="admin-courses__confirm-icon" aria-hidden="true">!</div>
            <p className="admin-courses__confirm-eyebrow">Course Catalog</p>
            <h2 id="delete-course-title">Delete this course?</h2>
            <p id="delete-course-description">
              <strong>{courseToDelete.courseCode} — {courseToDelete.courseName}</strong> will be permanently removed from the course catalog.
              This action cannot be undone.
            </p>
            {actionError && <div className="admin-courses__form-error" role="alert">{actionError}</div>}
            <div className="admin-courses__modal-actions">
              <button
                type="button"
                className="btn btn--secondary admin-courses__secondary"
                onClick={() => setCourseToDelete(null)}
                disabled={deleting}
              >
                Cancel
              </button>
              <button type="button" className="btn btn--primary admin-courses__delete-confirm" onClick={handleDelete} disabled={deleting}>
                {deleting ? 'Deleting…' : 'Delete Course'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
