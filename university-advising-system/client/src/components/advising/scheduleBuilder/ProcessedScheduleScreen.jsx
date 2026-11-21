// Requirements 81, 82: a processed advising schedule in the schedule builder
// The same page the student sees for their weekly schedule (WeeklySchedule with the student page look),
// with a black Reopen button where the student has the download icon. Reopening needs a reason; it returns
// the schedule to Draft and hides it from the student until it is ready for review again.
import React, { useEffect, useState } from 'react';
import WeeklySchedule from '../../schedule/WeeklySchedule';
import { useToast } from '../../../context/ToastContext';
import '../../../styles/components/confirm-dialog.css';

function ReopenDialog({ studentName, busy, onCancel, onConfirm }) {
  const [reason, setReason] = useState('');

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onCancel]);

  const submit = (e) => {
    e.preventDefault();
    if (reason.trim()) onConfirm(reason.trim());
  };

  return (
    <div className="confirm-dialog__backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onCancel(); }}>
      <section className="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="reopen-title" aria-describedby="reopen-desc">
        <h2 id="reopen-title">Reopen {studentName}&apos;s schedule?</h2>
        <p id="reopen-desc">
          The schedule goes back to Draft and is hidden from the student until it is ready for review again.
        </p>
        <form className="schedule-courses__dialog-form" onSubmit={submit}>
          <label className="schedule-courses__details" htmlFor="reopen-reason">
            <span>Reason <span className="schedule-courses__required" aria-hidden="true">*</span></span>
            <textarea
              id="reopen-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Why the schedule is reopened"
              required
            />
          </label>
          <div className="confirm-dialog__actions">
            <button type="button" className="confirm-dialog__cancel" onClick={onCancel} disabled={busy}>Cancel</button>
            <button type="submit" className="confirm-dialog__submit confirm-dialog__submit--dark" disabled={!reason.trim() || busy}>
              {busy ? 'Reopening…' : 'Reopen'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

/**
 * onReopened(): called as soon as Reopen is confirmed (the shell opens mandatory courses);
 * onReopenFailed(): called when the server refuses (the shell comes back here).
 */
export default function ProcessedScheduleScreen({ builder, studentId, onReopened, onReopenFailed }) {
  const { student, busy, reopenSchedule } = builder;
  const { showToast, showSuccess } = useToast();
  const [reopening, setReopening] = useState(false);
  const studentName = student?.fullName || student?.studentId || studentId;

  // The dialog closes and the builder moves to mandatory courses at once; the server answers behind it.
  const confirmReopen = async (reason) => {
    setReopening(false);
    const pending = reopenSchedule(reason);
    if (onReopened) onReopened();
    const result = await pending;
    if (result.ok) {
      showSuccess('Schedule reopened. It is back in Draft.');
    } else {
      showToast('error', result.error);
      if (onReopenFailed) onReopenFailed();
    }
  };

  return (
    <>
      <WeeklySchedule
        studentId={studentId}
        accountLook
        cardAction={(
          <button type="button" className="btn btn--primary btn--sm" onClick={() => setReopening(true)}>
            Reopen
          </button>
        )}
      />
      {reopening && (
        <ReopenDialog
          studentName={studentName}
          busy={busy}
          onCancel={() => setReopening(false)}
          onConfirm={confirmReopen}
        />
      )}
    </>
  );
}
