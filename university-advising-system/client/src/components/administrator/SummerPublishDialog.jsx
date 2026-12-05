// Requirements: 133 — publishing a Summer offering with its minimum enrolment

import React, { useState } from 'react';
import ConfirmDialog from '../common/ConfirmDialog/ConfirmDialog';
import './summerPublishDialog.css';

export default function SummerPublishDialog({ courseCode, result, minVotes, warning, busy, error, onCancel, onConfirm }) {
  const [minimum, setMinimum] = useState(result?.minEnrollment ? String(result.minEnrollment) : '');
  const value = Number(minimum);
  const valid = Number.isInteger(value) && value > 0 && (!result?.capacity || value <= result.capacity);

  return (
    <ConfirmDialog
      idPrefix="summer-publish"
      title={`Publish ${courseCode} for the Summer?`}
      description={[`It received ${result?.votes ?? 0} votes (minimum ${minVotes}). Advising students are told registration is open.`, warning].filter(Boolean).join(' ')}
      confirmLabel="Publish"
      busy={busy}
      error={error}
      confirmDisabled={!valid}
      onCancel={onCancel}
      onConfirm={() => onConfirm(value)}
    >
      <label className="summer-publish__field" htmlFor="summer-min-enrollment">
        <span>Minimum enrolment (capacity {result?.capacity ?? 0})</span>
        <input
          id="summer-min-enrollment"
          type="number"
          min="1"
          max={result?.capacity || undefined}
          step="1"
          placeholder="e.g. 15"
          value={minimum}
          onChange={(e) => setMinimum(e.target.value)}
        />
      </label>
    </ConfirmDialog>
  );
}
