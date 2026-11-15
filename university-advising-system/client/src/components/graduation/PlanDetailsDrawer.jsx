import React, { useEffect, useId, useRef, useState } from 'react';
import { graduationService } from '../../services/graduationService';
import {
  STATUS_META,
  advisorName,
  formatDate,
  pluralize,
  studentName
} from '../../utils/graduationFormat';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Read-only view of one graduation plan: who and when, the Coordinator's response, and the term-by-term roadmap.
// `preview` is the row the user clicked, so the heading appears at once while the courses load.
export default function PlanDetailsDrawer({ planId, preview, role, onClose }) {
  const titleId = useId();
  const drawerRef = useRef(null);
  const closeRef = useRef(null);
  const [plan, setPlan] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    graduationService
      .getPlanById(planId, controller.signal)
      .then((data) => setPlan(data))
      .catch((err) => {
        if (controller.signal.aborted || err?.code === 'ERR_CANCELED') return;
        setError(
          err?.response?.status && err.response.status < 500
            ? err.response?.data?.message || 'This plan could not be opened.'
            : "Couldn't load the plan. Check your connection and try again."
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [planId, attempt]);

  // Keyboard: Esc closes, Tab stays inside the panel; the page behind does not scroll
  useEffect(() => {
    closeRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !drawerRef.current) return;
      const items = [...drawerRef.current.querySelectorAll(FOCUSABLE)];
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  const shown = plan || preview;
  const meta = STATUS_META[shown?.status] || { label: shown?.status || '', tone: 'draft' };
  const student = shown?.student;
  const showAdvisor = role !== 'ADVISOR';

  return (
    <div
      className="gp-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside ref={drawerRef} className="gp-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="gp-drawer-head">
          <div>
            <h2 id={titleId}>{shown ? studentName(shown) : 'Graduation plan'}</h2>
            <span className="gp-sub">
              {[student?.studentId, student?.major, student?.currentSemester ? `Semester ${student.currentSemester}` : null]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </div>
          {shown?.status && <span className={`gp-status gp-status--${meta.tone}`}>{meta.label}</span>}
        </header>

        <div className="gp-drawer-body" aria-busy={loading}>
          {shown && (
            <dl className="gp-rows">
              {showAdvisor && (
                <div className="gp-row">
                  <dt>Advisor</dt>
                  <dd>
                    {advisorName(shown)}
                    {shown.advisor?.user?.email && <span className="gp-sub">{shown.advisor.user.email}</span>}
                  </dd>
                </div>
              )}
              <div className="gp-row">
                <dt>{shown.status === 'DRAFT' ? 'Last updated' : 'Submitted'}</dt>
                <dd>{formatDate(shown.submittedOn || shown.submittedAt || shown.updatedAt)}</dd>
              </div>
              <div className="gp-row">
                <dt>Remaining credits</dt>
                <dd>{shown.totalRemainingCredits ?? 0}</dd>
              </div>
              <div className="gp-row">
                <dt>Terms</dt>
                <dd>{(shown.plannedTerms || []).length}</dd>
              </div>
            </dl>
          )}

          {shown?.coordinatorResponse && (
            <div className="gp-response">
              <strong>Coordinator&apos;s response</strong>
              {shown.coordinatorResponse}
            </div>
          )}

          <h3 className="gp-section-title">Graduation roadmap</h3>

          {error && (
            <div className="gp-error" role="alert">
              <span>{error}</span>
              <button type="button" className="gp-btn" onClick={() => setAttempt((n) => n + 1)}>
                Try again
              </button>
            </div>
          )}

          {loading && !plan && !error && (
            <div aria-label="Loading the plan">
              {[0, 1].map((i) => (
                <div key={i} className="gp-term">
                  <span className="gp-skeleton" style={{ width: '40%' }} />
                  <span className="gp-skeleton gp-skeleton--short" />
                  <span className="gp-skeleton gp-skeleton--short" style={{ width: '70%' }} />
                </div>
              ))}
            </div>
          )}

          {plan && (plan.plannedTerms || []).length === 0 && <p className="gp-note">This plan has no terms.</p>}

          {plan &&
            (plan.plannedTerms || []).map((term) => {
              const courses = term.courses || [];
              const credits = term.totalCredits || courses.reduce((sum, c) => sum + (c.creditHours || 0), 0);
              return (
                <section key={`${term.termName}-${term.termSeason}`} className="gp-term">
                  <div className="gp-term-head">
                    <h3>{term.termName}</h3>
                    <span>
                      {pluralize(courses.length, 'course')} · {pluralize(credits, 'credit')}
                    </span>
                  </div>
                  {courses.length === 0 && <p className="gp-note">No courses in this term.</p>}
                  {courses.map((c) => {
                    const name = c.course?.courseName;
                    return (
                      <div key={`${term.termName}-${c.courseCode}`} className="gp-course">
                        <span>
                          <span className="gp-strong">{c.courseCode}</span>
                          {name ? ` ${name}` : ''}
                          {c.isExitExam && <small> · Exit exam</small>}
                        </span>
                        <small>{pluralize(c.creditHours || 0, 'credit')}</small>
                      </div>
                    );
                  })}
                </section>
              );
            })}
        </div>

        <footer className="gp-drawer-foot">
          <button type="button" ref={closeRef} className="gp-btn" onClick={onClose}>
            Close
          </button>
        </footer>
      </aside>
    </div>
  );
}
