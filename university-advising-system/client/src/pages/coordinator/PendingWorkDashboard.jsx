import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Dropdown from '../../components/common/Dropdown/Dropdown';
import { useNavigate } from 'react-router-dom';
import coordinatorService from '../../services/coordinatorService';
import Table from '../../components/common/Table/Table';
import MessageSlot from '../../components/common/Toast/MessageSlot';
import { useToast } from '../../context/ToastContext';
import { formatStudentType } from '../../utils/formatUtils';
import '../administrator/adminUsers.css';
import './pendingWorkDashboard.css';
import { useSessionState } from '../../hooks/useSessionState';

// Req. 122: every request or plan waiting for the Coordinator, one row each, grouped by student type, request type
// or advisor. A row opens that request; its status is the one the request page shows.

// Pages opened from here remember it: Back returns to Pending Work and the sidebar keeps it highlighted.
const FROM = '/coordinator/pending-work';

const GROUP_OPTIONS = [
  { value: 'none', label: 'None' },
  { value: 'studentType', label: 'Student type' },
  { value: 'requestType', label: 'Request type' },
  { value: 'advisor', label: 'Advisor' },
];

// Each kind of work the Coordinator can be waiting on, and where it opens.
const WORK = {
  slotChange: { label: 'Slot change', path: (id) => `/coordinator/requests/slot-changes/${id}` },
  extraHours: { label: 'Extra hours', path: (id) => `/coordinator/requests/extra-hours?request=${id}` },
  courseRemoval: { label: 'Course removal', path: (id) => `/coordinator/requests/mandatory-removal/${id}` },
  exitExam: { label: 'Exit exam', path: (id) => `/coordinator/requests/exit-exams/${id}` },
  graduationPlan: { label: 'Graduation plan', path: (id) => `/coordinator/graduation-plans/${id}` },
  reversal: { label: 'Financial reversal', path: (id) => `/coordinator/extra-hours-financials?record=${id}` },
  // A normal student's group swap: shown for information only, so its row opens nothing.
  swap: { label: 'Group swap', path: null },
};

// Req. 122: open and completed group swaps, read from the normal student's system-derived workflow status.
const SWAP_STATUSES = { 'Swap Request Open': 'Open', 'Swap Completed': 'Completed' };
const WORK_ORDER = Object.keys(WORK);

// The students list writes "Not Assigned" when a student has no advisor.
const hasAdvisor = (row) => Boolean(row.advisor) && row.advisor !== 'Not Assigned';
const isOpen = (status) => ['pending', 'open'].includes(String(status || '').toLowerCase());
// Most lists nest the student; the slot change list puts the student ID at the top level.
const studentKey = (request) => String((request.student || request.requester)?.studentId || request.studentId || '');

// A request or plan that is waiting for the Coordinator, as { key, type, id, detail }.
function collectWork({ students, slotChanges, extraHours, removals, exitExams, plans }) {
  const work = [];
  const add = (type, record, key, detail = '') => { if (key) work.push({ key, type, id: record._id || record.id, detail }); };

  slotChanges.filter((r) => isOpen(r.status)).forEach((r) => add('slotChange', r, studentKey(r)));
  removals.filter((r) => isOpen(r.status)).forEach((r) => add('courseRemoval', r, studentKey(r), r.course?.courseCode || r.courseCode || ''));
  exitExams.filter((r) => isOpen(r.status)).forEach((r) => add('exitExam', r, studentKey(r)));
  extraHours.forEach((r) => {
    if (isOpen(r.status)) add('extraHours', r, studentKey(r));
    // A cancelled request that was already paid or deferred stays that way until the Coordinator reverses it.
    const cancelled = ['CANCELLED', 'WITHDRAWN'].includes(String(r.status || '').toUpperCase());
    if (cancelled && ['Paid', 'Deferred to Next Installment'].includes(r.settlementStatus)) add('reversal', r, studentKey(r));
  });
  plans.forEach((plan) => add('graduationPlan', plan, String(plan.student?.studentId || '')));
  students
    .filter((s) => s.studentType === 'NORMAL' && SWAP_STATUSES[s.workflowStatus])
    .forEach((s) => add('swap', { _id: s.studentId }, String(s.studentId), SWAP_STATUSES[s.workflowStatus]));
  return work;
}

