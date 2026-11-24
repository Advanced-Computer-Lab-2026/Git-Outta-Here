// Requirements 64, 69: removing a mandatory course from the Courses screen
// Advisor: a request to the coordinator with one of the accepted reasons.
// Coordinator: a confirmation, then the course is removed directly.
// Both close as soon as they are submitted; the screen shows the change at once and reports the
// server's answer as a toast.
import React, { useState } from 'react';
import ConfirmDialog from '../../common/ConfirmDialog/ConfirmDialog';
import { REMOVAL_REASONS } from './courseRules';

export function RemovalRequestDialog({ course, onCancel, onSubmit }) {
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');

  const submit = () => {
    if (!reason) return;
    onSubmit(details.trim() ? `${reason} - ${details.trim()}` : reason);
  };

  return (
    <ConfirmDialog
      idPrefix="removal-request"
      eyebrow="Removal request"
      title={`Request the removal of ${course.courseCode}?`}
      description="The coordinator decides. Pick the reason that applies."
      tone="primary"
      confirmLabel="Send request"
      confirmDisabled={!reason}
      onCancel={onCancel}
      onConfirm={submit}
    >
      <div className="confirm-dialog__group" role="radiogroup" aria-labelledby="removal-reason-label">
        <span id="removal-reason-label" className="confirm-dialog__label">Reason (required)</span>
        {REMOVAL_REASONS.map((r) => (
          <label key={r.value} className={`confirm-dialog__option${reason === r.value ? ' is-selected' : ''}`}>
            <input
              type="radio"
              name="removal-reason"
              value={r.value}
              checked={reason === r.value}
              onChange={() => setReason(r.value)}
            />
            <span>
              <strong>{r.value}</strong>
              <small>{r.hint}</small>
            </span>
          </label>
        ))}
      </div>
      <div className="confirm-dialog__field">
        <label htmlFor="removal-details">Details (optional)</label>
        <textarea
          id="removal-details"
          rows={3}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          placeholder="For example, which restricted pair"
        />
      </div>
    </ConfirmDialog>
  );
}

export function ConfirmRemovalDialog({ course, studentName, onCancel, onConfirm }) {
  return (
    <ConfirmDialog
      idPrefix="confirm-removal"
      eyebrow="Remove mandatory course"
      title={`Remove ${course.courseCode}?`}
      description={`${course.courseCode} will no longer be mandatory for ${studentName} and leaves the draft with its slots. You can add it back from this list.`}
      tone="danger"
      confirmLabel="Remove course"
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}
