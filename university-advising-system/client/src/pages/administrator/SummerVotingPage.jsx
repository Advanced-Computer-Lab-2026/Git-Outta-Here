
import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import Table from '../../components/common/Table/Table';
import MessageSlot from '../../components/common/Toast/MessageSlot';
import { useToast } from '../../context/ToastContext';
import { TrashIcon } from '../../components/common/Icons/Icons';
import './adminCourses.css';
import './adminOfferings.css';
import './adminTerms.css';
import './summerVoting.css';

export default function SummerVotingPage() {
  const navigate = useNavigate();
  const { showSuccess, showError } = useToast();

  const [courses, setCourses] = useState([]);
  const [selectedCourses, setSelectedCourses] = useState([]);
  const [showCourseDropdown, setShowCourseDropdown] = useState(false);
  const [courseSearch, setCourseSearch] = useState('');
  const [showSelectedCourses, setShowSelectedCourses] = useState(false);
  const [viewingRound, setViewingRound] = useState(null);
  const [rounds, setRounds] = useState([]);

  const [form, setForm] = useState({
    term: 'Summer 2026',
    startDate: '',
    endDate: '',
    minVotes: 10,
  });

  const [error, setError] = useState('');
  const [roundsError, setRoundsError] = useState('');
 const [loading, setLoading] = useState(false);
const [roundsLoading, setRoundsLoading] = useState(true);
const [deletingId, setDeletingId] = useState(null);

const [editingRound, setEditingRound] = useState(null);
const [editForm, setEditForm] = useState({
  startDate: '',
  endDate: '',
  minVotes: 10,
});
const [editSaving, setEditSaving] = useState(false);

  const courseById = useMemo(() => {
    const map = {};

    (Array.isArray(courses) ? courses : []).forEach(c => {
      if (c && c._id) map[c._id] = c;
    });

    return map;
  }, [courses]);

  const filteredCourses = useMemo(() => {
    const search = courseSearch.trim().toLowerCase();

    if (!search) return courses;

    return courses.filter(course =>
      `${course.courseCode || ''} ${course.courseName || ''}`
        .toLowerCase()
        .includes(search)
    );
  }, [courses, courseSearch]);

  const loadRounds = async () => {
    setRoundsLoading(true);
    setRoundsError('');

    try {
      const res = await api.get('/summer/voting/rounds');
      const data = res.data?.data || res.data || [];

      setRounds(Array.isArray(data) ? data : (data.rounds || []));
    } catch (err) {
      setRoundsError(
        err.response?.data?.message || 'Could not load voting rounds.'
      );
    } finally {
      setRoundsLoading(false);
    }
  };

  useEffect(() => {
    api.get('/courses')
      .then(r => setCourses(r.data.data || r.data))
      .catch(console.error);

    loadRounds();
  }, []);

  const toggleCourseSelection = (courseId) => {
    setSelectedCourses(prev => {
      if (prev.includes(courseId)) {
        return prev.filter(id => id !== courseId);
      }

      return [...prev, courseId];
    });
  };

  const removeSelectedCourse = (courseId) => {
    setSelectedCourses(prev =>
      prev.filter(id => id !== courseId)
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!selectedCourses.length) {
      return setError('Select at least one course');
    }

    setLoading(true);

    try {
      await api.post('/summer/voting/launch', {
        ...form,
        candidateCourses: selectedCourses,
      });

      showSuccess('Voting round launched successfully.', 'Success');
      await loadRounds();

      setSelectedCourses([]);
      setShowSelectedCourses(false);
      setShowCourseDropdown(false);
      setCourseSearch('');
      setForm({ ...form, startDate: '', endDate: '' });
    } catch (err) {
      setError(err.response?.data?.message || 'Launch failed');
      showError(err.response?.data?.message || 'Launch failed');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm(
      'Are you sure you want to delete this voting round? This cannot be undone.'
    )) {
      return;
    }

    setDeletingId(id);

    try {
      await api.delete(`/summer/voting/rounds/${id}`);
      showSuccess('Voting round deleted.', 'Success');
      await loadRounds();
    } catch (err) {
      showError(
        err.response?.data?.message || 'Failed to delete round.'
      );
    } finally {
      setDeletingId(null);
    }
  };
const toDateInput = (value) => {
  if (!value) return '';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '';

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const values = {};

  parts.forEach(part => {
    values[part.type] = part.value;
  });

  return `${values.year}-${values.month}-${values.day}`;
};

const openEditModal = (round) => {
  setEditingRound(round);

  setEditForm({
    startDate: toDateInput(round.startDate),
    endDate: toDateInput(round.endDate),
    minVotes: round.minVotes ?? 10,
  });
};

const handleUpdateRound = async (e) => {
  e.preventDefault();

  if (!editingRound) return;

  setEditSaving(true);

  try {
    await api.patch(`/summer/voting/rounds/${editingRound._id}`, {
      startDate: editForm.startDate,
      endDate: editForm.endDate,
      minVotes: Number(editForm.minVotes),
    });

    showSuccess('Voting round updated successfully.', 'Success');

    setEditingRound(null);
    await loadRounds();
  } catch (err) {
    showError(
      err.response?.data?.message || 'Failed to update voting round.'
    );
  } finally {
    setEditSaving(false);
  }
};
const formatDate = (val) => {
  if (!val) return '—';

  const date = new Date(val);

  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleDateString('en-GB', {
        timeZone: 'Africa/Cairo',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
    });
};

  const getRoundStatus = (round) => {
    const now = new Date();
    const startDate = new Date(round.startDate);
    const endDate = new Date(round.endDate);

    if (round.status === 'Closed' || now >= endDate) return 'Closed';
    if (now < startDate) return 'Scheduled';

    return 'Open';
  };

  const columns = [
    {
      key: 'term',
      title: 'Term',
      render: (value) => (
        <span className="admin-terms__name">{value}</span>
      ),
    },
    {
      key: 'status',
      title: 'Status',
        render: (_, round) => {
  const status = getRoundStatus(round);
  const statusClass = status.toLowerCase();

  return (
    <span className={`admin-terms__status is-${statusClass}`}>
      <span aria-hidden="true" />
      {status}
    </span>
  );
},
    },
    {
      key: 'dates',
      title: 'Voting Period',
      render: (_, round) =>
        `${formatDate(round.startDate)} – ${formatDate(round.endDate)}`,
    },
    {
      key: 'minVotes',
      title: 'Min Votes',
      render: (_, round) => round.minVotes ?? 10,
    },
   {
  key: 'courses',
  title: 'Candidate Courses',
  render: (_, round) => {
    const count = Array.isArray(round.candidateCourses)
      ? round.candidateCourses.length
      : 0;

    return (
      <button
        type="button"
       className="summer-voting__table-view-btn"
        onClick={() => setViewingRound(round)}
        disabled={count === 0}
      >
        View Courses ({count})
      </button>
    );
  },
},
  {
  key: 'actions',
  title: 'Actions',
  nowrap: true,
  render: (_, round) => {
    const status = getRoundStatus(round);
    const canEdit = status !== 'Closed';

    return (
      <div className="admin-terms__row-actions">
        {canEdit && (
          <button
            type="button"
            className="icon-btn"
            title="Edit Voting Round"
            aria-label="Edit Voting Round"
            onClick={() => openEditModal(round)}
          >
            ✎
          </button>
        )}

        <button
          type="button"
          className="icon-btn"
          title="Delete Voting Round"
          aria-label="Delete Voting Round"
          disabled={deletingId === round._id}
          onClick={() => handleDelete(round._id)}
        >
          <TrashIcon />
        </button>
      </div>
    );
  }
},
  ];

  return (
   <div className="admin-terms summer-voting-page">
    <section className="admin-terms__form-card">
        <form className="admin-courses__form" onSubmit={handleSubmit}>

          <div className="admin-courses__form-grid offering-form-modal__div-2">
            <div className="admin-courses__field">
              <span className="term-form__label">Term</span>
             <input
  type="text"
  value={form.term}
  className="admin-slot-modal__filter-input"
  disabled
/>
            </div>

            <div className="admin-courses__field">
              <span className="term-form__label">Candidate Courses</span>

              <div className="summer-voting__course-picker">
                <button
                  type="button"
                  className={`summer-voting__course-picker-trigger${showCourseDropdown ? ' is-open' : ''}`}
                  onClick={() => setShowCourseDropdown(prev => !prev)}
                  aria-expanded={showCourseDropdown}
                >
                  <span>
                    {selectedCourses.length
                      ? `${selectedCourses.length} course(s) selected`
                      : 'Select candidate courses'}
                  </span>

                  <span className="summer-voting__picker-arrow">
                    {showCourseDropdown ? '▲' : '▼'}
                  </span>
                </button>

                {showCourseDropdown && (
                  <div className="summer-voting__course-menu">
                    <div className="summer-voting__course-search">
                      <input
                        type="text"
                        value={courseSearch}
                        onChange={e => setCourseSearch(e.target.value)}
                        placeholder="Search courses..."
                        autoFocus
                      />
                    </div>

                    <div className="summer-voting__course-options">
                      {filteredCourses.length > 0 ? (
                        filteredCourses.map(course => {
                          const isSelected = selectedCourses.includes(course._id);

                          return (
                            <button
                              type="button"
                              key={course._id}
                              className={`summer-voting__course-option${isSelected ? ' is-selected' : ''}`}
                              onClick={() => toggleCourseSelection(course._id)}
                            >
                              <span>{course.courseCode} — {course.courseName}</span>

                              {isSelected && (
                                <span className="summer-voting__course-selected-mark">
                                  ✓
                                </span>
                              )}
                            </button>
                          );
                        })
                      ) : (
                        <div className="summer-voting__no-courses">
                          No matching courses found.
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
              className="summer-voting__table-view-btn"
                onClick={() => setShowSelectedCourses(true)}
              >
                View All Selected Courses ({selectedCourses.length})
              </button>
            </div>
          </div>

        <div className="admin-courses__form-grid offering-form-modal__div-2">
            <div className="admin-courses__field">
              <span className="term-form__label">Voting Start</span>
              <input
                type="date"
                value={form.startDate}
                onChange={e => setForm({ ...form, startDate: e.target.value })}
                className="admin-slot-modal__filter-input"
              />
            </div>

            <div className="admin-courses__field">
              <span className="term-form__label">Voting End</span>
              <input
                type="date"
                value={form.endDate}
                min={form.startDate || undefined}
                onChange={e => setForm({ ...form, endDate: e.target.value })}
                className="admin-slot-modal__filter-input"
              />
            </div>
          </div>

        <div className="admin-courses__form-grid offering-form-modal__div-2">
            <div className="admin-courses__field">
              <span className="term-form__label">Minimum Votes</span>
              <input
                type="number"
                min="1"
                value={form.minVotes}
                onChange={e =>
                  setForm({ ...form, minVotes: Number(e.target.value) })
                }
                className="admin-slot-modal__filter-input"
              />
            </div>
          </div>

          {error && (
          <div className="admin-courses__form-error">
  {error}
</div>
          )}

      <div className="admin-courses__modal-actions">
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => navigate(-1)}
            >
              Cancel
            </button>

            <button
              type="submit"
              className="btn btn--accent"
              disabled={loading}
            >
              {loading ? 'Launching...' : 'Launch Voting'}
            </button>
          </div>
        </form>
      </section>

      <MessageSlot inline />

      {roundsLoading ? (
        <div className="admin-terms__loading">
          Loading voting rounds...
        </div>
      ) : roundsError ? (
        <div className="admin-terms__notice is-error" role="alert">
          {roundsError}
        </div>
      ) : (
        <Table
          columns={columns}
          data={rounds}
          keyField="_id"
          className="admin-terms__table"
          emptyMessage="No voting rounds yet."
        />
      )}
      {/* VIEW CANDIDATE COURSES POPUP */}
      {viewingRound && (
        <div
          className="summer-voting__modal-overlay"
          onClick={() => setViewingRound(null)}
        >
          <div
            className="summer-voting__modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="view-round-courses-title"
            onClick={e => e.stopPropagation()}
          >
            <div className="summer-voting__modal-header">
              <div>
                <h3 id="view-round-courses-title">
                  Candidate Courses
                </h3>
                <p>
                  {viewingRound.term} · {viewingRound.candidateCourses?.length || 0} course(s)
                </p>
              </div>

              <button
                type="button"
                className="summer-voting__modal-close"
                onClick={() => setViewingRound(null)}
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <div className="summer-voting__modal-content">
              {Array.isArray(viewingRound.candidateCourses) &&
              viewingRound.candidateCourses.length > 0 ? (
                viewingRound.candidateCourses.map((raw, idx) => {
                  const course =
                    typeof raw === 'string'
                      ? courseById[raw]
                      : raw;

                  if (!course) return null;

                  return (
                    <div
                      key={course._id || idx}
                      className="summer-voting__modal-course"
                    >
                      <div>
                        <strong>{course.courseCode}</strong>
                        <span>{course.courseName}</span>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="summer-voting__modal-empty">
                  <p>No candidate courses found.</p>
                </div>
              )}
            </div>

            <div className="summer-voting__modal-footer">
              <button
                type="button"
                className="btn btn--accent"
                onClick={() => setViewingRound(null)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {showSelectedCourses && (
        <div
          className="summer-voting__modal-overlay"
          onClick={() => setShowSelectedCourses(false)}
        >
          <div
            className="summer-voting__modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="summer-voting-modal-title"
            onClick={e => e.stopPropagation()}
          >
            <div className="summer-voting__modal-header">
              <div>
                <h3 id="summer-voting-modal-title">
                  Selected Candidate Courses
                </h3>
                <p>
                  {selectedCourses.length} course(s) selected for this voting round
                </p>
              </div>

              <button
                type="button"
                className="summer-voting__modal-close"
                onClick={() => setShowSelectedCourses(false)}
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <div className="summer-voting__modal-content">
              {selectedCourses.length === 0 ? (
                <div className="summer-voting__modal-empty">
                  <p>No courses selected yet.</p>
                  <span>Close this window and select courses from the dropdown.</span>
                </div>
              ) : (
                selectedCourses.map(courseId => {
                  const course = courseById[courseId];

                  if (!course) return null;

                  return (
                    <div
                      key={courseId}
                      className="summer-voting__modal-course"
                    >
                      <div>
                        <strong>{course.courseCode}</strong>
                        <span>{course.courseName}</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeSelectedCourse(courseId)}
                        aria-label={`Remove ${course.courseCode}`}
                        title="Remove course"
                      >
                        ×
                      </button>
                    </div>
                  );
                })
              )}
            </div>

                    <div className="summer-voting__modal-footer">
              <button
                type="button"
                className="btn btn--accent"
                onClick={() => setShowSelectedCourses(false)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT VOTING ROUND POPUP */}
      {editingRound && (
        <div
          className="summer-voting__modal-overlay"
          onClick={() => !editSaving && setEditingRound(null)}
        >
          <div
            className="summer-voting__modal summer-voting__edit-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-voting-title"
            onClick={e => e.stopPropagation()}
          >
            <div className="summer-voting__modal-header">
              <div>
                <h3 id="edit-voting-title">Edit Voting Round</h3>
                <p>{editingRound.term}</p>
              </div>

              <button
                type="button"
                className="summer-voting__modal-close"
                disabled={editSaving}
                onClick={() => setEditingRound(null)}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleUpdateRound}>
              <div className="summer-voting__edit-fields">
                <div className="admin-courses__field">
                  <label htmlFor="edit-voting-start">Voting Start</label>
                  <input
                    id="edit-voting-start"
                    className="admin-slot-modal__filter-input"
                    type="date"
                    value={editForm.startDate}
                    onChange={e =>
                      setEditForm({ ...editForm, startDate: e.target.value })
                    }
                    required
                  />
                </div>

                <div className="admin-courses__field">
                  <label htmlFor="edit-voting-end">Voting Deadline</label>
                  <input
                    id="edit-voting-end"
                    className="admin-slot-modal__filter-input"
                    type="date"
                    min={editForm.startDate || undefined}
                    value={editForm.endDate}
                    onChange={e =>
                      setEditForm({ ...editForm, endDate: e.target.value })
                    }
                    required
                  />
                </div>

                <div className="admin-courses__field">
                  <label htmlFor="edit-voting-min-votes">Minimum Votes</label>
                  <input
                    id="edit-voting-min-votes"
                    className="admin-slot-modal__filter-input"
                    type="number"
                    min="1"
                    value={editForm.minVotes}
                    onChange={e =>
                      setEditForm({ ...editForm, minVotes: e.target.value })
                    }
                    required
                  />
                </div>
              </div>

              <div className="summer-voting__modal-footer">
                <button
                  type="button"
                  className="btn btn--secondary"
                  disabled={editSaving}
                  onClick={() => setEditingRound(null)}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="btn btn--accent"
                  disabled={editSaving}
                >
                  {editSaving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}