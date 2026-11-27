// Requirements 81, 82: a processed advising schedule in the schedule builder
// The same page the student sees for their weekly schedule (WeeklySchedule with the student page look),
// with a black Reopen button where the student has the download icon. Reopening needs a reason; it returns
// the schedule to Draft and hides it from the student until it is ready for review again.
import React, { useState } from 'react';
import WeeklySchedule from '../../schedule/WeeklySchedule';
import { useToast } from '../../../context/ToastContext';
import ConfirmDialog from '../../common/ConfirmDialog/ConfirmDialog';

function ReopenDialog({ studentName, busy, onCancel, onConfirm }) {
  const [reason, setReason] = useState('');

  return (
    <ConfirmDialog
      idPrefix="reopen"
      eyebrow="Advising Schedule"
      title={`Reopen ${studentName}'s schedule?`}
      description="The schedule goes back to Draft."
      tone="primary"
      confirmLabel={busy ? 'Reopening…' : 'Reopen'}
      confirmDisabled={!reason.trim()}
      busy={busy}
      onCancel={onCancel}
      onConfirm={() => { if (reason.trim()) onConfirm(reason.trim()); }}
    >
      <div className="confirm-dialog__field">
        <label htmlFor="reopen-reason">Reason (required)</label>
        <textarea
          id="reopen-reason"
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Why the schedule is reopened"
        />
      </div>
    </ConfirmDialog>
  );
}

/**
 * onReopened(): called as soon as Reopen is confirmed (the shell opens mandatory courses);
 * onReopenFailed(): called when the server refuses (the shell comes back here).
 * canReopen: false after the advising deadline (Reqs. 16, 17), which removes the Reopen button.
 */
export default function ProcessedScheduleScreen({ builder, studentId, canReopen = true, onReopened, onReopenFailed }) {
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
        cardAction={canReopen ? (
          <button type="button" className="btn btn--primary btn--sm schedule-builder__btn" onClick={() => setReopening(true)}>
            Reopen
          </button>
        ) : null}
      />
      {canReopen && reopening && (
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
