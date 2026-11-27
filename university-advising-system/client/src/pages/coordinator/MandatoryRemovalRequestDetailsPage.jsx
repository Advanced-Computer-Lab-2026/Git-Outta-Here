// Requirements 65-69: one mandatory-course removal request, on its own page
// (/coordinator/requests/mandatory-removal/:requestId). Laid out like the Extra Hours Financials
// details page: one card with the student's identity, the request and its reason, then the coordinator's decision.
import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Notice } from '../../components/administrator/ui';
import MandatoryRemovalStatus from '../../components/common/MandatoryRemoval/MandatoryRemovalStatus';
import { mandatoryCourseService } from '../../services/mandatoryCourseService';
import { useToast } from '../../context/ToastContext';
import { REMOVAL_REASONS as ADVISOR_REASONS } from '../../components/advising/scheduleBuilder/courseRules';
import '../../components/common/ProfileView/AccountProfileView.css';
import './MandatoryRemovalRequestsPage.css';

// Older records hold a reason code instead of the advisor's text.
const REASON_CODES = {
  FIRST_MAKEUP: 'First makeup eligibility',
  SECOND_MAKEUP: 'Second makeup eligibility',
  INCORRECT_DESIGNATION: 'Incorrect mandatory designation',
  HOURS_EXCEEDED: 'Completed more than 157 hours',
  RESTRICTED_PAIR: 'Restricted pair deferral',
};

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function initials(name) {
  return String(name || '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('') || '—';
}

// The advisor sends one of the accepted reasons, optionally followed by " - details" (RemovalRequestDialog).
function describeReason(raw) {
  if (!raw) return { label: 'No reason given', details: '' };
  if (REASON_CODES[raw]) return { label: REASON_CODES[raw], details: '' };
  const text = String(raw);
  const match = ADVISOR_REASONS.find((r) => text === r.value || text.startsWith(`${r.value} - `));
  if (match) {
    return { label: match.value, details: text.slice(match.value.length).replace(/^ - /, '').trim() };
  }
  return { label: text, details: '' };
}

// A field of the shared 3-column account grid. `span` 2 or 3 widens it so every row is full.
function Field({ label, value, span = 1 }) {
  return (
    <div className={`acct-field${span > 1 ? ` mandatory-removal__span-${span}` : ''}`}>
      <dt className="acct-label">{label}</dt>
      <dd className="acct-value">
        {value === undefined || value === null || value === '' ? '—' : value}
      </dd>
    </div>
  );
}

export default function MandatoryRemovalRequestDetailsPage({ service = mandatoryCourseService }) {
  const { requestId } = useParams();
  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const [responseNote, setResponseNote] = useState('');
  const [deciding, setDeciding] = useState('');
  const [decisionError, setDecisionError] = useState('');

  useEffect(() => {
    let isCurrent = true;
    setLoading(true);
    setError('');
    service
      .getMandatoryRemovalRequest(requestId)
      .then((data) => {
        if (!isCurrent) return;
        setRequest(data || null);
        setResponseNote(data?.responseNote || '');
      })
      .catch((err) => {
        if (isCurrent) setError(err.response?.data?.message || 'Could not load this removal request.');
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [service, requestId, reloadKey]);

  const { showSuccess } = useToast();

  // The page shows the decision as soon as Approve or Reject is clicked; the server call runs behind it
  // (approving also takes the course out of the student's drafts, which takes a moment). If the server
  // refuses, the request goes back to pending with the note kept and the error shown above the note.
  const handleDecision = async (decision) => {
    if (!responseNote.trim()) {
      setDecisionError('A response note is required before approving or rejecting this request.');
      return;
    }
    const before = request;
    const note = responseNote.trim();
    setDecisionError('');
    setDeciding(decision);
    setRequest((prev) => ({
      ...prev,
      status: decision,
      responseNote: note,
      respondedAt: new Date().toISOString(),
    }));
    try {
      await service.respondToMandatoryRemoval(before.id || before._id, { status: decision, note });
      showSuccess(decision === 'APPROVED' ? 'Removal request approved.' : 'Removal request rejected.');
    } catch (err) {
      setRequest(before);
      setDecisionError(err.response?.data?.message || `Could not ${decision === 'APPROVED' ? 'approve' : 'reject'} the request.`);
    } finally {
      setDeciding('');
    }
  };

  if (loading) {
    return (
      <section className="acct-page">
        <div className="acct-skeleton mandatory-removal__skeleton" aria-busy="true" />
      </section>
    );
  }

  if (error || !request) {
    return (
      <section className="acct-page">
        <div className="mandatory-removal__state" role="alert">
          <p>{error || 'This removal request could not be found.'}</p>
          <button type="button" className="mandatory-removal__btn mandatory-removal__btn--primary" onClick={() => setReloadKey((k) => k + 1)}>
            Try Again
          </button>
        </div>
      </section>
    );
  }

  const studentName = request.student?.fullName || 'Unknown student';
  const course = request.course || {};
  const reason = describeReason(request.reason);
  const isPending = request.status === 'PENDING' || request.status === 'Pending';

  return (
    <section className="acct-page">
      <article className="acct-card">
        <div className="acct-identity acct-identity--in-card">
          <div className="acct-identity__avatar" aria-hidden="true">{initials(studentName)}</div>
          <div className="acct-identity__copy mandatory-removal__identity-copy">
            <div className="mandatory-removal__name-row">
              <h3 className="acct-identity__name">{studentName}</h3>
              <MandatoryRemovalStatus status={request.status}/>
            </div>
            <p className="acct-identity__meta">{request.student?.gucEmail || '—'}</p>
          </div>
        </div>

        <div className="acct-tabs" role="tablist" aria-label="Request sections">
          <button id="request-tab" type="button" role="tab" aria-selected="true" aria-controls="request-tabpanel" className="acct-tab is-active">
            Request details
          </button>
        </div>

        <div id="request-tabpanel" role="tabpanel" aria-labelledby="request-tab" className="acct-panel">
          {/* Rows: Student ID, Course, Credit hours; Advisor, Submitted, Reason; then the advisor's details across
              the full width when given. */}
          <dl className="acct-grid">
            <Field label="Student ID" value={request.student?.studentId}/>
            <Field label="Course" value={course.courseCode}/>
            <Field label="Credit hours" value={course.creditHours}/>
            <Field label="Advisor" value={request.advisor?.fullName}/>
            <Field label="Submitted" value={formatDate(request.submittedAt)}/>
            <Field label="Reason" value={reason.label}/>
            {reason.details && <Field label="Advisor's details" value={reason.details} span={3}/>}
          </dl>
        </div>

        <div className="mandatory-removal__decision">
          {isPending ? (
            <>
              {decisionError && <Notice variant="error">{decisionError}</Notice>}
              <label htmlFor="mandatory-removal-note" className="acct-label mandatory-removal__note-label">
                Response note
              </label>
              <textarea
                id="mandatory-removal-note"
                rows={3}
                className="mandatory-removal__note"
                value={responseNote}
                onChange={(event) => setResponseNote(event.target.value)}
                placeholder="For example, the student has not used the first makeup yet"
              />
              <div className="mandatory-removal__actions">
                <button
                  type="button"
                  className="mandatory-removal__btn mandatory-removal__btn--outline"
                  disabled={Boolean(deciding)}
                  onClick={() => handleDecision('REJECTED')}
                >
                  Reject
                </button>
                <button
                  type="button"
                  className="mandatory-removal__btn mandatory-removal__btn--primary"
                  disabled={Boolean(deciding)}
                  onClick={() => handleDecision('APPROVED')}
                >
                  Approve
                </button>
              </div>
            </>
          ) : (
            <dl className="acct-grid">
              <Field label="Response note" value={request.responseNote} span={2}/>
              <Field label="Decided" value={formatDate(request.respondedAt)}/>
            </dl>
          )}
        </div>
      </article>
    </section>
  );
}
