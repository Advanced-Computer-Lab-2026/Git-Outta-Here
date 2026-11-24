import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { advisorService } from '../../services/advisorService';
import StatusText from '../../components/common/StatusText/StatusText';
import { EXIT_EXAM_META, formatDateTime } from '../../utils/graduationFormat';
import '../../components/common/ProfileView/AccountProfileView.css';
import '../../components/common/SlotChangeRequests/slotChangeRequestAccount.css';

// Req. 108, 109: one exit exam request of this advisor, on its own page. The student and the request in an account card
// with a single "Request details" tab; a decided request adds the coordinator's response note.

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

export default function AdvisorExitExamRequestDetailsPage() {
  const { requestId } = useParams();
  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // There is no single-request endpoint, so the request is found in the advisor's list.
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await advisorService.getExitExamRequests();
      const list = Array.isArray(res) ? res : res?.data || [];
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
            <Field label="Course" value={request.courseCode || request.course?.courseCode} />
            <Field label="Submitted at" value={formatDateTime(request.createdAt)} />
            <Field label="Reason" value={request.reason} wide />
            <div className="slot-request__rule" role="separator" />
            <Field
              label="Response note"
              value={isPending ? 'Waiting for the coordinator.' : request.coordinatorResponse}
              wide
            />
          </dl>
        </div>
      </article>
    </section>
  );
}
