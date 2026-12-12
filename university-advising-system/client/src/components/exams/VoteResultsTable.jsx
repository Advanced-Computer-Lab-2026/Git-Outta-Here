import React, { useState } from 'react';
import Table from '../common/Table/Table';
import Dropdown from '../common/Dropdown/Dropdown';
import ConfirmDialog from '../common/ConfirmDialog/ConfirmDialog';
import { SwapIcon } from '../common/Icons/Icons';
import { useSessionState } from '../../hooks/useSessionState';
import { formatExamDate, slotOf } from '../../utils/examFormat';

/**
 * Req. 181 — the voting results: only the pairs of exams students asked to swap, the most requested first, with the
 * percentage of the students registered in both who asked. No names. With `canApply` (the Coordinator, after voting
 * closes) an Actions column swaps a pair through the same swap as the schedule grid; a swapped pair has no action left.
 */
export default function VoteResultsTable({ intro, type, rows, voting, canApply, busy, onSwap }) {
  const [semester, setSemester] = useSessionState('exams:results:semester-filter', '');
  const [pending, setPending] = useState(null); // the row waiting for its confirmation

  if (!rows.length) {
    let text = 'No swaps were requested.';
    if (voting === 'OPEN') text = 'No swaps have been requested yet.';
    else if (canApply) text = 'No swaps were requested. You can publish the final version.';
    return (
      <section className="exams__results" aria-label="Requested swaps">
        {intro}
        <p className="exams__empty">{text}</p>
      </section>
    );
  }

  const semesters = [...new Set(rows.flatMap((row) => row.semesters))].sort((a, b) => a - b);
  const active = semesters.map(String).includes(semester) ? semester : '';
  const shown = rows
    .filter((row) => !active || row.semesters.map(String).includes(active))
    .map((row) => ({ ...row, key: `${row.courseA.courseCode}|${row.courseB.courseCode}` }));

  const exam = (value) => (
    <span title={value.courseName}>
      <strong>{value.courseCode}</strong>
      <span className="exams__result-when">
        {value.date ? `${formatExamDate(value.date)}, ${slotOf(type, value.slot)?.start || ''}` : 'No exam placed'}
      </span>
    </span>
  );

  const columns = [
    { key: 'courseA', title: 'Course', render: exam },
    { key: 'courseB', title: 'Switch with', render: exam },
    { key: 'percent', title: 'Requests', render: (value) => `${value}%` },
    canApply && {
      key: 'actions',
      title: 'Actions',
      nowrap: true,
      width: 112,
      render: (_, row) => {
        if (row.state === 'SWAPPED') return null;
        const label = `Swap ${row.courseA.courseCode} and ${row.courseB.courseCode}`;
        return (
          <button
            type="button"
            className="icon-btn"
            aria-label={label}
            title={row.state === 'UNAVAILABLE' ? row.reason : label}
            disabled={busy || row.state === 'UNAVAILABLE'}
            onClick={() => setPending(row)}
          >
            <SwapIcon />
          </button>
        );
      },
    },
  ].filter(Boolean);

  return (
    <section className="exams__results" aria-label="Requested swaps">
      <div className="exams__results-head">
        {intro}
        {semesters.length > 1 && (
          <div className="exams__results-filter">
            <Dropdown
              ariaLabel="Semester"
              noun="semesters"
              options={[{ value: '', label: 'All semesters' }, ...semesters.map((n) => ({ value: String(n), label: `Semester ${n}` }))]}
              value={active}
              onChange={setSemester}
            />
          </div>
        )}
      </div>
      <Table columns={columns} data={shown} keyField="key" minWidth={560} />

      {pending && (
        <ConfirmDialog
          idPrefix="exam-result-swap"
          title="Swap these exams?"
          description={`${pending.courseA.courseCode} and ${pending.courseB.courseCode} exchange their dates and times.${type === 'FINAL' ? ' Each second-chance midterm moves with its final.' : ''} To reverse it, use the Schedule tab.`}
          tone="primary"
          confirmLabel="Swap"
          busy={busy}
          onCancel={() => setPending(null)}
          onConfirm={async () => {
            await onSwap(pending.courseA.courseCode, pending.courseB.courseCode);
            setPending(null);
          }}
        />
      )}
    </section>
  );
}
