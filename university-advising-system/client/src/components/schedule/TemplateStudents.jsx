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
  // Bulk assign popup: null when closed, otherwise the number picked with − / +.
  const [bulkCount, setBulkCount] = useState(null);
  const [busy, setBusy] = useState(false);
  const [toRemove, setToRemove] = useState(null);
  // Move popup: the student being moved and the group picked for them.
  const [toMove, setToMove] = useState(null);
  const [moveTo, setMoveTo] = useState('');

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

  // Why the Move button can't be used (shown on hover). Empty when it is usable.
  const moveDisabledReason = moveTargets.length === 0
    ? 'No other groups'
    : moveTargets.every((t) => t.seatsLeft === 0)
      ? 'All other groups are full'
      : '';

  // Returns true on success so a popup can stay open when the action fails.
  const run = async (action, successMessage) => {
    setBusy(true);
    try {
      await action();
      if (successMessage) showSuccess(successMessage);
      await load();
      return true;
    } catch (err) {
      showError(errorMessage(err, 'Something went wrong.'));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const openMove = (row) => {
    setMoveTo('');
    setToMove(row);
  };

  const closeMove = () => {
    if (busy) return;
    setToMove(null);
    setMoveTo('');
  };

  const confirmMove = async () => {
    const row = toMove;
    const target = moveTargets.find((t) => String(t._id) === String(moveTo));
    if (!row || !target) return;
    const ok = await run(
      () => templateService.moveStudent(id, row._id, target._id),
      `${row.fullName} moved to Group ${target.studyGroup}.`
    );
    if (ok) {
      setToMove(null);
      setMoveTo('');
    }
  };

  // The header button follows the tab: Bulk assign on Unassigned, Bulk unassign on Assigned.
  // Assign: 1 up to whichever is smaller, seats left or students waiting.
  // Unassign: 1 up to everyone currently assigned.
  const isUnassign = tab === 'assigned';
  const bulkMax = isUnassign ? assigned.length : maxAssignable;
  const plural = (n) => `${n} student${n === 1 ? '' : 's'}`;
  const bulk = isUnassign
    ? {
        button: 'Bulk unassign',
        title: 'Unassign students',
        description: 'Choose how many assigned students to remove from this group.',
        empty: 'There are no assigned students in this group.',
        confirm: 'Unassign',
        busy: 'Unassigning…',
        confirmClass: 'admin-offerings__danger',
        action: (n) => templateService.unassign(id, n),
        success: (n) => `Unassigned ${plural(n)}.`,
      }
    : {
        button: 'Bulk assign',
        title: 'Assign students',
        description: 'Choose how many unassigned students to add to this group.',
        empty: unassigned.length === 0
          ? 'There are no unassigned students left.'
          : 'This group has no seats left.',
        confirm: 'Assign',
        busy: 'Assigning…',
        confirmClass: 'admin-offerings__primary',
        action: (n) => templateService.assign(id, n),
        success: (n) => `Assigned ${plural(n)}.`,
      };

  const openBulk = () => setBulkCount(bulkMax > 0 ? 1 : 0);
  const closeBulk = () => !busy && setBulkCount(null);
  const stepBulk = (delta) =>
    setBulkCount((n) => Math.min(bulkMax, Math.max(1, n + delta)));

  const confirmBulk = async () => {
    const n = bulkCount;
    if (!n || n > bulkMax) return;
    const ok = await run(() => bulk.action(n), bulk.success(n));
    if (ok) setBulkCount(null);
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
            <button
              type="button"
              className="coordinator-advisor__action template-students__move"
              disabled={busy || !!moveDisabledReason}
              aria-label={`Move ${row.fullName} to another group`}
              onClick={() => openMove(row)}
            >
              Move
            </button>
          </span>
          <button
            type="button"
            className="coordinator-advisor__action coordinator-advisor__action--remove"
            disabled={busy}
            aria-label={`Remove ${row.fullName} from this group`}
            onClick={() => setToRemove(row)}
          >
            Remove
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
          <button
            type="button"
            className="template-list__create template-students__bulk"
            disabled={busy}
            onClick={openBulk}
          >
            {bulk.button}
          </button>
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
            className="coordinator-advisors__table template-students__table sf-table"
            emptyMessage={`No unassigned ${template.major} semester ${template.semester} students.`}
          />
        ) : (
          <Table
            columns={assignedColumns}
            data={assigned}
            keyField="_id"
            className="coordinator-advisors__table template-students__table sf-table"
            emptyMessage="No students are assigned to this group yet."
          />
        )}
      </div>

      {bulkCount !== null && (
        <div
          className="admin-offering-confirm__backdrop"
          onMouseDown={(e) => e.target === e.currentTarget && closeBulk()}
          onKeyDown={(e) => e.key === 'Escape' && closeBulk()}
        >
          <section
            className="admin-offering-confirm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="bulk-assign-title"
            aria-describedby="bulk-assign-description"
          >
            <p className="admin-offering-confirm__eyebrow">Group {template.studyGroup}</p>
            <h2 id="bulk-assign-title">{bulk.title}</h2>
            <p id="bulk-assign-description">
              {bulkMax > 0 ? bulk.description : bulk.empty}
            </p>
            {bulkMax > 0 && (
              <div className="template-students__stepper" role="group" aria-label="Number of students">
                <button
                  type="button"
                  className="admin-offerings__secondary"
                  aria-label="One fewer student"
                  disabled={busy || bulkCount <= 1}
                  onClick={() => stepBulk(-1)}
                >
                  −
                </button>
                <span className="template-students__stepper-value" aria-live="polite">{bulkCount}</span>
                <button
                  type="button"
                  className="admin-offerings__secondary"
                  aria-label="One more student"
                  disabled={busy || bulkCount >= bulkMax}
                  onClick={() => stepBulk(1)}
                >
                  +
                </button>
              </div>
            )}
            <div className="admin-offering-confirm__actions">
              <button
                type="button"
                className="admin-offerings__secondary"
                onClick={closeBulk}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                type="button"
                className={`${bulk.confirmClass} template-students__move-confirm`}
                disabled={busy || bulkMax === 0}
                onClick={confirmBulk}
              >
                {busy ? bulk.busy : bulk.confirm}
              </button>
            </div>
          </section>
        </div>
      )}

      {toMove && (
        <div
          className="admin-offering-confirm__backdrop"
          onMouseDown={(e) => e.target === e.currentTarget && closeMove()}
          onKeyDown={(e) => e.key === 'Escape' && closeMove()}
        >
          <section
            className="admin-offering-confirm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="move-student-title"
            aria-describedby="move-student-description"
          >
            <p className="admin-offering-confirm__eyebrow">Group {template.studyGroup}</p>
            <h2 id="move-student-title">Move {toMove.fullName}</h2>
            <p id="move-student-description">
              Pick the group {toMove.fullName} ({toMove.studentId}) should move to. Their schedule switches to
              that group's schedule.
            </p>
            <div className="template-students__groups" role="radiogroup" aria-label="Target group">
              {moveTargets.map((t) => {
                const full = t.seatsLeft === 0;
                const selected = String(moveTo) === String(t._id);
                const seatsText = full
                  ? 'Full'
                  : t.seatsLeft === null
                    ? 'Seats available'
                    : `${t.seatsLeft} seat${t.seatsLeft === 1 ? '' : 's'} left`;
                return (
                  <button
                    key={t._id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={`Group ${t.studyGroup}, ${seatsText}`}
                    disabled={busy || full}
                    className={`template-students__group${selected ? ' is-selected' : ''}`}
                    onClick={() => setMoveTo(t._id)}
                  >
                    <span className="template-students__group-name">Group {t.studyGroup}</span>
                    <span className="template-students__group-seats">{seatsText}</span>
                  </button>
                );
              })}
            </div>
            <div className="admin-offering-confirm__actions">
              <button
                type="button"
                className="admin-offerings__secondary"
                onClick={closeMove}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-offerings__primary template-students__move-confirm"
                disabled={busy || !moveTo}
                onClick={confirmMove}
              >
                {busy ? 'Moving…' : 'Move'}
              </button>
            </div>
          </section>
        </div>
      )}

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
