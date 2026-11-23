import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { coordinatorService } from '../../services/coordinatorService';
import StatusText from '../../components/common/StatusText/StatusText';
import ConfirmDialog from '../../components/common/ConfirmDialog/ConfirmDialog';
import { Notice } from '../../components/administrator/ui';
import { useToast } from '../../context/ToastContext';
import { EXIT_EXAM_META, formatDateTime } from '../../utils/graduationFormat';
import '../../components/common/ProfileView/AccountProfileView.css';
import '../../components/common/SlotChangeRequests/slotChangeRequestAccount.css';

// Req. 109: one exit exam request, on its own page. The student and the request in an account card with a single
// "Request details" tab; while the request is pending, the card ends with the response note and Reject / Approve.
// Approval allows the course to be represented by an exit exam in the graduation plan; rejection means the advisor
// must place the course in a valid term before submitting the plan.

const STATUS_TONES = { waiting: 'pending', accepted: 'active', rejected: 'danger' };

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return parts.length === 1
    ? parts[0].charAt(0).toUpperCase()
    : `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

// A field of the shared 3-column account grid. `wide` spans the whole row.
function Field({ label, value, wide = false }) {
  return (
    <div className={`acct-field${wide ? ' slot-request__wide' : ''}`}>
      <dt className="acct-label">{label}</dt>
      <dd className="acct-value">{value === undefined || value === null || value === '' ? '—' : value}</dd>
    </div>
  );
}

export default function ExitExamRequestDetailsPage() {
  const { requestId } = useParams();
  const { showSuccess } = useToast();

  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [note, setNote] = useState('');
  const [pending, setPending] = useState(null); // 'APPROVED' | 'REJECTED' while the confirmation is open
  const [saving, setSaving] = useState(false);
  const [decisionError, setDecisionError] = useState('');

  // There is no single-request endpoint, so the request is found in the coordinator's list.
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await coordinatorService.getExitExamRequests();
      const list = Array.isArray(res) ? res : (res?.data || []);
      const found = list.find((item) => String(item._id) === String(requestId));
      if (!found) setError('This exit exam request could not be found.');
      setRequest(found || null);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Could not load this request. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [requestId]);

  useEffect(() => {
    setNote('');
    load();
  }, [load]);

  if (loading) {
    return (
      <section className="acct-page">
        <div className="acct-skeleton slot-request__skeleton" aria-busy="true" />
      </section>
    );
  }

  if (error || !request) {
    return (
      <section className="acct-page">
        <div className="slot-request__state" role="alert">
          <p>{error || 'Exit exam request not found.'}</p>
          <button type="button" className="slot-request__btn slot-request__btn--primary" onClick={load}>Try Again</button>
        </div>
      </section>
    );
  }

  const meta = EXIT_EXAM_META[request.status] || { label: request.status || 'Pending', tone: 'waiting' };
  const studentName = request.student?.user?.fullName || 'Unknown student';
  const isPending = request.status === 'PENDING';

  const askToDecide = (decision) => {
    if (!note.trim()) {
      setDecisionError('Add a response note before you decide. The advisor and student will see it.');
      return;
    }
    setDecisionError('');
    setPending(decision);
  };

  const confirmDecision = async () => {
    setSaving(true);
    try {
      await coordinatorService.updateExitExamDecision(request._id, { status: pending, coordinatorResponse: note.trim() });
      showSuccess(
        pending === 'APPROVED'
          ? `The exit exam request for ${request.courseCode} of ${studentName} was approved. The course can now be represented by an exit exam in the graduation plan.`
          : `The exit exam request for ${request.courseCode} of ${studentName} was rejected. The advisor must place the course in a valid term before submitting the plan.`,
        pending === 'APPROVED' ? 'Request approved' : 'Request rejected'
      );
      setPending(null);
      setNote('');
      await load();
    } catch (err) {
      setPending(null);
      setDecisionError(err.response?.data?.message || err.message || 'The decision could not be saved. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="acct-page">
      <article className="acct-card">
        <div className="acct-identity acct-identity--in-card">
          <div className="acct-identity__avatar" aria-hidden="true">{getInitials(studentName)}</div>
          <div className="acct-identity__copy slot-request__identity-copy">
            <div className="slot-request__name-row">
              <h3 className="acct-identity__name">{studentName}</h3>
              <StatusText tone={STATUS_TONES[meta.tone] || 'pending'}>{meta.label}</StatusText>
            </div>
            <p className="acct-identity__meta">{request.student?.user?.email || '—'}</p>
          </div>
        </div>

        <div className="acct-tabs" role="tablist" aria-label="Request sections">
          <button id="request-tab" type="button" role="tab" aria-selected="true" aria-controls="request-tabpanel" className="acct-tab is-active">
            Request details
          </button>
        </div>

        <div id="request-tabpanel" role="tabpanel" aria-labelledby="request-tab" className="acct-panel">
          <dl className="acct-grid">
            <Field label="Student ID" value={request.student?.studentId} />
            <Field label="Major" value={request.student?.major} />
            <Field label="Course" value={request.courseCode} />
            <Field label="Advisor" value={request.advisor?.user?.fullName} />
            <Field label="Submitted at" value={formatDateTime(request.createdAt)} />
            <Field label="Advisor's reason" value={request.reason} wide />
            {!isPending && (
              <>
                <div className="slot-request__rule" role="separator" />
                <Field label="Response note" value={request.coordinatorResponse} wide />
              </>
            )}
          </dl>
        </div>

        {isPending && (
          <div className="slot-request__decision slot-request__decision--in-card">
            {decisionError && <Notice variant="error">{decisionError}</Notice>}
            <label className="acct-label slot-request__note-label" htmlFor="exit-exam-response-note">Response note</label>
            <textarea
              id="exit-exam-response-note"
              className="slot-request__note"
              rows={3}
              value={note}
              disabled={saving}
              placeholder="Say why you are approving or rejecting this request"
              onChange={(event) => {
                setNote(event.target.value);
                if (decisionError) setDecisionError('');
              }}
            />
            <div className="slot-request__actions">
              <button
                type="button"
                className="slot-request__btn slot-request__btn--outline"
                disabled={saving}
                onClick={() => askToDecide('REJECTED')}
              >
                Reject
              </button>
              <button
                type="button"
                className="slot-request__btn slot-request__btn--primary"
                disabled={saving}
                onClick={() => askToDecide('APPROVED')}
              >
                Approve
              </button>
            </div>
          </div>
        )}
      </article>

      {pending && (
        <ConfirmDialog
          idPrefix="exit-exam-decision"
          eyebrow="Exit Exam"
          title={pending === 'APPROVED' ? 'Approve this request?' : 'Reject this request?'}
          description={
            pending === 'APPROVED'
              ? `Approving lets ${request.courseCode} be represented by an exit exam in the graduation plan of ${studentName}.`
              : `Rejecting means the advisor must place ${request.courseCode} in a valid term before submitting the graduation plan of ${studentName}.`
          }
          tone={pending === 'APPROVED' ? 'primary' : 'danger'}
          confirmLabel={saving ? 'Saving…' : pending === 'APPROVED' ? 'Approve Request' : 'Reject Request'}
          busy={saving}
          onCancel={() => setPending(null)}
          onConfirm={confirmDecision}
        />
      )}
    </section>
  );
}
