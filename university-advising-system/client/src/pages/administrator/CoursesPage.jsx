import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { courseService } from '../../services/courseService';
import Table from '../../components/common/Table/Table';
import Modal from '../../components/common/Modal/Modal';
import { AuthContext } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ImportCoursesPanel } from './ImportCoursesPage';
import './adminCourses.css';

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

function displayList(value, fallback = '—') {
  return Array.isArray(value) && value.length ? value.join(', ') : fallback;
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

function CourseDetail({ label, value }) {
  return (
    <div className="admin-courses__detail">
      <dt>{label}</dt>
      <dd>{value === null || value === undefined || value === '' ? '—' : value}</dd>
    </div>
  );
}

function CourseField({ id, label, children, wide = false, span2 = false, group = false }) {
  const spanClass = wide ? ' is-wide' : span2 ? ' is-span-2' : '';
  if (group) {
    return (
      <div className={`admin-courses__field${spanClass}`}>
        <span id={`${id}-label`}>{label}</span>
        {children}
      </div>
    );
  }
  return (
    <label className={`admin-courses__field${spanClass}`} htmlFor={id}>
      <span>{label}</span>
      {children}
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
  const [actionError, setActionError] = useState('');
  const { showSuccess } = useToast();
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [activeMenuCourseId, setActiveMenuCourseId] = useState(null);
  const menuRef = useRef(null);

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setActiveMenuCourseId(null);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setActiveMenuCourseId(null);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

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
    }
  }, [isCreatePage]);

  useEffect(() => {
    if (!isEditPage || loading || authLoading || loadError) return;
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
    setActionError('');
  }, [authLoading, courseId, courses, isEditPage, loadError, loading]);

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
  };

  const toggleRecommendedSemester = (semester, checked) => {
    setFormData((current) => ({
      ...current,
      recommendedSemester: checked
        ? [...current.recommendedSemester, semester]
        : current.recommendedSemester.filter((item) => item !== semester),
    }));
    setFormError('');
  };

  const togglePrerequisite = (courseCode, checked) => {
    setFormData((current) => {
      const selected = current.prerequisites.some(
        (code) => code.toLowerCase() === courseCode.toLowerCase()
      );
      if (checked && !selected && current.prerequisites.length >= 3) {
        setFormError('Select no more than three prerequisite courses.');
        return current;
      }
      setFormError('');
      return {
        ...current,
        prerequisites: checked
          ? selected ? current.prerequisites : [...current.prerequisites, courseCode]
          : current.prerequisites.filter((code) => code.toLowerCase() !== courseCode.toLowerCase()),
      };
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const errors = [];

    const trimmedCode = String(formData.courseCode || '').trim();
    const trimmedName = String(formData.courseName || '').trim();

    if (!trimmedCode) {
      errors.push('Course Code is required: Please enter a valid course code (e.g., CSEN 401, MATH 301).');
    }
    if (!trimmedName) {
      errors.push('Course Name is required: Please enter the full descriptive title of the course.');
    }

    if (trimmedCode || trimmedName) {
      const normalizedCode = trimmedCode.toLowerCase();
      const normalizedName = trimmedName.toLowerCase();
      const codeChanged = !selectedCourse
        || selectedCourse.courseCode?.trim().toLowerCase() !== normalizedCode;
      const nameChanged = !selectedCourse
        || selectedCourse.courseName?.trim().toLowerCase() !== normalizedName;

      if (trimmedCode && codeChanged) {
        const duplicateByCode = courses.find(
          (course) =>
            course._id !== selectedCourse?._id &&
            course.courseCode?.trim().toLowerCase() === normalizedCode
        );
        if (duplicateByCode) {
          errors.push(
            `Duplicate Course Code: The code "${trimmedCode}" is already assigned to "${duplicateByCode.courseCode} — ${duplicateByCode.courseName}".`
          );
        }
      }

      if (trimmedName && nameChanged) {
        const duplicateByName = courses.find(
          (course) =>
            course._id !== selectedCourse?._id &&
            course.courseName?.trim().toLowerCase() === normalizedName
        );
        if (duplicateByName) {
          errors.push(
            `Duplicate Course Name: The name "${trimmedName}" is already used by course "${duplicateByName.courseCode} — ${duplicateByName.courseName}".`
          );
        }
      }
    }

    const rawCredits = formData.creditHours;
    const parsedCredits = Number(rawCredits);
    if (rawCredits === '' || rawCredits === null || rawCredits === undefined) {
      errors.push('Credit Hours is required: Please enter a whole number from 1 to 8.');
    } else if (!Number.isInteger(parsedCredits) || parsedCredits < 1 || parsedCredits > 8) {
      errors.push(`Invalid Credit Hours (${rawCredits}): Credit hours must be a whole number between 1 and 8.`);
    }

    const lecHours = Number(formData.lectureHours || 0);
    const tutHours = Number(formData.tutorialHours || 0);
    const labHours = Number(formData.labHours || 0);
    const hourValues = [lecHours, tutHours, labHours];

    if (hourValues.some((hours) => !Number.isFinite(hours) || hours < 0)) {
      errors.push('Invalid Contact Hours: Lecture, tutorial, and lab hours must be 0 or greater (cannot be negative).');
    } else if (
      Number.isInteger(parsedCredits) &&
      parsedCredits >= 1 &&
      hourValues.reduce((total, hours) => total + hours, 0) > parsedCredits
    ) {
      const totalContact = hourValues.reduce((total, hours) => total + hours, 0);
      errors.push(
        `Contact Hours Exceed Credit Hours: Lecture (${lecHours}h) + Tutorial (${tutHours}h) + Lab (${labHours}h) = ${totalContact}h, which exceeds the course's ${parsedCredits} credit hour(s).`
      );
    }

    if (!Array.isArray(formData.offeringSeason) || formData.offeringSeason.length === 0) {
      errors.push('Offering Season is required: Please select at least one offering season (Winter, Spring, or Summer).');
    } else {
      const allowedSemesters = getAllowedSemesters(formData.offeringSeason);
      const invalidSemesters = (formData.recommendedSemester || []).filter(
        (semester) => !allowedSemesters.includes(Number(semester))
      );
      if (invalidSemesters.length > 0) {
        errors.push(
          `Semester / Season Mismatch: Recommended semester(s) ${invalidSemesters.join(', ')} are not valid for ${formData.offeringSeason.join(', ')}. Winter-only courses can only use odd semesters (1, 3, 5, 7, 9) and Spring-only courses can only use even semesters (2, 4, 6, 8, 10).`
        );
      }
    }

    if (Array.isArray(formData.prerequisites) && formData.prerequisites.length > 3) {
      errors.push(
        `Too Many Prerequisites: You selected ${formData.prerequisites.length} prerequisites (${formData.prerequisites.join(', ')}), but a maximum of 3 prerequisite courses is allowed.`
      );
    }

    if (errors.length > 0) {
      setFormError(errors.length === 1 ? errors[0] : `• ${errors.join('\n• ')}`);
      return;
    }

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
      align: 'center',
      render: (_, course) => {
        const isMenuOpen = activeMenuCourseId === course._id;
        return user?.role === 'administrator' ? (
          <div className="kebab-menu-wrapper" ref={isMenuOpen ? menuRef : null} onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="kebab-trigger-btn"
              onClick={(e) => {
                e.stopPropagation();
                setActiveMenuCourseId(isMenuOpen ? null : course._id);
              }}
              title="Actions"
              aria-label={`Actions for ${course.courseCode || course.courseName || 'course'}`}
            >
              ⋮
            </button>
            {isMenuOpen && (
              <div className="kebab-dropdown-panel">
                <button
                  type="button"
                  className="kebab-dropdown-item"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveMenuCourseId(null);
                    navigate(`/admin/offerings/new?courseId=${course._id}&from=courses`);
                  }}
                >
                  Offer Course
                </button>
                <button
                  type="button"
                  className="kebab-dropdown-item"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveMenuCourseId(null);
                    openEditPage(course);
                  }}
                >
                  Edit
                </button>
                <div className="kebab-dropdown-divider"></div>
                <button
                  type="button"
                  className="kebab-dropdown-item is-danger"
                  style={{ color: '#dc2626' }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveMenuCourseId(null);
                    setActionError('');
                    setCourseToDelete(course);
                  }}
                >
                  Delete
                </button>
              </div>
            )}
          </div>
        ) : null;
      },
    },
  ];

  const modalTitle = modalType === 'create'
    ? 'Create Course'
    : modalType === 'edit'
      ? `Edit ${selectedCourse?.courseCode || 'Course'}`
      : 'Course Details';
  const isSummerOnly = formData.offeringSeason.length === 1 && formData.offeringSeason[0] === 'Summer';
  const allowedSemesters = getAllowedSemesters(formData.offeringSeason);
  const currentCodeNum = getCourseCodeNumber(formData.courseCode);
  const currentIsHuma = formData.courseType === 'huma' || isHumanitiesCourse(formData);
  const currentIsGerman = isGermanCourse(formData);
  const currentIsEnglish = isEnglishCourse(formData);
  const prerequisiteQuery = prerequisiteSearch.trim().toLowerCase();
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
    formData.courseCode,
    formData.prerequisites,
    prerequisiteQuery,
    selectedCourse?._id,
  ]);
  const courseForm = (
    <form className="admin-courses__form" onSubmit={handleSubmit} noValidate>
      <div className="admin-courses__form-grid">
        <CourseField id="course-code" label="Course Code">
          <input id="course-code" name="courseCode" value={formData.courseCode} onChange={updateFormField} placeholder="e.g. CSEN 401" />
        </CourseField>
        <CourseField id="course-name" label="Course Name" span2>
          <input id="course-name" name="courseName" value={formData.courseName} onChange={updateFormField} placeholder="Course name" />
        </CourseField>
        <CourseField id="course-type" label="Course Type">
          <select id="course-type" name="courseType" value={formData.courseType} onChange={updateFormField}>
            <option value="core">Core</option>
            <option value="elective">Elective</option>
            <option value="huma">Humanities</option>
          </select>
        </CourseField>
        <CourseField id="faculty" label="Faculty">
          <input id="faculty" name="faculty" value="MET" readOnly aria-readonly="true" />
        </CourseField>
        <CourseField id="major" label="Major">
          <select id="major" name="major" value={formData.major} onChange={updateFormField}>
            <option value="CS">CS</option>
            <option value="DMET">DMET</option>
            <option value="BOTH">Both</option>
          </select>
        </CourseField>
        <CourseField id="offering-seasons" label="Offering Seasons" group>
          <details
            id="offering-seasons"
            className="admin-courses__prerequisite-dropdown"
            aria-labelledby="offering-seasons-label"
          >
            <summary>
              <span>
                {formData.offeringSeason.length
                  ? formData.offeringSeason.join(', ')
                  : 'Select offering seasons'}
              </span>
            </summary>
            <div className="admin-courses__prerequisite-options">
              {seasons.map((season) => (
                <label key={season}>
                  <input
                    type="checkbox"
                    checked={formData.offeringSeason.includes(season)}
                    onChange={(event) => toggleOfferingSeason(season, event.target.checked)}
                  />
                  <span>{season}</span>
                </label>
              ))}
            </div>
          </details>
        </CourseField>
        <CourseField id="recommended-semesters" label="Recommended Semester(s)" group>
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
      </div>

      <section className="admin-courses__section admin-courses__hours-section">
        <div className="admin-courses__section-header">
          <div>
            <h3>Credit & Weekly Contact Hours</h3>
            <span className="admin-courses__section-hint">
              Lecture, tutorial, and lab hours auto-calculate from credit hours and can be edited.
            </span>
          </div>
        </div>
        <div className="admin-courses__hours-grid">
          <CourseField id="credit-hours" label="Credit Hours">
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
          {[
            ['lectureHours', 'Lecture'],
            ['tutorialHours', 'Tutorial'],
            ['labHours', 'Lab'],
          ].map(([field, label]) => (
            <CourseField id={`hours-${field}`} label={label} key={field}>
              <input
                id={`hours-${field}`}
                type="number"
                min="0"
                name={field}
                value={formData[field] ?? 0}
                placeholder={field === 'lectureHours' ? '2' : '0'}
                onChange={updateFormField}
              />
            </CourseField>
          ))}
        </div>
      </section>

      <section className="admin-courses__section admin-courses__prerequisites-section">
        <div className="admin-courses__section-header">
          <div>
            <h3>Prerequisites</h3>
            <span className="admin-courses__section-hint">
              Select up to 3 prerequisite courses required before taking this course.
            </span>
          </div>
          <span className="admin-courses__prereq-counter-text">
            {formData.prerequisites.length} / 3 selected
          </span>
        </div>

        <div className="admin-courses__prereq-search-row">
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
            >
              ×
            </button>
          )}
        </div>

        <div className="admin-courses__prereq-table">
          {availablePrerequisites.map((course) => {
            const isSelected = formData.prerequisites.some(
              (code) => code.toLowerCase() === course.courseCode.toLowerCase()
            );
            const isMaxReached = formData.prerequisites.length >= 3 && !isSelected;
            return (
              <label
                key={course._id}
                className={`admin-courses__prereq-row${isSelected ? ' is-selected' : ''}${isMaxReached ? ' is-disabled' : ''}`}
              >
                <input
                  type="checkbox"
                  checked={isSelected}
                  disabled={isMaxReached}
                  onChange={(event) => togglePrerequisite(course.courseCode, event.target.checked)}
                />
                <span className="admin-courses__prereq-cell-code">{course.courseCode}</span>
                <span className="admin-courses__prereq-cell-name">{course.courseName}</span>
                <span className="admin-courses__prereq-cell-meta">
                  {course.creditHours ? `${course.creditHours} Cr` : ''}
                  {course.recommendedSemester?.length ? ` • Semester ${course.recommendedSemester.join(',')}` : ''}
                </span>
              </label>
            );
          })}
          {availablePrerequisites.length === 0 && (
            <div className="admin-courses__prereq-empty">
              {prerequisiteQuery ? 'No matching courses found.' : 'No eligible courses available with lower codes.'}
            </div>
          )}
        </div>
      </section>
      {formError && <div className="admin-courses__form-error" role="alert" style={{ whiteSpace: 'pre-line' }}>{formError}</div>}
      <div className="admin-courses__modal-actions">
        <button
          type="button"
          className="admin-courses__secondary"
          onClick={() => {
            if (isFormPage) navigate('/admin/courses');
            else closeModal();
          }}
          disabled={saving}
        >
          Cancel
        </button>
        <button type="submit" className="admin-courses__submit" disabled={saving}>
          {saving ? 'Saving…' : modalType === 'create' ? 'Create Course' : 'Save Changes'}
        </button>
      </div>
    </form>
  );

  return (
    <div className="admin-courses">
      <header className="admin-courses__heading">
        <div>
          <p>Academic</p>
          <h2>{isCreatePage ? 'Create New Course' : isEditPage ? 'Edit Course' : 'Course Catalog'}</h2>
        </div>
        {!isFormPage && user?.role === 'administrator' ? (
          <div className="admin-courses__heading-actions">
            <button
              type="button"
              className="admin-courses__import"
              onClick={() => {
                setActionError('');
                setIsImportModalOpen(true);
              }}
            >
              Import Courses
            </button>
            <button type="button" className="admin-courses__create" onClick={openCreatePage}>
              Create New Course
            </button>
          </div>
        ) : null}
      </header>

      {isFormPage ? (
        <section className="admin-courses__create-page-card" aria-label={isCreatePage ? 'New course details' : 'Edit course details'}>
          {actionError && <div className="admin-courses__notice is-error" role="alert">{actionError}</div>}
          {isEditPage && loadError && <div className="admin-courses__notice is-error" role="alert">{loadError}</div>}
          {isEditPage && !loadError && (authLoading || loading) ? (
            <div className="admin-courses__state">Loading course details…</div>
          ) : isEditPage && (loadError || !selectedCourse) ? (
            <div className="admin-courses__modal-actions" style={{ marginTop: '16px', justifyContent: 'flex-start' }}>
              <button
                type="button"
                className="admin-courses__secondary"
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
      <section className="admin-courses__filters" aria-label="Course filters">
        <label className="admin-courses__filter-field" htmlFor="course-search">
          <span>Search Courses</span>
          <input
            id="course-search"
            type="search"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Search course code or name"
          />
        </label>
        <label className="admin-courses__filter-field" htmlFor="course-type-filter">
          <span>Course Type:</span>
          <select id="course-type-filter" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>
            <option value="all">All Types</option>
            <option value="core">Core</option>
            <option value="elective">Elective</option>
            <option value="huma">Humanities</option>
          </select>
        </label>
        <button
          type="button"
          className="admin-courses__clear"
          onClick={() => {
            setSearchTerm('');
            setTypeFilter('all');
          }}
        >
          Clear Filters
        </button>
      </section>

      {actionError && !courseToDelete && (
        <div className="admin-courses__notice is-error" role="alert">{actionError}</div>
      )}
      {loadError ? (
        <div className="admin-courses__state is-error" role="alert">
          <span>{loadError}</span>
          <button type="button" className="admin-courses__small-button" onClick={loadCourses}>Try Again</button>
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
        className={`admin-courses__modal${modalType === 'view' ? ' admin-courses__modal--details' : ''}`}
      >
        {modalType === 'view' && selectedCourse ? (
          <div className="admin-courses__view">
            <dl className="admin-courses__details-grid">
              <CourseDetail
                label="Course Code - Course Name"
                value={`${selectedCourse.courseCode || '—'} - ${selectedCourse.courseName || '—'}`}
              />
              <CourseDetail label="Course Type" value={courseTypes[selectedCourse.courseType] || selectedCourse.courseType} />
              <CourseDetail label="Faculty" value={selectedCourse.faculty} />
              <CourseDetail label="Major" value={selectedCourse.major} />
              <CourseDetail label="Offering Seasons" value={displayList(selectedCourse.offeringSeason)} />
              <CourseDetail label="Recommended Semesters" value={displayList(selectedCourse.recommendedSemester)} />
              <CourseDetail label="Credit Hours" value={selectedCourse.creditHours} />
              <CourseDetail label="Prerequisites" value={displayList(selectedCourse.prerequisites, 'None')} />
            </dl>
            <section className="admin-courses__hours">
              <h3>Weekly Contact Hours</h3>
              <dl>
                <CourseDetail label="Lecture" value={selectedCourse.lectureHours ?? 0} />
                <CourseDetail label="Tutorial" value={selectedCourse.tutorialHours ?? 0} />
                <CourseDetail label="Lab" value={selectedCourse.labHours ?? 0} />
              </dl>
            </section>
          </div>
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
                className="admin-courses__secondary"
                onClick={() => setCourseToDelete(null)}
                disabled={deleting}
              >
                Cancel
              </button>
              <button type="button" className="admin-courses__delete-confirm" onClick={handleDelete} disabled={deleting}>
                {deleting ? 'Deleting…' : 'Delete Course'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
