import React, { useEffect, useId, useRef, useState } from 'react';
import { graduationService } from '../../services/graduationService';
import './PlanDetailsDrawer.css';
import {
  advisorName,
  displayStatus,
  formatDate,
  pluralize,
  studentName
} from '../../utils/graduationFormat';

const NOTE_LIMIT = 1000;

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Read-only view of one graduation plan: who and when, the Coordinator's response, and the term-by-term roadmap.
// `preview` is the row the user clicked, so the heading appears at once while the courses load.
export default function PlanDetailsDrawer({ planId, preview, role, onClose, onDecided }) {
  const titleId = useId();
  const drawerRef = useRef(null);
  const closeRef = useRef(null);
  const [plan, setPlan] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);

  // Req. 113: the Coordinator's decision
  const [note, setNote] = useState('');
  const [pendingDecision, setPendingDecision] = useState(null); // 'ACCEPTED' | 'REJECTED' awaiting confirmation
  const [saving, setSaving] = useState(false);
  const [decisionError, setDecisionError] = useState(null);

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
  const meta = displayStatus(shown);
  const student = shown?.student;
  const showAdvisor = role !== 'ADVISOR';
  const canDecide = role === 'COORDINATOR' && plan?.status === 'SUBMITTED';

  const askToDecide = (decision) => {
    if (!note.trim()) {
      setDecisionError('Add a response note before you decide. The advisor and student will see it.');
      return;
    }
    setDecisionError(null);
    setPendingDecision(decision);
  };

  const submitDecision = async () => {
    setSaving(true);
    setDecisionError(null);
    try {
      const updated = await graduationService.decidePlan(plan._id, { decision: pendingDecision, note: note.trim() });
      onDecided?.(pendingDecision, updated);
      onClose();
    } catch (err) {
      setPendingDecision(null);
      setDecisionError(
        err?.response?.status && err.response.status < 500
          ? err.response?.data?.message || 'The decision could not be saved.'
          : "Couldn't save the decision. Check your connection and try again."
      );
      setSaving(false);
    }
  };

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
              <strong>{shown.status === 'DRAFT' ? 'Returned by the Coordinator' : "Coordinator's response"}</strong>
              {shown.coordinatorResponse}
            </div>
          )}

          {plan?.decisionHistory?.length > 1 && (
            <div className="gp-history">
              <strong>Earlier decisions</strong>
              <ul>
                {[...plan.decisionHistory].reverse().slice(1).map((entry) => (
                  <li key={`${entry.decidedAt}-${entry.decision}`}>
                    <span className={`gp-status gp-status--${entry.decision === 'ACCEPTED' ? 'accepted' : 'rejected'}`}>
                      {entry.decision === 'ACCEPTED' ? 'Accepted' : 'Rejected'}
                    </span>
                    <span className="gp-sub">{formatDate(entry.decidedAt)}</span>
                    <span>{entry.note}</span>
                  </li>
                ))}
              </ul>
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
                  <span className="gp-skeleton plan-details-drawer__span-1"/>
                  <span className="gp-skeleton gp-skeleton--short"/>
                  <span className="gp-skeleton gp-skeleton--short plan-details-drawer__span-2"/>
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
          {canDecide && (
            <div className="gp-decision">
              <label htmlFor={`${titleId}-note`} className="gp-decision-label">
                Response note
              </label>
              <textarea
                id={`${titleId}-note`}
                className="gp-textarea"
                rows={3}
                maxLength={NOTE_LIMIT}
                value={note}
                disabled={saving}
                placeholder="Say why you are accepting or rejecting this plan"
                onChange={(event) => {
                  setNote(event.target.value);
                  if (decisionError) setDecisionError(null);
                  if (pendingDecision) setPendingDecision(null);
                }}
              />
              <div className="gp-decision-meta">
                <span>
                  {pendingDecision === 'REJECTED'
                    ? 'Rejecting returns the plan to the advisor as a private draft.'
                    : 'Accepting confirms the student can finish within one year.'}
                </span>
                <span>
                  {note.length}/{NOTE_LIMIT}
                </span>
              </div>
              {decisionError && (
                <div className="gp-field-error" role="alert">
                  {decisionError}
                </div>
              )}
            </div>
          )}

          <div className="gp-drawer-actions">
            <button type="button" ref={closeRef} className="gp-btn" onClick={onClose} disabled={saving}>
              Close
            </button>
            {canDecide && !pendingDecision && (
              <>
                <button type="button" className="gp-btn" onClick={() => askToDecide('REJECTED')}>
                  Reject plan
                </button>
                <button type="button" className="gp-btn gp-btn--primary" onClick={() => askToDecide('ACCEPTED')}>
                  Accept plan
                </button>
              </>
            )}
            {canDecide && pendingDecision && (
              <>
                <button type="button" className="gp-btn" onClick={() => setPendingDecision(null)} disabled={saving}>
                  Back
                </button>
                <button type="button" className="gp-btn gp-btn--primary" onClick={submitDecision} disabled={saving}>
                  {saving ? 'Saving' : pendingDecision === 'ACCEPTED' ? 'Confirm accept' : 'Confirm reject'}
                </button>
              </>
            )}
          </div>
        </footer>
      </aside>
    </div>
  );
}
