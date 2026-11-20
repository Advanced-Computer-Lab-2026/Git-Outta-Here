import React, { useCallback, useEffect, useState } from 'react';
import { graduationService } from '../../services/graduationService';
import { EXIT_EXAM_META, formatDate, pluralize } from '../../utils/graduationFormat';
import '../../components/graduation/graduationPlans.css';

import './GraduationPage.css';
const isAborted = (controller, err) => controller.signal.aborted || err?.code === 'ERR_CANCELED';

// Loads one resource with loading / error / retry handling
function useResource(load) {
  const [state, setState] = useState({ data: undefined, loading: true, error: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState((prev) => ({ ...prev, loading: true, error: null }));
    load(controller.signal)
      .then((data) => setState({ data, loading: false, error: null }))
      .catch((err) => {
        if (isAborted(controller, err)) return;
        setState({
          data: undefined,
          loading: false,
          error: "Couldn't load this right now. Check your connection and try again."
        });
      });
    return () => controller.abort();
  }, [load, attempt]);

  return [state, () => setAttempt((n) => n + 1)];
}

function Loading({ label }) {
  return (
    <div className="gp-card gp-plan-card" aria-busy="true" aria-label={label}>
      <span className="gp-skeleton graduation-page__span-1"/>
      <span className="gp-skeleton gp-skeleton--short"/>
      <span className="gp-skeleton gp-skeleton--short graduation-page__span-2"/>
    </div>
  );
}

function ErrorBanner({ message, onRetry }) {
  return (
    <div className="gp-error graduation-page__div-1" role="alert">
      <span>{message}</span>
      <button type="button" className="gp-btn" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}

// Req. 114: the accepted graduation plan
function PlanSection() {
  const load = useCallback((signal) => graduationService.getMyPlan(signal), []);
  const [{ data: plan, loading, error }, retry] = useResource(load);

  return (
    <section className="gp-student-block" aria-labelledby="gp-plan-title">
      <h2 id="gp-plan-title" className="gp-section-title">Your graduation plan</h2>
      <p className="gp-section-sub">The term-by-term roadmap your Coordinator accepted for your remaining courses.</p>

      {loading && <Loading label="Loading your graduation plan"/>}
      {!loading && error && <ErrorBanner message={error} onRetry={retry}/>}

      {!loading && !error && !plan && (
        <div className="gp-card">
          <div className="gp-empty">
            <h3>No graduation plan to show yet</h3>
            <p>Your graduation plan appears here once your Coordinator accepts it. Your advisor will let you know.</p>
          </div>
        </div>
      )}

      {!loading && !error && plan && (
        <div className="gp-card gp-plan-card">
          <dl className="gp-plan-meta">
            <div>
              <dt>Advisor</dt>
              <dd>{plan.advisor?.user?.fullName || 'Your advisor'}</dd>
            </div>
            <div>
              <dt>Accepted</dt>
              <dd>{formatDate(plan.decidedAt || plan.updatedAt)}</dd>
            </div>
            <div>
              <dt>Remaining credits</dt>
              <dd>{plan.totalRemainingCredits ?? 0}</dd>
            </div>
            <div>
              <dt>Terms</dt>
              <dd>{(plan.plannedTerms || []).length}</dd>
            </div>
          </dl>

          {plan.coordinatorResponse && (
            <div className="gp-response">
              <strong>Coordinator&apos;s note</strong>
              {plan.coordinatorResponse}
            </div>
          )}

          {(plan.plannedTerms || []).map((term) => {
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
                {courses.map((c) => (
                  <div key={`${term.termName}-${c.courseCode}`} className="gp-course">
                    <span>
                      <span className="gp-strong">{c.courseCode}</span>
                      {c.course?.courseName ? ` ${c.course.courseName}` : ''}
                      {c.isExitExam && <small> · Exit exam</small>}
                    </span>
                    <small>{pluralize(c.creditHours || 0, 'credit')}</small>
                  </div>
                ))}
              </section>
            );
          })}
        </div>
      )}
    </section>
  );
}

// Req. 115: exit-exam requests submitted for me, with status and the Coordinator's response
function ExitExamSection() {
  const load = useCallback((signal) => graduationService.getMyExitExamRequests(signal), []);
  const [{ data: requests, loading, error }, retry] = useResource(load);

  return (
    <section className="gp-student-block" aria-labelledby="gp-exit-title">
      <h2 id="gp-exit-title" className="gp-section-title">Exit-exam requests</h2>
      <p className="gp-section-sub">Requests your advisor submitted for you, and the Coordinator&apos;s decision on each.</p>

      {loading && <Loading label="Loading your exit-exam requests"/>}
      {!loading && error && <ErrorBanner message={error} onRetry={retry}/>}

      {!loading && !error && requests?.length === 0 && (
        <div className="gp-card">
          <div className="gp-empty">
            <h3>No exit-exam requests</h3>
            <p>No exit-exam request has been submitted for you.</p>
          </div>
        </div>
      )}

      {!loading && !error && requests?.length > 0 && (
        <div className="gp-card">
          <ul className="gp-exit-list graduation-page__ul-1">
            {requests.map((req) => {
              const meta = EXIT_EXAM_META[req.status] || { label: req.status, tone: 'draft' };
              const courseName = req.course?.courseName;
              return (
                <li key={req._id} className="gp-exit-item">
                  <div>
                    <span className="gp-strong">{req.courseCode}</span>
                    {courseName ? ` ${courseName}` : ''}
                    <span className="gp-sub">
                      Requested {formatDate(req.createdAt)}
                      {req.advisor?.user?.fullName ? ` by ${req.advisor.user.fullName}` : ''}
                      {req.status !== 'PENDING' ? ` · Decided ${formatDate(req.updatedAt)}` : ''}
                    </span>
                  </div>
                  <span className={`gp-status gp-status--${meta.tone}`}>{meta.label}</span>
                  <p className={`gp-exit-response${req.coordinatorResponse ? '' : ' is-empty'}`}>
                    {req.coordinatorResponse
                      ? `Coordinator's response: ${req.coordinatorResponse}`
                      : req.status === 'PENDING'
                        ? 'Waiting for the Coordinator to respond.'
                        : 'The Coordinator did not leave a note.'}
                  </p>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

export default function GraduationPage() {
  return (
    <div className="gp-page gp-student">
      <header className="gp-header">
        <h1 className="gp-title">Graduation plan</h1>
        <p className="gp-subtitle">Your graduation roadmap and the exit-exam requests made for you.</p>
      </header>
      <PlanSection/>
      <ExitExamSection/>
    </div>
  );
}
