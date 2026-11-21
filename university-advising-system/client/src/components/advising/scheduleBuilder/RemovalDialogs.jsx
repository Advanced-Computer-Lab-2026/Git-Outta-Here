// Requirements 64, 69: removing a mandatory course from the Courses screen
// Advisor: a request to the coordinator with one of the accepted reasons.
// Coordinator: a confirmation, then the course is removed directly.
// Both close as soon as they are submitted; the screen shows the change at once and reports the
// server's answer as a toast.
import React, { useEffect, useState } from 'react';
import { REMOVAL_REASONS } from './courseRules';
import '../../../styles/components/confirm-dialog.css';

function DialogFrame({ titleId, descId, eyebrow, title, description, children, onCancel }) {
  // Escape closes the dialog, like the other confirmation dialogs.
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return (
    <div className="confirm-dialog__backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
      <section className="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descId}>
        <p className="confirm-dialog__eyebrow">{eyebrow}</p>
        <h2 id={titleId}>{title}</h2>
        <p id={descId}>{description}</p>
        {children}
      </section>
    </div>
  );
}

export function RemovalRequestDialog({ course, studentName, onCancel, onSubmit }) {
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');

  const submit = (e) => {
    e.preventDefault();
    if (!reason) return;
    onSubmit(details.trim() ? `${reason} - ${details.trim()}` : reason);
  };

  return (
    <DialogFrame
      titleId="removal-request-title"
      descId="removal-request-desc"
      eyebrow="Removal request"
      title={`Remove ${course.courseCode}?`}
      description={`The coordinator decides. ${course.courseCode} stays mandatory for ${studentName} until the request is approved.`}
      onCancel={onCancel}
    >
      <form className="schedule-courses__dialog-form" onSubmit={submit}>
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
        <div className="confirm-dialog__actions">
          <button type="button" className="confirm-dialog__cancel" onClick={onCancel}>Cancel</button>
          <button type="submit" className="confirm-dialog__submit" disabled={!reason}>
            Send request
          </button>
        </div>
      </form>
    </DialogFrame>
  );
}

export function ConfirmRemovalDialog({ course, studentName, onCancel, onConfirm }) {
  return (
    <DialogFrame
      titleId="confirm-removal-title"
      descId="confirm-removal-desc"
      eyebrow="Remove mandatory course"
      title={`Remove ${course.courseCode}?`}
      description={`${course.courseCode} will no longer be mandatory for ${studentName} and leaves the draft with its slots. You can add it back from this list.`}
      onCancel={onCancel}
    >
      <div className="confirm-dialog__actions">
        <button type="button" className="confirm-dialog__cancel" onClick={onCancel}>Cancel</button>
        <button type="button" className="confirm-dialog__submit" onClick={onConfirm}>
          Remove course
        </button>
      </div>
    </DialogFrame>
  );
}