export default function PendingWorkDashboard() {
  const navigate = useNavigate();
  const { showError } = useToast();

  const [students, setStudents] = useState([]);
  const [work, setWork] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [groupBy, setGroupBy] = useSessionState('coordinator:pendingWork:groupBy', 'none');
  const [search, setSearch] = useSessionState('coordinator:pendingWork:search', '');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await coordinatorService.getPendingWork();
      setStudents(data.students);
      setWork(collectWork(data));
      if (data.failed.length) {
        showError(`Some pending work could not be loaded: ${data.failed.join(', ')}. The rest is shown.`);
      }
    } catch (err) {
      setLoadError(err.response?.data?.message || 'Could not load the students. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    load();
  }, [load]);

  // One row per request or plan, with its student's details.
  const rows = useMemo(() => {
    const byId = new Map(students.map((student) => [String(student.studentId), student]));
    return work
      .filter((item) => byId.has(item.key))
      .map((item) => ({ ...byId.get(item.key), ...item, rowKey: `${item.type}-${item.id}` }))
      .sort((a, b) => WORK_ORDER.indexOf(a.type) - WORK_ORDER.indexOf(b.type) || String(a.fullName).localeCompare(String(b.fullName)));
  }, [students, work]);

  const visibleRows = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return rows.filter((row) => !term
      || [row.fullName, row.studentId, row.gucEmail, row.advisor].some((value) => String(value || '').toLocaleLowerCase().includes(term)));
  }, [rows, search]);

  const groups = useMemo(() => {
    if (groupBy === 'none') return [{ name: '', rows: visibleRows }];
    const map = new Map();
    visibleRows.forEach((row) => {
      const name = groupBy === 'studentType' ? formatStudentType(row.studentType)
        : groupBy === 'advisor' ? (hasAdvisor(row) ? row.advisor : 'No advisor')
          : WORK[row.type].label;
      if (!map.has(name)) map.set(name, []);
      map.get(name).push(row);
    });
    const names = [...map.keys()];
    if (groupBy === 'requestType') {
      const order = WORK_ORDER.map((type) => WORK[type].label);
      names.sort((a, b) => order.indexOf(a) - order.indexOf(b));
    } else {
      names.sort((a, b) => (a === 'No advisor') - (b === 'No advisor') || a.localeCompare(b));
    }
    return names.map((name) => ({ name, rows: map.get(name) }));
  }, [visibleRows, groupBy]);

  // One table per group, stacked: the same column widths keep every group's columns lined up, whatever its rows hold.
  const columns = [
    { key: 'fullName', title: 'Student', width: '30%', render: (value) => <span className="admin-users__name">{value || '—'}</span> },
    { key: 'studentId', title: 'Student ID', nowrap: true, width: '20%', render: (value) => value || '—' },
    { key: 'studentType', title: 'Type', nowrap: true, width: '20%', render: (value) => formatStudentType(value) },
    { key: 'request', title: 'Awaiting Your Action', nowrap: true, width: '30%', render: (_, row) => (row.detail ? `${WORK[row.type].label} · ${row.detail}` : WORK[row.type].label) },
  ];

  const emptyMessage = search.trim() ? 'No pending work matches this search.' : 'Nothing is waiting for you right now.';
  const hasFilters = Boolean(search.trim() || groupBy !== 'none');
  const clearFilters = () => { setSearch(''); setGroupBy('none'); };

  return (
    <div className="admin-users">
      <section className="admin-users__filters filter-bar" aria-label="Pending work filters">
        <div className="filter-bar__field filter-bar__field--grow">
          <label htmlFor="pending-work-search">Search students</label>
          <input
            id="pending-work-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name, ID, email or advisor"
          />
        </div>
        <div className="filter-bar__field filter-bar__field--fixed">
          <label htmlFor="pending-work-group">Group by:</label>
          <Dropdown
            id="pending-work-group"
            ariaLabel="Group by"
            options={GROUP_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
            value={groupBy}
            onChange={setGroupBy}
          />
        </div>
      </section>

      {hasFilters && (
        <div className="active-filters">
          {search.trim() && (
            <span className="active-filters__chip">
              Search: {search.trim()}
              <button type="button" aria-label="Remove search" onClick={() => setSearch('')}>×</button>
            </span>
          )}
          {groupBy !== 'none' && (
            <span className="active-filters__chip">
              Group by: {GROUP_OPTIONS.find((option) => option.value === groupBy)?.label}
              <button type="button" aria-label="Remove grouping" onClick={() => setGroupBy('none')}>×</button>
            </span>
          )}
          <button type="button" className="active-filters__clear" onClick={clearFilters}>Clear All</button>
        </div>
      )}

      <MessageSlot inline />

      {loadError ? (
        <div className="admin-users__load-error" role="alert">
          <p>{loadError}</p>
          <button type="button" className="admin-users__action" onClick={load}>Try Again</button>
        </div>
      ) : loading ? (
        <div className="admin-users__loading">Loading pending work…</div>
      ) : (
        <div className="pending-work__groups">
          {groups.map((group) => (
            <section key={group.name || 'all'} className="pending-work__group">
              {group.name && <h3 className="pending-work__group-title">{group.name}</h3>}
              <Table
                columns={columns}
                data={group.rows}
                keyField="rowKey"
                emptyMessage={emptyMessage}
                rowTitle={(row) => (WORK[row.type].path ? `Open the ${WORK[row.type].label.toLowerCase()} of ${row.fullName}` : undefined)}
                isRowClickable={(row) => Boolean(WORK[row.type].path)}
                onRowClick={(row) => navigate(WORK[row.type].path(row.id), { state: { from: FROM } })}
              />
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
