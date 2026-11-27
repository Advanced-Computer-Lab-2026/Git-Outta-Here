import React, { useEffect, useState } from 'react';
import { Notice } from '../../administrator/ui';
import { studentService } from '../../../services/studentService';
import CourseSlotSchedule from '../../administrator/CourseSlotSchedule';
import SlotChangeStatus from './SlotChangeStatus';
import { useToast } from '../../../context/ToastContext';
import '../ProfileView/AccountProfileView.css';
import './slotChangeRequestDetails.css';
import './slotChangeRequestAccount.css';
import InteractiveLoadingScreen from '../LoadingScreen/InteractiveLoadingScreen';

const COMPONENT_LABELS = { lecture: 'Lecture', tutorial: 'Tutorial', lab: 'Lab' };
const MAJOR_LABELS = { CS: 'CSEN', DMET: 'DMET' };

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

/**
 * Full details of one slot-change request (Req. 46-48): the student and the request in one account card, then
 * the timetable comparison of the current slot against the alternatives, with the decision under it. The
 * comparison uses the same timetable component as the admin offering details page; a pending request lets the
 * reviewer pick the replacement slot, an approved one shows the previous and approved slots. Rendered as a page.
 *
 * Props:
 *  - requestId    the SlotChangeRequest _id
 *  - service      role-specific service exposing getSlotChangeRequestDetails and decideSlotChangeRequest
 *  - onDone       called after a successful decision so the parent can refresh
 *  - readOnly     the advising student's own view (Req. 41): the same account card and timetable, with no student record
 *                 lookup, no replacement picking and no decision form; `studentActions` shows under a pending request
 */
