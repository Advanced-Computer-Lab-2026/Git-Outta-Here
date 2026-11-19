import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { templateService } from '../../services/templateService';
import { useToast } from '../../context/ToastContext';
import Table from '../common/Table/Table';
import { Notice } from '../administrator/ui';
import '../common/StudentFilters/StudentsPageStyles.css';
import '../../pages/coordinator/coordinatorPages.css';
import '../common/ProfileView/AccountProfileView.css';
import '../../pages/administrator/adminOfferings.css';
import './scheduleTemplate.css';

const errorMessage = (err, fallback) => err?.response?.data?.message || err?.message || fallback;

export default function TemplateStudents() {
  const { id } = useParams();
  const { showSuccess, showError } = useToast();

  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('unassigned');
  const [count, setCount] = useState('');
  const [busy, setBusy] = useState(false);
  const [toRemove, setToRemove] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await templateService.getStudents(id);
      setData(res.data);
      setError('');
    } catch (err) {
      setError(errorMessage(err, 'Could not load this template.'));
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  if (error && !data) return <div className="coordinator-advisors"><Notice variant="error">{error}</Notice></div>;
  if (!data) return <div className="coordinator-advisors"><p>Loading…</p></div>;

  const { template, seatsLeft, assigned, unassigned, moveTargets } = data;
  const maxAssignable = Math.min(seatsLeft ?? Infinity, unassigned.length);

  // Why the Move to… dropdown can't be used (shown on hover). Empty when it is usable.
  const moveDisabledReason = moveTargets.length === 0
    ? 'No other groups'
    : moveTargets.every((t) => t.seatsLeft === 0)
      ? 'All other groups are full'
      : '';

  const run = async (action, successMessage) => {
    setBusy(true);
    try {
      await action();
      if (successMessage) showSuccess(successMessage);
      await load();
    } catch (err) {
      showError(errorMessage(err, 'Something went wrong.'));
    } finally {
      setBusy(false);
    }
  };

  const handleAssign = () => {
    const n = Number(count);
    if (!Number.isInteger(n) || n < 1) return showError('Enter a whole number of students.');
    if (n > maxAssignable) return showError(`You can assign at most ${maxAssignable}.`);
    run(async () => {
      await templateService.assign(id, n);
      setCount('');
    }, `Assigned ${n} student${n === 1 ? '' : 's'}.`);
  };

  const noSeats = seatsLeft !== null && seatsLeft <= 0;

  const unassignedColumns = [
    { key: 'fullName', title: 'Name' },
    { key: 'studentId', title: 'Student ID' },
    {
      key: 'actions',
      title: 'Actions',
      nowrap: true,
      render: (_, row) => (
        <div className="template-list__actions">
          <button
            type="button"
            className="coordinator-advisor__action"
            disabled={busy || noSeats}
            title={noSeats ? 'No seats left' : undefined}
            aria-label={`Assign ${row.fullName} to this group`}
            onClick={() => run(() => templateService.assignStudent(id, row._id), `${row.fullName} assigned.`)}
          >
            Assign
          </button>
        </div>
      ),
    },
  ];

  const assignedColumns = [
    { key: 'fullName', title: 'Name' },
    { key: 'studentId', title: 'Student ID' },
    {
      key: 'actions',
      title: 'Actions',
      nowrap: true,
      render: (_, row) => (
        <div className="template-list__actions">
          <span
            className="template-students__move-wrap"
            title={moveDisabledReason || undefined}
          >
          <select
            className="coordinator-advisor__action template-students__move"
            value=""
            disabled={busy || !!moveDisabledReason}
            aria-label={`Move ${row.fullName} to another group`}
            onChange={(e) => {
              if (e.target.value) {
                run(
                  () => templateService.moveStudent(id, row._id, e.target.value),
                  `${row.fullName} moved.`
                );
              }
            }}
          >
            <option value="">Move to…</option>
            {moveTargets.map((t) => (
              <option key={t._id} value={t._id} disabled={t.seatsLeft === 0}>
                Group {t.studyGroup}
                {t.seatsLeft === null ? '' : ` (${t.seatsLeft} seat${t.seatsLeft === 1 ? '' : 's'} left)`}
              </option>
            ))}
          </select>
          </span>
          <button
            type="button"
            className="coordinator-advisor__action coordinator-advisor__action--remove template-list__icon-btn"
            disabled={busy}
            title="Remove from this group"
            aria-label={`Remove ${row.fullName} from this group`}
            onClick={() => setToRemove(row)}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 6h18" />
              <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
              <path d="M10 11v6" />
              <path d="M14 11v6" />
            </svg>
          </button>
        </div>
      ),
    },
  ];

  return (
    <section className="acct-page">
      {error && <Notice variant="error">{error}</Notice>}

      <article className="acct-card">
        <div className="acct-identity acct-identity--in-card template-students__identity">
          <div className="acct-identity__copy">
            <h3 className="acct-identity__name">
              {template.major} · Semester {template.semester} · Group {template.studyGroup}
            </h3>
          </div>
          {tab === 'unassigned' && (
            <div className="template-students__assign">
              <input
                id="assign-count"
                type="number"
                min="1"
                max={maxAssignable}
                value={count}
                aria-label="Number of students to assign"
                disabled={busy || maxAssignable === 0}
                placeholder={maxAssignable === 0 ? 'None available' : `Students (max ${maxAssignable})`}
                onChange={(e) => setCount(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAssign()}
              />
              <button
                type="button"
                className="template-list__create"
                disabled={busy || maxAssignable === 0 || !count}
                onClick={handleAssign}
              >
                Assign
              </button>
            </div>
          )}
        </div>

        <div className="acct-tabs" role="tablist" aria-label="Students">
          {[
            ['unassigned', `Unassigned (${unassigned.length})`],
            ['assigned', `Assigned (${assigned.length})`],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              className={`acct-tab${tab === key ? ' is-active' : ''}`}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>

      </article>

      <div className="coordinator-advisors">
        {tab === 'unassigned' ? (
          <Table
            columns={unassignedColumns}
            data={unassigned}
            keyField="_id"
            className="coordinator-advisors__table sf-table"
            emptyMessage={`No unassigned ${template.major} semester ${template.semester} students.`}
          />
        ) : (
          <Table
            columns={assignedColumns}
            data={assigned}
            keyField="_id"
            className="coordinator-advisors__table sf-table"
            emptyMessage="No students are assigned to this group yet."
          />
        )}
      </div>

      {toRemove && (
        <div
          className="admin-offering-confirm__backdrop"
          onMouseDown={(e) => e.target === e.currentTarget && !busy && setToRemove(null)}
        >
          <section
            className="admin-offering-confirm"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="remove-student-title"
            aria-describedby="remove-student-description"
          >
            <div className="admin-offering-confirm__icon" aria-hidden="true">!</div>
            <p className="admin-offering-confirm__eyebrow">Group {template.studyGroup}</p>
            <h2 id="remove-student-title">Remove this student from the group?</h2>
            <p id="remove-student-description">
              {toRemove.fullName} ({toRemove.studentId}) will lose this group's schedule and go back to the
              unassigned list. Their seat becomes available again.
            </p>
            <div className="admin-offering-confirm__actions">
              <button
                type="button"
                className="admin-offerings__secondary"
                onClick={() => setToRemove(null)}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-offerings__danger"
                disabled={busy}
                onClick={async () => {
                  const row = toRemove;
                  await run(() => templateService.removeStudent(id, row._id), `${row.fullName} removed.`);
                  setToRemove(null);
                }}
              >
                {busy ? 'Removing…' : 'Remove'}
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
