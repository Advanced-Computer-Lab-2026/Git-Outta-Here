
    import React, { useEffect, useState } from 'react';
    import api from '../../services/api';
    import '../../components/schedule/adminSchedule.css';
    import './studentSummer.css';
    import './studentSummerRegistration.css';
    export default function StudentSummerVoting() {
      const [round, setRound] = useState(null);
      const [selected, setSelected] = useState([]);
      const [saving, setSaving] = useState(false);
      const [loading, setLoading] = useState(true);
      const [error, setError] = useState('');
      const [success, setSuccess] = useState('');

      useEffect(() => {
        const loadVotingRound = async () => {
          try {
            const response = await api.get('/summer/voting/active');
            const data = response.data?.data ?? response.data;

            const activeRound = data?.round ?? data?.votingRound ?? (
              data?._id ? data : null
            );

            if (!activeRound?._id) {
              setRound(null);
              return;
            }

            setRound(activeRound);

          const currentStudentId = data?.currentStudentId || data?.round?.currentStudentId;

            const myVote = (activeRound.votes || []).find(vote => {
              const studentId = vote.student?._id || vote.student;
              return String(studentId) === String(currentStudentId);
            });

            if (myVote) {
              setSelected(
                (myVote.votedCourses || []).map(course =>
                  String(course._id || course)
                )
              );
            }
          } catch (err) {
            setError(
              err.response?.data?.message ||
              `Could not load summer voting (${err.response?.status || 'Network Error'}).`
            );
          } finally {
            setLoading(false);
          }
        };

        loadVotingRound();
      }, []);

      const now = new Date();
    const startsAt = round ? new Date(round.startDate) : null;
    const endsAt = round ? new Date(round.endDate) : null;

    // Trust the backend status if it's a valid string, otherwise fall back to dates
    const isNotStarted = round
        ? startsAt && now < startsAt
        : false;
    const isClosed = round
        ? (round.status === 'Closed' || (endsAt && now >= endsAt))
        : false;

    const canVote = round && !isNotStarted && !isClosed;
      const toggle = (id) => {
        setSelected(prev =>
          prev.includes(id)
            ? prev.filter(courseId => courseId !== id)
            : [...prev, id]
        );

        setSuccess('');
        setError('');
      };

      const submit = async () => {
        setSaving(true);
        setError('');
        setSuccess('');

        try {
          await api.post(`/summer/voting/${round._id}/vote`, {
            courseIds: selected,
          });

          setSuccess(
            selected.length
              ? 'Your vote has been saved successfully.'
              : 'Your vote has been withdrawn successfully.'
          );
        } catch (err) {
          setError(
            err.response?.data?.message || 'Failed to save your vote.'
          );
        } finally {
          setSaving(false);
        }
      };

      if (loading) {
        return (
          <div className="student-summer">
            <div className="student-summer__state">
              Loading summer voting...
            </div>
          </div>
        );
      }

      if (error && !round) {
        return (
          <div className="student-summer">
            <div className="student-summer__state student-summer__state--error">
              <h2>Unable to Load Summer Voting</h2>
              <p>{error}</p>
            </div>
          </div>
        );
      }

   if (!round) {
  return (
    <div className="student-summer student-summer--registration">
      <div className="student-summer__card">
        <div className="student-summer__empty">
          <strong>No Summer Voting Available</strong>
          <p>There are no scheduled voting rounds at the moment.</p>
        </div>
      </div>
    </div>
  );
}

  if (isClosed) {
  return (
    <div className="student-summer student-summer--registration">
      <div className="student-summer__card">
        <div className="student-summer__header">
          <div>
            <p>Voting has ended.</p>
          </div>
        </div>

        <div className="student-summer__empty">
          <strong>Voting Has Closed</strong>
          <p>
            This voting round ended on {endsAt.toLocaleDateString()}.
            You can no longer cast or change your vote.
          </p>
        </div>
      </div>
    </div>
  );
}
 if (isNotStarted) {
  return (
    <div className="student-summer student-summer--registration">
      <div className="student-summer__card">
        <div className="student-summer__header">
          <div>
            <p>Voting hasn't started yet.</p>
          </div>
        </div>

        <div className="student-summer__empty">
          <strong>Voting Has Not Started</strong>
          <p>
            Voting opens on {startsAt.toLocaleDateString()}.
            Check back then to cast your vote.
          </p>
        </div>
      </div>
    </div>
  );
}
      const courses = Array.isArray(round.candidateCourses)
        ? round.candidateCourses
        : [];

      return (
        <div className="student-summer">
          <div className="student-summer__header">
            <div>
              <p>Choose the courses you would like to take this summer.</p>
            </div>

            <span className={`student-summer__status ${
              isClosed
                ? 'is-closed'
                : isNotStarted
                  ? 'is-scheduled'
                  : 'is-open'
            }`}>
              {isClosed ? 'Closed' : isNotStarted ? 'Scheduled' : 'Open'}
            </span>
          </div>

          <div className="student-summer__period">
            <div>
              <span>Voting starts</span>
              <strong>{startsAt.toLocaleDateString()}</strong>
            </div>

            <div>
              <span>Voting ends</span>
              <strong>{endsAt.toLocaleDateString()}</strong>
            </div>

            <div>
              <span>Minimum votes per course to be considered</span>
              <strong>{round.minVotes ?? 10}</strong>
            </div>
          </div>

          {isNotStarted && (
            <div className="student-summer__notice">
              Voting has not started yet. You can return on{' '}
              {startsAt.toLocaleDateString()} to cast your vote.
            </div>
          )}

          {isClosed && (
            <div className="student-summer__notice">
              This voting round has closed. Your selections can no longer be changed.
            </div>
          )}

          {error && (
            <div className="student-summer__message is-error" role="alert">
              {error}
            </div>
          )}

          {success && (
            <div className="student-summer__message is-success" role="status">
              {success}
            </div>
          )}

          <div className="student-summer__section-heading">
            <div>
              <h2>Candidate Courses</h2>
              <p>Select the courses you would like to see offered.</p>
            </div>

            <span>{selected.length} selected</span>
          </div>

          {courses.length === 0 ? (
            <div className="student-summer__state">
              No candidate courses were added to this voting round.
            </div>
          ) : (
            <div className="student-summer__grid">
              {courses.map(course => {
                const courseId = String(course._id);
                const isSelected = selected.includes(courseId);

                return (
                  <button
                    type="button"
                    key={courseId}
                    disabled={!canVote}
                    className={`student-summer__course ${
                      isSelected ? 'is-selected' : ''
                    }`}
                    onClick={() => toggle(courseId)}
                  >
                    <span className="student-summer__course-check">
                      {isSelected ? '✓' : '+'}
                    </span>

                    <span className="student-summer__course-code">
                      {course.courseCode}
                    </span>

                    <strong>{course.courseName}</strong>

                    <span className="student-summer__course-hours">
                      {course.creditHours} Credit Hours
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {canVote && courses.length > 0 && (
            <div className="student-summer__actions">
              <p>
                You can select multiple courses. Submitting an empty selection
                withdraws your previous vote.
              </p>

              <button
                type="button"
                className="btn btn--accent"
                onClick={submit}
                disabled={saving}
              >
                {saving ? 'Saving...' : 'Submit Vote'}
              </button>
            </div>
          )}
        </div>
      );
    }