export default function SlotChangeRequestDetails({ requestId, service, onDone, readOnly = false, studentActions = null }) {
  const { showSuccess } = useToast();
  const [details, setDetails] = useState(null);
  // The student's major and semester are not part of the request, so they are read from the student record.
  const [studentInfo, setStudentInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showLoader, setShowLoader] = useState(true);
  const [error, setError] = useState(null);

  const [selectedSlotId, setSelectedSlotId] = useState('');
  const [responseNote, setResponseNote] = useState('');
  const [deciding, setDeciding] = useState('');
  const [decisionError, setDecisionError] = useState(null);

  const load = async () => {
    setLoading(true);
    setShowLoader(true);
    setError(null);
    try {
      const data = await service.getSlotChangeRequestDetails(requestId);
      setDetails(data);
      const studentKey = data?.request?.studentId;
      if (!readOnly && studentKey && studentKey !== 'N/A') {
        studentService.getStudentDetails(studentKey).then(setStudentInfo).catch(() => setStudentInfo(null));
      }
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
      const { request: decided } = details;
      const what = `${decided.studentName || 'The student'}'s ${decided.courseCode} ${(COMPONENT_LABELS[decided.componentType] || decided.componentType || '').toLowerCase()} request`;
      if (decision === 'approve') {
        showSuccess(`${what} was approved. The student's schedule and both slot capacities are updated.`, 'Request approved');
      } else {
        showSuccess(`${what} was rejected and the student was told.`, 'Request rejected');
      }
      if (onDone) await onDone();
      await load();
    } catch (err) {
      setDecisionError(err.response?.data?.message || `Could not ${decision} the request.`);
    } finally {
      setDeciding('');
    }
  };

  if (showLoader) {
    return (
      <section className="acct-page">
        <InteractiveLoadingScreen
          isReady={!loading}
          onSkip={() => setShowLoader(false)}
          label="Loading page…"
        />
      </section>
    );
  }

  if (loading) {
    return (
      <section className="acct-page">
        <div className="acct-skeleton slot-request__skeleton" aria-busy="true" />
      </section>
    );
  }

  if (error || !details) {
    return (
      <section className="acct-page">
        <div className="slot-request__state" role="alert">
          <p>{error || 'Slot change request not found.'}</p>
          <button type="button" className="slot-request__btn slot-request__btn--primary" onClick={load}>Try Again</button>
        </div>
      </section>
    );
  }

  const { request, currentSlot, alternatives } = details;
  const isPending = request.status === 'Pending';
  const isApproved = request.status === 'Approved';
  const isWithdrawn = request.status === 'Withdrawn';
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
    isBlocked: (!isApproved && (!alt.isAvailable || alt.hasClash)),
    isSelectable: !readOnly && isPending && alt.isAvailable && !alt.hasClash,
    // Req. 47: a pending request shows why a group cannot be picked (no seats, or a clash with the timetable).
    historyLabel: isApproved ? 'Approved' : (!alt.isAvailable ? 'Full' : alt.hasClash ? 'Clash' : ''),
    // The student does not see how many seats a group has.
    hideCapacity: readOnly,
  }));

  // The student's view also shows their other slots of this course component, in the same green as the current slot but
  // without the Current badge, because they do not change.
  const siblingsOnGrid = readOnly && currentSlot
    ? (details.schedule?.slots || [])
      .filter((s) => String(s.courseCode).toUpperCase() === String(request.courseCode).toUpperCase()
        && s.componentType === request.componentType
        && String(s.slotId) !== String(currentSlot.slotId)
        && !(s.day === currentSlot.day && s.startTime === currentSlot.startTime))
      .map((s, index) => ({
        ...s,
        type: request.componentType,
        _id: `sibling-${s.slotId || index}`,
        isCurrent: true,
        isSelectable: false,
        isBlocked: false,
        hideCapacity: true,
        historyLabel: '',
      }))
    : [];

  // The previous slot is shown on the grid, marked apart from replacements.
  const currentOnGrid = currentSlot
    ? [{
      ...currentSlot,
      type: request.componentType,
      _id: currentSlot.slotId,
      isCurrent: true,
      isSelectable: false,
      isBlocked: false,
      historyLabel: isApproved ? 'Previous' : 'Current',
      hideCapacity: readOnly,
    }]
    : [];

  const handleSlotClick = (slot) => {
    if (readOnly || !isPending || slot.isCurrent || slot.isBlocked) return;
    const alt = alternatives.find((a) => String(a.slotId) === String(slot._id));
    if (!alt) return; // clicking the current slot does nothing
    setSelectedSlotId(String(alt.slotId));
  };

  const componentLabel = COMPONENT_LABELS[request.componentType] || request.componentType;

  return (
    <section className="acct-page">
      <article className="acct-card">
        <div className="acct-identity acct-identity--in-card">
          <div className="acct-identity__avatar" aria-hidden="true">{getInitials(request.studentName)}</div>
          <div className="acct-identity__copy slot-request__identity-copy">
            <div className="slot-request__name-row">
              <h3 className="acct-identity__name">{request.studentName || 'Unknown student'}</h3>
              <SlotChangeStatus status={request.status} />
            </div>
            <p className="acct-identity__meta">{request.studentEmail || 'Student email unavailable'}</p>
          </div>
        </div>

        <div className="acct-tabs" role="tablist" aria-label="Request sections">
          <button id="request-tab" type="button" role="tab" aria-selected="true" aria-controls="request-tabpanel" className="acct-tab is-active">
            Request details
          </button>
        </div>

        <div id="request-tabpanel" role="tabpanel" aria-labelledby="request-tab" className="acct-panel">
          <dl className="acct-grid">
            <Field label="Student ID" value={request.studentId} />
            {!readOnly && (
              <>
                <Field
                  label="Current semester"
                  value={studentInfo?.currentSemester != null ? `Semester ${studentInfo.currentSemester}` : null}
                />
                <Field label="Major" value={MAJOR_LABELS[studentInfo?.major] || studentInfo?.major} />
              </>
            )}
            <Field label="Course" value={`${request.courseCode} · ${componentLabel}`} />
            <Field label="Advisor" value={request.advisorName} />
            <Field
              label="Submitted at"
              value={request.submittedAt ? new Date(request.submittedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) : '—'}
            />
            <Field label="Preference note" value={request.preferenceNote} wide />
            {!isPending && (
              <>
                <div className="slot-request__rule" role="separator" />
                <Field label="Response note" value={request.advisorResponse} wide />
              </>
            )}
          </dl>
        </div>
      </article>

      {!isWithdrawn && (
        <article className="acct-card slot-request__schedule">
          {/* A closed request shows the timetable alone; the title and hint belong to deciding a pending one. */}
          {isPending && (
            <div className="slot-request__schedule-head">
              <h3>Weekly schedule</h3>
              {!readOnly && currentSlot && comparisonAlternatives.length > 0 && (
                <p>Select the slot the student moves to. Full slots and slots that clash with the timetable are dimmed.</p>
              )}
            </div>
          )}

          {currentSlot ? (
            comparisonAlternatives.length === 0 ? (
              <p className="slot-request__missing">
                {isApproved
                  ? 'The approved replacement slot is no longer available to display.'
                  : `No alternative ${COMPONENT_LABELS[request.componentType]?.toLowerCase()} slots exist for this course in the term.`}
              </p>
            ) : (
              <CourseSlotSchedule
                slots={[...timetableSlots, ...currentOnGrid, ...siblingsOnGrid]}
                readOnly={readOnly}
                showRemaining
                onSlotClick={isPending && !readOnly ? handleSlotClick : undefined}
              />
            )
          ) : (
            <p className="slot-request__missing">
              The student has no matching slot in their current schedule, so no alternatives can be compared.
            </p>
          )}

          {isPending && readOnly && studentActions && (
            <div className="slot-request__decision">
              <div className="slot-request__actions">{studentActions}</div>
            </div>
          )}

          {isPending && !readOnly && (
            <div className="slot-request__decision">
              {decisionError && <Notice variant="error">{decisionError}</Notice>}
              <label className="acct-label slot-request__note-label" htmlFor="slot-response-note">
                Response note (optional)
              </label>
              <textarea
                id="slot-response-note"
                className="slot-request__note"
                rows={3}
                value={responseNote}
                onChange={(event) => setResponseNote(event.target.value)}
                placeholder="For example, the new tutorial has more seats this week"
              />
              <div className="slot-request__actions">
                <button
                  type="button"
                  className="slot-request__btn slot-request__btn--outline"
                  disabled={Boolean(deciding)}
                  onClick={() => decide('reject')}
                >
                  {deciding === 'reject' ? 'Rejecting…' : 'Reject'}
                </button>
                <button
                  type="button"
                  className="slot-request__btn slot-request__btn--primary"
                  disabled={Boolean(deciding) || !selectedSlotId}
                  title={selectedSlotId ? undefined : 'Select a replacement slot to approve'}
                  onClick={() => decide('approve')}
                >
                  {deciding === 'approve' ? 'Approving…' : 'Approve'}
                </button>
              </div>
            </div>
          )}
        </article>
      )}
    </section>
  );
}