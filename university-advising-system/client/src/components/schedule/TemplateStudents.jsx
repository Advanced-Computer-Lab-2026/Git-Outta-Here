import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { templateService } from '../../services/templateService';
import { termService } from '../../services/termService';
import { useToast } from '../../context/ToastContext';
import Table from '../common/Table/Table';
import ConfirmDialog from '../common/ConfirmDialog/ConfirmDialog';
import { Notice } from '../administrator/ui';
import DeadlineNotice from '../common/DeadlineNotice/DeadlineNotice';
import '../../pages/coordinator/coordinatorPages.css';
import '../common/ProfileView/AccountProfileView.css';
import '../../pages/administrator/adminOfferings.css';
import './scheduleTemplate.css';

// Row action icons, drawn like the Advisors page add/remove icons (16px, round strokes).
const iconProps = {
  width: 16,
  height: 16,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2.25,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
};

const PlusIcon = () => (
  <svg {...iconProps}>
    <line x1="5" y1="12" x2="19" y2="12" />
    <line x1="12" y1="5" x2="12" y2="19" />
  </svg>
);

// Left arrow on top, right arrow below: "move to another group".
const MoveIcon = () => (
  <svg {...iconProps}>
    <path d="M20 8H4" />
    <path d="M8 4L4 8l4 4" />
    <path d="M4 16h16" />
    <path d="M16 12l4 4-4 4" />
  </svg>
);

const TrashIcon = () => (
  <svg {...iconProps}>
    <path d="M3 6h18" />
    <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
    <path d="M10 11v6" />
    <path d="M14 11v6" />
  </svg>
);

const errorMessage = (err, fallback) => err?.response?.data?.message || err?.message || fallback;

// ── Local (optimistic) versions of each action, applied before the server answers ──
// Same order as the server: both lists sorted by student ID; bulk actions take from the top.
const byStudentId = (a, b) => String(a.studentId).localeCompare(String(b.studentId));
const idSet = (rows) => new Set(rows.map((r) => String(r._id)));
const addSeats = (left, n) => (left === null ? null : left + n);

function assignLocally(d, rows) {
  const ids = idSet(rows);
  return {
    ...d,
    assigned: [...d.assigned, ...rows].sort(byStudentId),
    unassigned: d.unassigned.filter((r) => !ids.has(String(r._id))),
    seatsLeft: addSeats(d.seatsLeft, -rows.length),
  };
}

function unassignLocally(d, rows) {
  const ids = idSet(rows);
  return {
    ...d,
    assigned: d.assigned.filter((r) => !ids.has(String(r._id))),
    unassigned: [...d.unassigned, ...rows].sort(byStudentId),
    seatsLeft: addSeats(d.seatsLeft, rows.length),
  };
}

