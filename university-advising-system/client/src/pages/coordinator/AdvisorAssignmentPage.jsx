import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { studentService } from '../../services/studentService';
import Table from '../../components/common/Table/Table';
import MessageSlot from '../../components/common/Toast/MessageSlot';
import ConfirmDialog from '../../components/common/ConfirmDialog/ConfirmDialog';
import StatusText from '../../components/common/StatusText/StatusText';
import { usePageTitleSuffix } from '../../components/layout/PageTitleContext';
import { useToast } from '../../context/ToastContext';
import '../administrator/adminUsers.css';
import './coordinatorStudentDetails.css';
import { useSessionState } from '../../hooks/useSessionState';

// Req. 14: assign or reassign the advisor of an advising student, and see the advisor history.
// Reassigning keeps the student's schedule, requests, plans and advisor history.

// Assigned and removed show the date only (no time).
function displayDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// Shared column grid for the two stacked tables: Name and Email (centred) have the same widths in
// both, so the emails line up. In the history table Status takes the remaining width, so it starts
// right after Email; Assigned and Removed have fixed widths. In the advisor table the Action column
// takes the remaining width and its button sits at the right edge, in line with Removed below,
// so there is no empty space beside the button.
const NAME_WIDTH = '24%';
const EMAIL_WIDTH = '32%';
const DATE_WIDTH = 128;

function isActiveAdvisor(advisor) {
  return advisor.status === 'ACTIVE' && advisor.user?.status === 'ACTIVE';
}

