import React, { useEffect, useState } from 'react';
import { AdminCard, Notice, StateBlock, PillButton, PageHeading } from '../../administrator/ui';
import CourseSlotSchedule from '../../administrator/CourseSlotSchedule';
import SlotChangeStatus from './SlotChangeStatus';
import '../ProfileView/ProfileView.css';
import './slotChangeRequestDetails.css';

const COMPONENT_LABELS = { lecture: 'Lecture', tutorial: 'Tutorial', lab: 'Lab' };

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return parts.length === 1
    ? parts[0].charAt(0).toUpperCase()
    : `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

function DetailField({ label, value, className = '' }) {
  return (
    <div className={`profile-dossier__field ${className}`.trim()}>
      <dt className="profile-dossier__label">{label}</dt>
      <dd className="profile-dossier__value">{value || '—'}</dd>
    </div>
  );
}

/**
 * Full details of one slot-change request + the timetable comparison of the
 * current slot vs alternatives, with approve/reject actions. Rendered as a
 * dedicated page (not a modal). The comparison uses the same timetable
 * component as the admin offering details page; pending requests allow
 * selecting an alternative, while approved requests show the previous and
 * approved slots.
 *
 * Props:
 *  - requestId    the SlotChangeRequest _id
 *  - service      role-specific service exposing getSlotChangeRequestDetails
 *                 and decideSlotChangeRequest
 *  - onDone       called after a successful decision so the parent can refresh
 */
export default function SlotChangeRequestDetails({ requestId, service, onDone }) {
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [selectedSlotId, setSelectedSlotId] = useState('');
  const [responseNote, setResponseNote] = useState('');
  const [deciding, setDeciding] = useState('');
  const [decisionError, setDecisionError] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await service.getSlotChangeRequestDetails(requestId);
      setDetails(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load the request details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestId]);

  const decide = async (decision) => {
    setDeciding(decision);
    setDecisionError(null);
    try {
      await service.decideSlotChangeRequest(requestId, {
        decision,
        responseNote,
        replacementSlotId: decision === 'approve' ? selectedSlotId : undefined,
      });
      if (onDone) await onDone();
      await load();
    } catch (err) {
      setDecisionError(err.response?.data?.message || `Could not ${decision} the request.`);
    } finally {
      setDeciding('');
    }
  };

  if (loading) return <StateBlock>Loading slot change request details…</StateBlock>;
  if (error) return <Notice variant="error">{error}</Notice>;
  if (!details) return <StateBlock as="p">Slot change request not found.</StateBlock>;

  const { request, currentSlot, alternatives } = details;
  const isPending = request.status === 'Pending';
  const isApproved = request.status === 'Approved';
  const isWithdrawn = request.status === 'Withdrawn';
  const isExpired = request.status === 'Expired';
  const comparisonAlternatives = isApproved
    ? alternatives.filter((alternative) => (
      String(alternative.slotId) === String(request.replacementSlotId)
    ))
    : alternatives;

  // All candidate slots rendered on the timetable (same course + component).
  const timetableSlots = comparisonAlternatives.map((alt) => ({
    ...alt,
    type: request.componentType,
    _id: alt.slotId,
    isCurrent: false,
    isSelected: isApproved || selectedSlotId === String(alt.slotId),
    isBlocked: isExpired || (!isApproved && (!alt.isAvailable || alt.hasClash)),
    isSelectable: isPending && alt.isAvailable && !alt.hasClash,
    historyLabel: isApproved ? 'Approved' : '',
  }));

  // The previous slot is shown on the grid, marked apart from replacements.
  const currentOnGrid = currentSlot
    ? [{
      ...currentSlot,
      type: request.componentType,
      _id: currentSlot.slotId,
      isCurrent: true,
      isSelectable: false,
      isBlocked: false,
      historyLabel: isApproved ? 'Previous' : '',
    }]
    : [];

  const handleSlotClick = (slot) => {
    if (!isPending || slot.isCurrent || slot.isBlocked) return;
    const alt = alternatives.find((a) => String(a.slotId) === String(slot._id));
    if (!alt) return; // clicking the current slot does nothing
    setSelectedSlotId(String(alt.slotId));
  };

  return (
    <div className="profile-page slot-details">
      <PageHeading eyebrow="Manage Requests" title="Slot Change Requests Details" />

      <article className="profile-dossier slot-details__profile">
        <div className="profile-dossier__header">
          <div className="profile-dossier__identity">
            <div className="profile-dossier__avatar" aria-hidden="true">
              {getInitials(request.studentName)}
            </div>
            <div className="profile-dossier__identity-copy">
              <h3 className="profile-dossier__name">
                {request.studentName || 'Unknown student'} . {request.courseCode} {COMPONENT_LABELS[request.componentType] || request.componentType}
              </h3>
              <p className="profile-dossier__email">
                {request.studentEmail || 'Student email unavailable'}
              </p>
            </div>
          </div>
          <div className="profile-dossier__chips">
            <SlotChangeStatus status={request.status} />
          </div>
        </div>
        <div className="profile-dossier__section">
          <dl className="profile-dossier__grid slot-details__fields">
            <DetailField label="Student ID" value={request.studentId} />
            <DetailField label="Current Group" value={request.currentGroup} />
            <DetailField label="Advisor" value={request.advisorName} />
            <DetailField
              label="Submitted At"
              value={request.submittedAt ? new Date(request.submittedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) : '—'}
            />
            <DetailField
              label="Preference Note"
              value={request.preferenceNote}
              className="slot-details__note-field"
            />
            {!isPending && (
              <DetailField
                label="Response Note"
                value={request.advisorResponse}
                className="slot-details__note-field"
              />
            )}
          </dl>
        </div>
      </article>

      {!isWithdrawn && (
        <AdminCard className="slot-details__card">
          <header className="slot-details__header">
            <div>
              <p className="slot-details__eyebrow">Schedule</p>
              <h2>{isApproved ? 'Previous and approved slots' : 'Weekly Schedule'}</h2>
            </div>
          </header>

          {currentSlot ? (
            comparisonAlternatives.length === 0 ? (
              <p className="slot-details__missing">
                {isApproved
                  ? 'The approved replacement slot is no longer available to display.'
                  : `No alternative ${COMPONENT_LABELS[request.componentType]?.toLowerCase()} slots exist for this course in the term.`}
              </p>
            ) : (
              <CourseSlotSchedule
                slots={[...timetableSlots, ...currentOnGrid]}
                onSlotClick={isPending ? handleSlotClick : undefined}
              />
            )
          ) : (
            <p className="slot-details__missing">
              The student has no matching slot in their current schedule, so no alternatives can be compared.
            </p>
          )}
        </AdminCard>
      )}

      {/* ── Decision (approve / reject with optional note) ────────────────── */}
      {isPending && (
        <AdminCard className="slot-details__card">
          <header className="slot-details__header">
            <div>
              <p className="slot-details__eyebrow">Decision</p>
              <h2>Approve or reject this request</h2>
            </div>
          </header>

          {decisionError && <Notice variant="error">{decisionError}</Notice>}

          <label className="slot-details__note-label" htmlFor="slot-response-note">
            Response note (optional)
          </label>
          <textarea
            id="slot-response-note"
            className="slot-details__note"
            rows={3}
            value={responseNote}
            onChange={(event) => setResponseNote(event.target.value)}
            placeholder="e.g. Approved — T02 has more seats this week."
          />

          <div className="slot-details__actions">
            <PillButton
              variant="neutral"
              disabled={Boolean(deciding)}
              onClick={() => decide('reject')}
            >
              {deciding === 'reject' ? 'Rejecting…' : 'Reject'}
            </PillButton>
            <PillButton
              variant="primary"
              disabled={Boolean(deciding) || !selectedSlotId}
              onClick={() => decide('approve')}
            >
              {deciding === 'approve' ? 'Approving…' : 'Approve'}
            </PillButton>
          </div>
        </AdminCard>
      )}
    </div>
  );
}
