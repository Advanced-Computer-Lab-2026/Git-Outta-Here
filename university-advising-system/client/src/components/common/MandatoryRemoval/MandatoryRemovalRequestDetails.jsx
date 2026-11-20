import React, { useEffect, useState } from 'react';
import { AdminCard, Notice, StateBlock, PillButton, PageHeading } from '../../administrator/ui';
import MandatoryRemovalStatus from './MandatoryRemovalStatus';
import { mandatoryCourseService } from '../../../services/mandatoryCourseService';
import '../ProfileView/ProfileView.css';
import '../SlotChangeRequests/slotChangeRequestDetails.css';

const REMOVAL_REASONS = {
  FIRST_MAKEUP: {
    label: 'First makeup eligibility',
    description: 'Incorrect mandatory designation — student is eligible for a first makeup. Students always receive a first makeup opportunity.',
  },
  SECOND_MAKEUP: {
    label: 'Second makeup eligibility',
    description: 'Second makeup eligibility — Available only when the student has one or two failed courses in semesters 1–6.',
  },
  INCORRECT_DESIGNATION: {
    label: 'Incorrect mandatory designation',
    description: 'Course was flagged as mandatory in error and does not belong to the mandatory curriculum requirements.',
  },
  HOURS_EXCEEDED: {
    label: 'Completed more than 157 hours',
    description: 'Deferral because the student has already exceeded 157 completed credit hours.',
  },
  RESTRICTED_PAIR: {
    label: 'Restricted pair deferral',
    description: 'Deferral to avoid taking restricted pairs of CS, Math, or Physics courses in the same term.',
  },
};

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return parts.length === 1
    ? parts[0].charAt(0).toUpperCase()
    : `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

function formatStanding(standing) {
  if (!standing) return '—';
  if (standing === 'GOOD_ACADEMIC_STANDING') return 'Good Academic Standing';
  if (standing === 'PROBATION') return 'Academic Probation';
  return standing;
}

function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
}

function DetailField({ label, value, className = '' }) {
  return (
    <div className={`profile-dossier__field ${className}`.trim()}>
      <dt className="profile-dossier__label">{label}</dt>
      <dd className="profile-dossier__value">{value || '—'}</dd>
    </div>
  );
}

export default function MandatoryRemovalRequestDetails({ requestId, service = mandatoryCourseService, onDone }) {
  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [responseNote, setResponseNote] = useState('');
  const [deciding, setDeciding] = useState('');
  const [decisionError, setDecisionError] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await service.getMandatoryRemovalRequest(requestId);
      setRequest(data);
      if (data?.responseNote) {
        setResponseNote(data.responseNote);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load the request details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (requestId) {
      load();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestId]);

  const decide = async (decision) => {
    if (!responseNote || !responseNote.trim()) {
      setDecisionError('A response note is required before approving or rejecting this request.');
      return;
    }

    setDeciding(decision);
    setDecisionError(null);
    try {
      await service.respondToMandatoryRemoval(requestId, {
        status: decision,
        note: responseNote.trim(),
      });
      if (onDone) await onDone();
      await load();
    } catch (err) {
      setDecisionError(err.response?.data?.message || `Could not ${decision.toLowerCase()} the request.`);
    } finally {
      setDeciding('');
    }
  };

  if (loading) return <StateBlock>Loading mandatory course removal request details…</StateBlock>;
  if (error) return <Notice variant="error">{error}</Notice>;
  if (!request) return <StateBlock as="p">Mandatory course removal request not found.</StateBlock>;

  const isPending = request.status === 'PENDING' || request.status === 'Pending';
  const isApproved = request.status === 'APPROVED' || request.status === 'Approved';
  const reasonInfo = REMOVAL_REASONS[request.reason] || {
    label: request.reason || 'Removal Requested',
    description: 'Advisor requested removal of this mandatory course.',
  };

  return (
    <div className="profile-page slot-details">
      <PageHeading eyebrow="Manage Requests" title="Mandatory Course Removal Request Details" />

      {/* ── Student Identity & Request Dossier ─────────────────────────── */}
      <article className="profile-dossier slot-details__profile">
        <div className="profile-dossier__header">
          <div className="profile-dossier__identity">
            <div className="profile-dossier__avatar" aria-hidden="true">
              {getInitials(request.student?.fullName)}
            </div>
            <div className="profile-dossier__identity-copy">
              <h3 className="profile-dossier__name">
                {request.student?.fullName || 'Unknown Student'} · {request.course?.courseCode || 'Course'}
              </h3>
              <p className="profile-dossier__email">
                {request.student?.gucEmail || 'Student email unavailable'}
              </p>
            </div>
          </div>
          <div className="profile-dossier__chips">
            <MandatoryRemovalStatus status={request.status} />
          </div>
        </div>

        <div className="profile-dossier__section">
          <dl className="profile-dossier__grid slot-details__fields">
            <DetailField label="Student ID" value={request.student?.studentId} />
            <DetailField label="Faculty" value={request.student?.faculty} />
            <DetailField label="Major" value={request.student?.major} />
            <DetailField
              label="Current Semester"
              value={request.student?.currentSemester ? `Semester ${request.student.currentSemester}` : '—'}
            />
            <DetailField
              label="GPA"
              value={request.student?.gpa !== undefined && request.student?.gpa !== null ? String(request.student.gpa) : '—'}
            />
            <DetailField
              label="Academic Standing"
              value={formatStanding(request.student?.academicStanding)}
            />
            <DetailField label="Advisor" value={request.advisor?.fullName} />
            <DetailField label="Advisor Email" value={request.advisor?.gucEmail} />
            <DetailField
              label="Course"
              value={request.course ? `${request.course.courseCode} — ${request.course.courseName || ''}` : '—'}
            />
            <DetailField
              label="Credit Hours"
              value={request.course?.creditHours ? `${request.course.creditHours} Cr` : '—'}
            />
            <DetailField
              label="Submitted At"
              value={formatDateTime(request.submittedAt)}
            />
            {request.respondedAt && (
              <DetailField
                label="Processed At"
                value={formatDateTime(request.respondedAt)}
              />
            )}
          </dl>
        </div>
      </article>

      {/* ── Advisor Justification & Reason Details ───────────────────────── */}
      <AdminCard className="slot-details__card">
        <header className="slot-details__header">
          <div>
            <p className="slot-details__eyebrow">Reason for Removal</p>
            <h2>Advisor Removal Justification</h2>
          </div>
          <span className="slot-details__term">{reasonInfo.label}</span>
        </header>

        <div style={{ marginTop: 16 }}>
          <p style={{ margin: 0, color: 'var(--admin-body, #393939)', fontSize: 14, lineHeight: 1.6 }}>
            {reasonInfo.description}
          </p>
        </div>
      </AdminCard>

      {/* ── Decision Section (Approve / Reject with response note) ─────── */}
      {isPending ? (
        <AdminCard className="slot-details__card">
          <header className="slot-details__header">
            <div>
              <p className="slot-details__eyebrow">Decision</p>
              <h2>Approve or reject this request</h2>
            </div>
          </header>

          {decisionError && <Notice variant="error">{decisionError}</Notice>}

          <label className="slot-details__note-label" htmlFor="mandatory-response-note">
            Response note (required)
          </label>
          <textarea
            id="mandatory-response-note"
            className="slot-details__note"
            rows={3}
            value={responseNote}
            onChange={(event) => setResponseNote(event.target.value)}
            placeholder="Provide the rationale for approving or rejecting this request..."
          />

          <div className="slot-details__actions">
            <PillButton
              variant="neutral"
              disabled={Boolean(deciding)}
              onClick={() => decide('REJECTED')}
            >
              {deciding === 'REJECTED' ? 'Rejecting…' : 'Reject'}
            </PillButton>
            <PillButton
              variant="primary"
              disabled={Boolean(deciding)}
              onClick={() => decide('APPROVED')}
            >
              {deciding === 'APPROVED' ? 'Approving…' : 'Approve'}
            </PillButton>
          </div>
        </AdminCard>
      ) : (
        <AdminCard className="slot-details__card">
          <header className="slot-details__header">
            <div>
              <p className="slot-details__eyebrow">Decision Record</p>
              <h2>{isApproved ? 'Approved Request' : 'Rejected Request'}</h2>
            </div>
          </header>

          <p style={{ margin: '12px 0 16px', color: 'var(--admin-body, #393939)', fontSize: 14 }}>
            {isApproved
              ? 'This mandatory course removal request was approved. The course was removed from the student’s mandatory list and unprocessed draft schedules.'
              : 'This mandatory course removal request was rejected. The course remains mandatory.'}
          </p>

          <dl className="profile-dossier__grid slot-details__fields">
            <DetailField
              label="Coordinator Response Note"
              value={request.responseNote || 'No response note provided.'}
              className="slot-details__note-field"
            />
          </dl>
        </AdminCard>
      )}
    </div>
  );
}