export default function AdvisorAssignmentPage() {
  const { id } = useParams();
  const { showSuccess } = useToast();

  const [student, setStudent] = useState(null);
  const [advisors, setAdvisors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useSessionState('coordinator:advisorAssignment:search', '');
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [assignError, setAssignError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [studentData, advisorList] = await Promise.all([
        studentService.getStudentDetails(id),
        studentService.getAllAdvisors(),
      ]);
      setStudent(studentData);
      setAdvisors(Array.isArray(advisorList) ? advisorList : []);
    } catch (err) {
      setLoadError(err.response?.data?.message || 'Could not load this student. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  usePageTitleSuffix(student?.fullName);

  const current = student && typeof student.advisor === 'object' && student.advisor !== null ? student.advisor : null;
  const isAdvising = String(student?.studentType || '').toUpperCase() === 'ADVISING';
  const isActiveStudent = String(student?.enrollmentStatus || 'ACTIVE').toUpperCase() === 'ACTIVE';

  const isCurrentAdvisor = useCallback((advisor) => Boolean(current) && (
    String(current.id || current._id || '') === String(advisor._id)
    || (current.email || '').toLowerCase() === (advisor.user?.email || '').toLowerCase()
  ), [current]);

  const visibleAdvisors = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return advisors
      .filter(isActiveAdvisor)
      .filter((advisor) => !term
        || advisor.user?.fullName?.toLocaleLowerCase().includes(term)
        || advisor.user?.email?.toLocaleLowerCase().includes(term))
      .map((advisor) => ({ ...advisor, isCurrent: isCurrentAdvisor(advisor) }));
  }, [advisors, search, isCurrentAdvisor]);

  // Current advisor first, then former advisors, newest first.
  const history = useMemo(() => {
    const former = Array.isArray(student?.advisorHistory)
      ? [...student.advisorHistory]
          .filter((entry) => Boolean(entry?.removedAt))
          .sort((a, b) => new Date(b.removedAt || b.assignedAt || 0) - new Date(a.removedAt || a.assignedAt || 0))
          .map((entry, index) => ({ ...entry, rowKey: `former-${index}`, isCurrent: false }))
      : [];
    return [
      ...(current ? [{ advisor: current, assignedAt: student.currentAdvisorAssignedAt || null, removedAt: null, rowKey: 'current', isCurrent: true }] : []),
      ...former,
    ];
  }, [student, current]);

  const confirmAssign = async () => {
    if (!pending || !student) return;
    setBusy(true);
    setAssignError('');
    try {
      await studentService.assignAdvisor(student._id || id, pending._id);
      const updated = await studentService.getStudentDetails(id);
      setStudent(updated);
      setPending(null);
      showSuccess(
        `${pending.user?.fullName || 'The advisor'} is now the advisor of ${updated?.fullName || 'this student'}. Their schedule, requests, plans and advisor history are kept.`,
        'Advisor assigned'
      );
    } catch (err) {
      setAssignError(err.response?.data?.message || err.message || 'Could not assign this advisor. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <div className="admin-users__loading">Loading advisors…</div>;

  if (loadError || !student) {
    return (
      <div className="admin-users__load-error" role="alert">
        <p>{loadError || 'Student not found.'}</p>
        <button type="button" className="admin-users__action" onClick={load}>Try Again</button>
      </div>
    );
  }

  if (!isAdvising) {
    return <div className="admin-users__load-error" role="alert"><p>Only advising students have an advisor.</p></div>;
  }

  const advisorColumns = [
    { key: 'fullName', title: 'Name', width: NAME_WIDTH, render: (_, row) => <span className="admin-users__name">{row.user?.fullName || 'Name unavailable'}</span> },
    { key: 'email', title: 'Email', width: EMAIL_WIDTH, align: 'center', render: (_, row) => row.user?.email || 'Email unavailable' },
    {
      key: 'actions',
      title: <span className="coordinator-assignment__end">Action</span>,
      nowrap: true,
      render: (_, row) => (
        <span className="coordinator-assignment__end">
        <button
          type="button"
          className="btn btn--outline btn--sm"
          disabled={row.isCurrent || !isActiveStudent}
          title={isActiveStudent ? undefined : 'Cannot assign an advisor to an inactive student'}
          onClick={() => { setAssignError(''); setPending(row); }}
        >
          {row.isCurrent ? 'Assigned' : current ? 'Reassign' : 'Assign'}
        </button>
        </span>
      ),
    },
  ];

  const historyColumns = [
    { key: 'name', title: 'Advisor', width: NAME_WIDTH, render: (_, row) => <span className="admin-users__name">{row.advisor?.name || 'Advisor unavailable'}</span> },
    { key: 'email', title: 'Email', width: EMAIL_WIDTH, align: 'center', render: (_, row) => row.advisor?.email || '—' },
    {
      key: 'status',
      title: 'Status',
      nowrap: true,
      render: (_, row) => (
        <StatusText tone={row.isCurrent ? 'active' : 'muted'}>{row.isCurrent ? 'Current advisor' : 'Former advisor'}</StatusText>
      ),
    },
    { key: 'assignedAt', title: 'Assigned', nowrap: true, width: DATE_WIDTH, render: (value) => displayDate(value) },
    { key: 'removedAt', title: 'Removed', nowrap: true, width: DATE_WIDTH, render: (value) => displayDate(value) },
  ];

  return (
    <div className="admin-users">
      <section className="admin-users__filters filter-bar" aria-label="Advisor search">
        <div className="filter-bar__field filter-bar__field--grow">
          <label htmlFor="assign-advisor-search">Search advisors</label>
          <input
            id="assign-advisor-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name or email"
          />
        </div>
      </section>

      <MessageSlot inline />

      <Table
        columns={advisorColumns}
        data={visibleAdvisors}
        keyField="_id"
        emptyMessage={search.trim() ? 'No active advisors match this search.' : 'No active advisors available.'}
      />

      <hr className="coordinator-assignment__divider" />
      <Table
        columns={historyColumns}
        data={history}
        keyField="rowKey"
        emptyMessage="No advisor has been assigned to this student yet."
      />

      {pending && (
        <ConfirmDialog
          idPrefix="assign-advisor"
          eyebrow="Academic Advisor"
          title={current ? 'Reassign this advisor?' : 'Assign this advisor?'}
          description={current
            ? `${student.fullName} will be advised by ${pending.user?.fullName} instead of ${current.name}. The student's schedule, requests, plans and advisor history are kept.`
            : `${pending.user?.fullName} will become the advisor of ${student.fullName}.`}
          tone="primary"
          confirmLabel={busy ? 'Saving…' : current ? 'Reassign Advisor' : 'Assign Advisor'}
          error={assignError}
          busy={busy}
          onCancel={() => setPending(null)}
          onConfirm={confirmAssign}
        />
      )}
    </div>
  );
}
