import React, { useEffect, useState } from 'react';
import { AdminCard, Notice, StateBlock, PillButton } from '../../administrator/ui';
import CourseSlotSchedule from '../../administrator/CourseSlotSchedule';
import './slotChangeRequestDetails.css';

const COMPONENT_LABELS = { lecture: 'Lecture', tutorial: 'Tutorial', lab: 'Lab' };

function DetailRow({ label, value }) {
  return (
    <div className="slot-details__row">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

/**
 * Full details of one slot-change request + the timetable comparison of the
 * current slot vs alternatives, with approve/reject actions. Rendered as a
 * dedicated page (not a modal). The comparison uses the same timetable
 * component as the admin offering details page; the current slot is marked
 * blue, selectable alternatives highlight on hover, and the selected
 * replacement is highlighted dark.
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

  const { request, schedule, currentSlot, alternatives } = details;
  const isPending = request.status === 'Pending';

  // All candidate slots rendered on the timetable (same course + component).
  const timetableSlots = alternatives.map((alt) => ({
    ...alt,
    type: request.componentType,
    _id: alt.slotId,
    isCurrent: false,
    isSelected: selectedSlotId === String(alt.slotId),
    isBlocked: !alt.isAvailable || alt.hasClash,
    isSelectable: isPending && alt.isAvailable && !alt.hasClash,
  }));

  // The current slot is shown on the grid, marked blue.
  const currentOnGrid = currentSlot
    ? [{
      ...currentSlot,
      type: request.componentType,
      _id: currentSlot.slotId,
      isCurrent: true,
      isSelectable: false,
      isBlocked: false,
    }]
    : [];

  const handleSlotClick = (slot) => {
    if (!isPending || slot.isCurrent || slot.isBlocked) return;
    const alt = alternatives.find((a) => String(a.slotId) === String(slot._id));
    if (!alt) return; // clicking the current slot does nothing
    setSelectedSlotId(String(alt.slotId));
  };

  return (
    <div className="slot-details">
      {/* ── Request details (mirrors SlotChangeRequest.js fields) ─────────── */}
      <AdminCard className="slot-details__card">
        <header className="slot-details__header">
          <div>
            <p className="slot-details__eyebrow">Slot Change Request Details</p>
            <h2>
              {request.studentName} . {request.courseCode} {COMPONENT_LABELS[request.componentType] || request.componentType}
            </h2>
          </div>
          <span className={`slot-details__status is-${request.status.toLowerCase()}`}>
            {request.status}
          </span>
        </header>

        <dl className="slot-details__fields">
          <div className="slot-details__field-row4">
            <DetailRow label="ID" value={request.studentId} />
            <DetailRow label="Group" value={request.currentGroup} />
            <DetailRow label="Advisor" value={request.advisorName} />
            <DetailRow label="Submitted At" value={request.submittedAt ? new Date(request.submittedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) : '—'} />
          </div>
          <div className="slot-details__field-full">
            <DetailRow label="Preference Note" value={request.preferenceNote || '—'} />
          </div>
          <div className="slot-details__field-full">
            <DetailRow label="Response Note" value={request.advisorResponse || '—'} />
          </div>
        </dl>
      </AdminCard>

      {/* ── Timetable comparison (admin offering-details style) ───────────── */}
      <AdminCard className="slot-details__card">
        <header className="slot-details__header">
          <div>
            <p className="slot-details__eyebrow">Slot Comparison</p>
            <h2>Current slot and available alternatives</h2>
          </div>
        </header>

        {currentSlot ? (
          alternatives.length === 0 ? (
            <p className="slot-details__missing">
              No alternative {COMPONENT_LABELS[request.componentType]?.toLowerCase()} slots exist for this course in the term.
            </p>
          ) : (
            <>
              <CourseSlotSchedule
                slots={[...timetableSlots, ...currentOnGrid]}
                onSlotClick={handleSlotClick}
              />
              <div className="slot-details__legend">
                <span className="slot-details__legend-item">
                  <span className="slot-details__swatch is-current" /> Current slot
                </span>
                <span className="slot-details__legend-item">
                  <span className="slot-details__swatch is-open" /> Alternative (click to select)
                </span>
                <span className="slot-details__legend-item">
                  <span className="slot-details__swatch is-selected" /> Selected replacement
                </span>
                <span className="slot-details__legend-item">
                  <span className="slot-details__swatch is-blocked" /> Full / timetable clash
                </span>
              </div>
              {isPending && (
                <p className="slot-details__hint">
                  {selectedSlotId
                    ? `Approving will reassign the student to group ${alternatives.find((a) => String(a.slotId) === selectedSlotId)?.groupNumber ?? ''}, revalidating capacity and timetable clashes.`
                    : 'Select an alternative slot on the timetable above to approve; rejecting keeps the student schedule as is.'}
                </p>
              )}
            </>
          )
        ) : (
          <p className="slot-details__missing">
            The student has no matching slot in their current schedule, so no alternatives can be compared.
          </p>
        )}
      </AdminCard>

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