function moveLocally(d, row, targetId) {
  return {
    ...d,
    assigned: d.assigned.filter((r) => String(r._id) !== String(row._id)),
    seatsLeft: addSeats(d.seatsLeft, 1),
    moveTargets: d.moveTargets.map((t) =>
      String(t._id) === String(targetId) ? { ...t, seatsLeft: addSeats(t.seatsLeft, -1) } : t
    ),
  };
}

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

  // Bumped by every change; a reload that started before a newer change is thrown away so it
  // can't briefly put back rows the user just moved.
  const version = useRef(0);

  const load = useCallback(async () => {
    const startedAt = version.current;
    try {
      const res = await templateService.getStudents(id);
      if (startedAt !== version.current) return;
      setData(res.data);
      setError('');
    } catch (err) {
      if (startedAt === version.current) setError(errorMessage(err, 'Could not load this template.'));
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  // Reqs. 16, 17: after the template term's swap deadline students can no longer be assigned, unassigned,
  // moved or removed (the server refuses too). '' while open or unknown, otherwise the message to show.
  const termName = data?.template?.term || '';
  const [closedMessage, setClosedMessage] = useState('');
  useEffect(() => {
    if (!termName) return undefined;
    let cancelled = false;
    termService.getAll()
      .then((res) => {
        const terms = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
        const term = terms.find((t) => t?.name === termName);
        const deadline = term?.scheduleSwapDeadline ? new Date(term.scheduleSwapDeadline).getTime() : NaN;
        const closed = !Number.isNaN(deadline) && deadline < Date.now();
        if (!cancelled) {
          setClosedMessage(closed
            ? `The swap deadline for ${termName} has passed. Students can no longer be assigned to or removed from this group.`
            : '');
        }
      })
      .catch(() => { if (!cancelled) setClosedMessage(''); });
    return () => { cancelled = true; };
  }, [termName]);

  // Escape closes whichever popup is open (listening on the document, since focus usually
  // isn't inside the popup when the key is pressed).
  const popupOpen = bulkCount !== null || toMove !== null || toRemove !== null;
  useEffect(() => {
    if (!popupOpen) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      setBulkCount(null);
      setToMove(null);
      setMoveTo('');
      setToRemove(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [popupOpen]);

  if (error && !data) return <div className="coordinator-advisors"><Notice variant="error">{error}</Notice></div>;
  if (!data) return <div className="coordinator-advisors"><p>Loading…</p></div>;

  const { template, seatsLeft, capacity, assigned, unassigned, moveTargets } = data;
  const maxAssignable = Math.min(seatsLeft ?? Infinity, unassigned.length);

  // Why the Move button can't be used (shown on hover). Empty when it is usable.
  const moveDisabledReason = moveTargets.length === 0
    ? 'No other groups'
    : moveTargets.every((t) => t.seatsLeft === 0)
      ? 'All other groups are full'
      : '';

  // Optimistic update: the table, counts and seats change at once, the request runs after, and a
  // silent reload syncs with the server. If the server refuses, the old state comes back with
  // the error. Action buttons stay disabled while a request is in flight so two changes can't race.
  const mutate = async (applyLocally, action, successMessage) => {
    const before = data;
    version.current += 1;
    setData((d) => applyLocally(d));
    setBusy(true);
    try {
      await action();
      // A single assign, remove or move has no message: the row moves between the tabs and the counts and seats change at
      // once. Only the bulk actions say how many students were changed.
      if (successMessage) showSuccess(successMessage);
      load();
    } catch (err) {
      version.current += 1;
      setData(before);
      showError(errorMessage(err, 'The change could not be saved and was undone. Try again in a moment.'));
    } finally {
      setBusy(false);
    }
  };

  const openMove = (row) => {
    setMoveTo('');
    setToMove(row);
  };

  const closeMove = () => {
    setToMove(null);
    setMoveTo('');
  };

  const confirmMove = () => {
    const row = toMove;
    const target = moveTargets.find((t) => String(t._id) === String(moveTo));
    if (!row || !target) return;
    closeMove();
    mutate(
      (d) => moveLocally(d, row, target._id),
      () => templateService.moveStudent(id, row._id, target._id)
    );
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
        description: 'Choose how many students to remove from this group.',
        empty: 'There are no assigned students in this group.',
        confirm: 'Unassign',
        confirmClass: 'admin-offerings__danger',
        applyLocally: (d, n) => unassignLocally(d, d.assigned.slice(0, n)),
        action: (n) => templateService.unassign(id, n),
        success: (n) => `Unassigned ${plural(n)}.`,
      }
    : {
        button: 'Bulk assign',
        title: 'Assign students',
        description: 'Choose how many students to add to this group.',
        empty: unassigned.length === 0
          ? 'There are no unassigned students left.'
          : 'This group has no seats left.',
        confirm: 'Assign',
        confirmClass: 'admin-offerings__primary template-students__confirm',
        applyLocally: (d, n) => assignLocally(d, d.unassigned.slice(0, n)),
        action: (n) => templateService.assign(id, n),
        success: (n) => `Assigned ${plural(n)}.`,
      };

  const openBulk = () => setBulkCount(bulkMax > 0 ? 1 : 0);
  const closeBulk = () => setBulkCount(null);
  const stepBulk = (delta) =>
    setBulkCount((n) => Math.min(bulkMax, Math.max(1, n + delta)));

  const confirmBulk = () => {
    const n = bulkCount;
    if (!n || n > bulkMax) return;
    const { applyLocally, action, success } = bulk;
    closeBulk();
    mutate((d) => applyLocally(d, n), () => action(n), success(n));
  };

  const noSeats = seatsLeft !== null && seatsLeft <= 0;

  const closed = Boolean(closedMessage);
  // After the deadline the lists are read-only: no Actions column and no bulk button.
  const withActions = (columns) => (closed ? columns.filter((c) => c.key !== 'actions') : columns);

  const unassignedColumns = withActions([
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
            className="icon-btn icon-btn--lg"
            disabled={busy || noSeats}
            title={noSeats ? 'No seats left' : 'Assign to this group'}
            aria-label={`Assign ${row.fullName} to this group`}
            onClick={() => mutate(
              (d) => assignLocally(d, [row]),
              () => templateService.assignStudent(id, row._id)
            )}
          >
            <PlusIcon />
          </button>
        </div>
      ),
    },
  ]);

  const assignedColumns = withActions([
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
            title={moveDisabledReason || 'Move to another group'}
          >
            <button
              type="button"
              className="icon-btn icon-btn--lg template-students__move"
              disabled={busy || !!moveDisabledReason}
              aria-label={`Move ${row.fullName} to another group`}
              onClick={() => openMove(row)}
            >
              <MoveIcon />
            </button>
          </span>
          <button
            type="button"
            className="icon-btn icon-btn--lg is-danger"
            disabled={busy}
            title="Remove from this group"
            aria-label={`Remove ${row.fullName} from this group`}
            onClick={() => setToRemove(row)}
          >
            <TrashIcon />
          </button>
        </div>
      ),
    },
  ]);

  return (
    <section className="acct-page">
      <DeadlineNotice>{closedMessage}</DeadlineNotice>
      {error && <Notice variant="error">{error}</Notice>}

      <article className="acct-card">
        <div className="acct-identity acct-identity--in-card template-students__identity">
          <div className="acct-identity__copy">
            <h3 className="acct-identity__name">
              {template.major} · Semester {template.semester} · Group {template.studyGroup}
            </h3>
            <p className="acct-identity__meta">
              {capacity === null
                ? `Assigned ${assigned.length} · No seat limit`
                : `Assigned ${assigned.length}/${capacity} · ${seatsLeft} seat${seatsLeft === 1 ? '' : 's'} left`}
            </p>
          </div>
          {!closed && (
            <button
              type="button"
              className="btn btn--primary template-list__create template-students__bulk"
              disabled={busy}
              onClick={openBulk}
            >
              {bulk.button}
            </button>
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
            className="coordinator-advisors__table template-students__table"
            emptyMessage={`No unassigned ${template.major} semester ${template.semester} students.`}
          />
        ) : (
          <Table
            columns={assignedColumns}
            data={assigned}
            keyField="_id"
            className="coordinator-advisors__table template-students__table"
            emptyMessage="No students are assigned to this group yet."
          />
        )}
      </div>

      {bulkCount !== null && (
        <ConfirmDialog
          idPrefix="bulk-assign"
          eyebrow={`Group ${template.studyGroup}`}
          title={bulk.title}
          description={bulkMax > 0 ? bulk.description : bulk.empty}
          tone={bulk.confirmClass.includes('danger') ? 'danger' : 'primary'}
          confirmLabel={bulk.confirm}
          confirmDisabled={bulkMax === 0}
          busy={busy}
          onCancel={closeBulk}
          onConfirm={confirmBulk}
        >
          {bulkMax > 0 && (
            <div className="template-students__stepper" role="group" aria-label="Number of students">
              <button
                type="button"
                className="template-students__step-btn"
                aria-label="One fewer student"
                disabled={busy || bulkCount <= 1}
                onClick={() => stepBulk(-1)}
              >
                −
              </button>
              <span className="template-students__stepper-value" aria-live="polite">{bulkCount}</span>
              <button
                type="button"
                className="template-students__step-btn"
                aria-label="One more student"
                disabled={busy || bulkCount >= bulkMax}
                onClick={() => stepBulk(1)}
              >
                +
              </button>
            </div>
          )}
        </ConfirmDialog>
      )}

      {toMove && (
        <ConfirmDialog
          idPrefix="move-student"
          eyebrow={`Group ${template.studyGroup}`}
          title={`Move ${toMove.fullName}`}
          description="Choose a group to move this student to."
          tone="primary"
          confirmLabel="Move"
          confirmDisabled={!moveTo}
          busy={busy}
          onCancel={closeMove}
          onConfirm={confirmMove}
        >
          {/* Radio options two per row, styled like the students filter drawer's options. */}
          <div className="template-students__groups" role="radiogroup" aria-label="Target group">
            {/* Full groups aren't offered at all (if every group is full, Move is disabled in the row). */}
            {moveTargets.filter((t) => t.seatsLeft !== 0).map((t) => {
              const selected = String(moveTo) === String(t._id);
              return (
                <label
                  key={t._id}
                  className={`template-students__group${selected ? ' is-selected' : ''}`}
                >
                  <input
                    type="radio"
                    name="move-target"
                    value={t._id}
                    checked={selected}
                    disabled={busy}
                    onChange={() => setMoveTo(t._id)}
                  />
                  <span className="template-students__group-name">Group {t.studyGroup}</span>
                </label>
              );
            })}
          </div>
        </ConfirmDialog>
      )}

      {toRemove && (
        <ConfirmDialog
          idPrefix="remove-student"
          eyebrow={`Group ${template.studyGroup}`}
          title="Remove this student from the group?"
          description={`${toRemove.fullName} will move back to the unassigned list.`}
          tone="danger"
          confirmLabel="Remove"
          busy={busy}
          onCancel={() => setToRemove(null)}
          onConfirm={() => {
            const row = toRemove;
            setToRemove(null);
            mutate(
              (d) => unassignLocally(d, [row]),
              () => templateService.removeStudent(id, row._id)
            );
          }}
        />
      )}
    </section>
  );
}
