// Requirements 64, 69: removing a mandatory course from the Courses screen
// Advisor: a request to the coordinator with one of the accepted reasons.
// Coordinator: a confirmation, then the course is removed directly.
// Both close as soon as they are submitted; the screen shows the change at once and reports the
// server's answer as a toast.
import React, { useState } from 'react';
import ConfirmDialog from '../../common/ConfirmDialog/ConfirmDialog';
import { REMOVAL_REASONS } from './courseRules';

export function RemovalRequestDialog({ course, studentName, onCancel, onSubmit }) {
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
      title={`Remove ${course.courseCode}?`}
      description={`The coordinator decides. ${course.courseCode} stays mandatory for ${studentName} until the request is approved.`}
      tone="primary"
      confirmLabel="Send request"
      confirmDisabled={!reason}
      onCancel={onCancel}
      onConfirm={submit}
    >
      <div className="schedule-courses__dialog-form">
        <fieldset className="schedule-courses__reasons">
          <legend>Reason</legend>
          {REMOVAL_REASONS.map((r) => (
            <label key={r.value} className="schedule-courses__reason">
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
        </fieldset>
        <label className="schedule-courses__details" htmlFor="removal-details">
          Details (optional)
          <textarea
            id="removal-details"
            rows={3}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="For example, which restricted pair"
          />
        </label>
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
