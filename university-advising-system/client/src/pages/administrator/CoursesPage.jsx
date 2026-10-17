import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { courseService } from '../../services/courseService';
import Table from '../../components/common/Table/Table';
import Modal from '../../components/common/Modal/Modal';
import { AuthContext } from '../../context/AuthContext';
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
  lectureHours: 0,
  tutorialHours: 0,
  labHours: 0,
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

function normalizeCourses(response) {
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.courses)) return response.courses;
  return [];
}

function displayList(value, fallback = '—') {
  return Array.isArray(value) && value.length ? value.join(', ') : fallback;
}

function CourseDetail({ label, value }) {
  return (
    <div className="admin-courses__detail">
      <dt>{label}</dt>
      <dd>{value === null || value === undefined || value === '' ? '—' : value}</dd>
    </div>
  );
}

function CourseField({ id, label, children, wide = false, group = false }) {
  if (group) {
    return (
      <div className={`admin-courses__field${wide ? ' is-wide' : ''}`}>
        <span id={`${id}-label`}>{label}</span>
        {children}
      </div>
    );
  }
  return (
    <label className={`admin-courses__field${wide ? ' is-wide' : ''}`} htmlFor={id}>
      <span>{label}</span>
      {children}
    </label>
  );
}

export default function CoursesPage() {
  const { user, loading: authLoading } = useContext(AuthContext);
  const navigate = useNavigate();
  const location = useLocation();
  const isCreatePage = location.pathname === '/admin/courses/new';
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
  const [formError, setFormError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadCourses = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      setCourses(normalizeCourses(await courseService.getAll()));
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
    }
  }, [isCreatePage]);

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

  const openEditModal = (course) => {
    setSelectedCourse(course);
    const offeringSeason = Array.isArray(course.offeringSeason)
      ? course.offeringSeason.filter((season) => seasons.includes(season))
      : [];
    const allowedSemesters = getAllowedSemesters(offeringSeason);
    setFormData({
      ...emptyCourse,
      ...course,
      recommendedSemester: Array.isArray(course.recommendedSemester)
        ? course.recommendedSemester.filter((semester) => allowedSemesters.includes(semester))
        : [],
      offeringSeason,
      prerequisites: Array.isArray(course.prerequisites) ? course.prerequisites : [],
      faculty: 'MET',
    });
    setFormError('');
    setModalType('edit');
    setIsModalOpen(true);
  };

  const closeModal = () => {
    if (!saving) setIsModalOpen(false);
  };

  const updateFormField = (event) => {
    const { name, value, type } = event.target;
    setFormData((current) => ({
      ...current,
      [name]: type === 'number' ? (value === '' ? '' : Number(value)) : value,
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
    const prerequisites = checked
      ? [...formData.prerequisites, courseCode]
      : formData.prerequisites.filter((code) => code !== courseCode);
    if (prerequisites.length > 3) {
      setFormError('Select no more than three prerequisite courses.');
      return;
    }
    setFormData((current) => ({ ...current, prerequisites }));
    setFormError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!formData.courseCode.trim() || !formData.courseName.trim()) {
      setFormError('Enter both a course code and course name.');
      return;
    }
    const normalizedCode = formData.courseCode.trim().toLowerCase();
    const normalizedName = formData.courseName.trim().toLowerCase();
    const codeChanged = !selectedCourse
      || selectedCourse.courseCode?.trim().toLowerCase() !== normalizedCode;
    const nameChanged = !selectedCourse
      || selectedCourse.courseName?.trim().toLowerCase() !== normalizedName;
    const duplicateCourse = courses.find((course) =>
      course._id !== selectedCourse?._id
      && (
        (codeChanged && course.courseCode?.trim().toLowerCase() === normalizedCode)
        || (nameChanged && course.courseName?.trim().toLowerCase() === normalizedName)
      )
    );
    if (duplicateCourse) {
      setFormError('A course with this course code or name already exists.');
      return;
    }
    if (!Number.isInteger(Number(formData.creditHours)) || Number(formData.creditHours) < 1 || Number(formData.creditHours) > 8) {
      setFormError('Credit hours must be a whole number from 1 to 8.');
      return;
    }
    const hourValues = ['lectureHours', 'tutorialHours', 'labHours'].map((field) => Number(formData[field] || 0));
    if (hourValues.some((hours) => !Number.isFinite(hours) || hours < 0)) {
      setFormError('Lecture, tutorial, and lab hours cannot be negative.');
      return;
    }
    if (hourValues.reduce((total, hours) => total + hours, 0) > Number(formData.creditHours)) {
      setFormError('The total of lecture, tutorial, and lab hours cannot exceed credit hours.');
      return;
    }
    if (formData.offeringSeason.length === 0) {
      setFormError('Select at least one offering season.');
      return;
    }
    const allowedSemesters = getAllowedSemesters(formData.offeringSeason);
    if (formData.recommendedSemester.some((semester) => !allowedSemesters.includes(Number(semester)))) {
      setFormError('Winter courses can only use odd semesters, and Spring courses can only use even semesters.');
      return;
    }
    if (formData.prerequisites.length > 3) {
      setFormError('Select no more than three prerequisite courses.');
      return;
    }

    setSaving(true);
    setFormError('');
    setActionError('');
    setNotice('');
    try {
      const submittedForm = { ...formData, faculty: 'MET' };
      if (modalType === 'create') {
        await courseService.createCourse(submittedForm);
      } else {
        await courseService.updateCourse(selectedCourse._id, submittedForm);
      }
      await loadCourses();
      if (isCreatePage) {
        setNotice('Course created successfully.');
        navigate('/admin/courses', { replace: true });
      } else {
        setIsModalOpen(false);
        setNotice('Course updated successfully.');
      }
    } catch (err) {
      console.error('Course save error:', err);
      setFormError(err.response?.data?.message || 'Could not save this course. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!courseToDelete) return;
    setDeleting(true);
    setActionError('');
    setNotice('');
    try {
      await courseService.deleteCourse(courseToDelete._id);
      await loadCourses();
      setNotice(`${courseToDelete.courseCode} was removed from the course catalog.`);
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
    { key: 'creditHours', title: 'Credits', align: 'center' },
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
      render: (_, course) => (
        <div className="admin-courses__row-actions">
          {user?.role === 'administrator' && (
            <>
              <button type="button" className="admin-courses__small-button is-primary" onClick={() => openEditModal(course)}>
                Edit
              </button>
              <button
                type="button"
                className="admin-courses__small-button is-danger"
                onClick={() => {
                  setActionError('');
                  setNotice('');
                  setCourseToDelete(course);
                }}
              >
                Delete
              </button>
            </>
          )}
        </div>
      ),
    },
  ];

  const modalTitle = modalType === 'create'
    ? 'Create Course'
    : modalType === 'edit'
      ? `Edit ${selectedCourse?.courseCode || 'Course'}`
      : `${selectedCourse?.courseCode || 'Course'} Details`;
  const isSummerOnly = formData.offeringSeason.length === 1 && formData.offeringSeason[0] === 'Summer';
  const courseForm = (
    <form className="admin-courses__form" onSubmit={handleSubmit} noValidate>
      <p className="admin-courses__modal-intro">Add course information and scheduling recommendations.</p>
      <div className="admin-courses__form-grid">
        <CourseField id="course-code" label="Course Code">
          <input id="course-code" name="courseCode" value={formData.courseCode} onChange={updateFormField} placeholder="e.g. CSEN 401" />
        </CourseField>
        <CourseField id="course-name" label="Course Name">
          <input id="course-name" name="courseName" value={formData.courseName} onChange={updateFormField} placeholder="Course name" />
        </CourseField>
        <CourseField id="credit-hours" label="Credit Hours">
          <input id="credit-hours" type="number" min="1" max="8" step="1" name="creditHours" value={formData.creditHours} onChange={updateFormField} />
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
        <CourseField id="offering-seasons" label="Offering Seasons (select all that apply)" wide group>
          <details
            id="offering-seasons"
            className="admin-courses__prerequisite-dropdown"
            aria-labelledby="offering-seasons-label"
          >
            <summary>
              {formData.offeringSeason.length ? formData.offeringSeason.join(', ') : 'Select offering seasons'}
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
        <CourseField id="recommended-semesters" label="Recommended Semesters (select all that apply)" wide group>
          <details
            id="recommended-semesters"
            className={`admin-courses__prerequisite-dropdown${isSummerOnly ? ' is-disabled' : ''}`}
            aria-labelledby="recommended-semesters-label"
          >
            <summary onClick={(event) => {
              if (isSummerOnly) event.preventDefault();
            }}>
              {isSummerOnly
                ? 'Not required for Summer'
                : formData.recommendedSemester.length
                  ? formData.recommendedSemester.join(', ')
                  : 'Select recommended semesters'}
            </summary>
            {!isSummerOnly && (
              <div className="admin-courses__prerequisite-options">
                {getAllowedSemesters(formData.offeringSeason).map((semester) => (
                  <label key={semester}>
                    <input
                      type="checkbox"
                      checked={formData.recommendedSemester.includes(semester)}
                      onChange={(event) => toggleRecommendedSemester(semester, event.target.checked)}
                    />
                    <span>{semester}</span>
                  </label>
                ))}
                {getAllowedSemesters(formData.offeringSeason).length === 0 && (
                  <span className="admin-courses__prerequisite-empty">Select a season first.</span>
                )}
              </div>
            )}
          </details>
          <small className="admin-courses__field-hint">
            Winter uses odd semesters; Spring uses even semesters. Summer does not require a semester.
          </small>
        </CourseField>
        <CourseField id="prerequisites" label="Prerequisites (up to 3 courses)" wide group>
          <details
            id="prerequisites"
            className="admin-courses__prerequisite-dropdown"
            aria-labelledby="prerequisites-label"
          >
            <summary>
              {formData.prerequisites.length
                ? `${formData.prerequisites.length} course${formData.prerequisites.length === 1 ? '' : 's'} selected`
                : 'Select prerequisite courses'}
            </summary>
            <div className="admin-courses__prerequisite-options">
              {courses
                .filter((course) => course._id !== selectedCourse?._id)
                .map((course) => (
                  <label key={course._id}>
                    <input
                      type="checkbox"
                      checked={formData.prerequisites.includes(course.courseCode)}
                      disabled={
                        formData.prerequisites.length >= 3
                        && !formData.prerequisites.includes(course.courseCode)
                      }
                      onChange={(event) => togglePrerequisite(course.courseCode, event.target.checked)}
                    />
                    <span>{course.courseCode} — {course.courseName}</span>
                  </label>
                ))}
              {courses.filter((course) => course._id !== selectedCourse?._id).length === 0 && (
                <span className="admin-courses__prerequisite-empty">No other courses are available.</span>
              )}
            </div>
          </details>
          <small className="admin-courses__field-hint">Choose zero to three existing courses.</small>
        </CourseField>
      </div>
      <section className="admin-courses__hours">
        <h3>Weekly Contact Hours</h3>
        <div className="admin-courses__hours-grid">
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
                onChange={updateFormField}
              />
            </CourseField>
          ))}
        </div>
      </section>
      {formError && <div className="admin-courses__form-error" role="alert">{formError}</div>}
      <div className="admin-courses__modal-actions">
        <button
          type="button"
          className="admin-courses__secondary"
          onClick={() => {
            if (isCreatePage) navigate('/admin/courses');
            else closeModal();
          }}
          disabled={saving}
        >
          Cancel
        </button>
        <button type="submit" className="admin-courses__submit" disabled={saving}>
          {saving ? 'Saving…' : isCreatePage ? 'Create Course' : 'Save Changes'}
        </button>
      </div>
    </form>
  );

  return (
    <div className="admin-courses">
      <header className="admin-courses__heading">
        <div>
          <p>Academic</p>
          <h2>{isCreatePage ? 'Add Course' : 'Course Catalog'}</h2>
          <span>
            {isCreatePage
              ? 'Add a course to the catalog and define its scheduling details.'
              : 'Browse and maintain the courses available in the scheduling system.'}
          </span>
        </div>
        {!isCreatePage && user?.role === 'administrator' ? (
          <button type="button" className="admin-courses__create" onClick={openCreatePage}>
            Add Course
          </button>
        ) : null}
      </header>

      {isCreatePage ? (
        <section className="admin-courses__create-page-card" aria-label="New course details">
          {courseForm}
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
            placeholder="Search by course code or name"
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

      {notice && <div className="admin-courses__notice is-success" role="status">{notice}</div>}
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
        isOpen={isModalOpen && !isCreatePage}
        onClose={closeModal}
        title={modalTitle}
        className="admin-courses__modal"
      >
        {modalType === 'view' && selectedCourse ? (
          <div className="admin-courses__view">
            <p className="admin-courses__modal-intro">Course information and academic placement</p>
            <dl className="admin-courses__details-grid">
              <CourseDetail label="Course Code" value={selectedCourse.courseCode} />
              <CourseDetail label="Course Name" value={selectedCourse.courseName} />
              <CourseDetail label="Credit Hours" value={selectedCourse.creditHours} />
              <CourseDetail label="Course Type" value={courseTypes[selectedCourse.courseType] || selectedCourse.courseType} />
              <CourseDetail label="Faculty" value={selectedCourse.faculty} />
              <CourseDetail label="Major" value={selectedCourse.major} />
              <CourseDetail label="Recommended Semesters" value={displayList(selectedCourse.recommendedSemester)} />
              <CourseDetail label="Offering Seasons" value={displayList(selectedCourse.offeringSeason)} />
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
            <div className="admin-courses__modal-actions">
              <button type="button" className="admin-courses__secondary" onClick={closeModal}>Close</button>
            </div>
          </div>
        ) : courseForm}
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
