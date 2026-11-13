import React, { useCallback, useEffect, useMemo, useState } from 'react';
import coordinatorService from '../../services/coordinatorService';
import { Notice, StateBlock } from '../../components/administrator/ui';
import Table from '../../components/common/Table/Table';
import CoordinatorLayout from '../../components/coordinator/CoordinatorLayout';
import { useToast } from '../../context/ToastContext';
import './coordinatorPages.css';

function getErrorMessage(error, fallback) {
  return error.response?.data?.message || error.message || fallback;
}

function isActiveAdvisor(advisor) {
  return advisor.status === 'ACTIVE'
    && advisor.user?.status === 'ACTIVE'
    && Boolean(advisor.user?.registeredStaff);
}

function ActionButton({ active, disabled, onClick }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`coordinator-advisor__action${active ? ' coordinator-advisor__action--remove' : ''}`}
    >
      {disabled ? 'Please wait' : active ? 'Remove' : 'Add'}
    </button>
  );
}

function StatusIndicator({ active }) {
  return (
    <span className={`coordinator-advisors__status${active ? ' is-active' : ' is-inactive'}`}>
      <span aria-hidden="true" />
      {active ? 'Active' : 'Inactive'}
    </span>
  );
}

function AdvisorDetails({ advisor, students, onClose }) {
  if (!advisor) return null;
  const assignedStudents = students.filter(
    (student) => student.advisor === advisor.user?.fullName
  );
  const active = isActiveAdvisor(advisor);

  return (
    <div
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="coordinator-dialog-backdrop"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="advisor-details-title"
        className="coordinator-dialog"
      >
        <header className="coordinator-dialog__header">
          <h2 id="advisor-details-title">Advisor Details</h2>
          <button type="button" onClick={onClose} aria-label="Close details" className="coordinator-dialog__close">
            &times;
          </button>
        </header>

        <dl className="coordinator-dialog__details">
          <dt>Name</dt>
          <dd>{advisor.user?.fullName || 'Name unavailable'}</dd>
          <dt>Email</dt>
          <dd>{advisor.user?.email || 'Email unavailable'}</dd>
          <dt>Role</dt>
          <dd>Advisor</dd>
          <dt>Status</dt>
          <dd>{active ? 'Active' : 'Inactive'}</dd>
        </dl>

        <h3 className="coordinator-dialog__subtitle">Currently Assigned Students</h3>
        {assignedStudents.length === 0 ? (
          <p className="coordinator-dialog__empty">No students are currently assigned to this advisor.</p>
        ) : (
          <ul className="coordinator-dialog__students">
            {assignedStudents.map((student, index) => (
              <li key={`${student.studentId || student.gucEmail}-${index}`}>
                <strong>{student.fullName || 'Name unavailable'}</strong>
                <span>{student.gucEmail}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function AdvisorsPage() {
  const [advisors, setAdvisors] = useState([]);
  const [registeredStaff, setRegisteredStaff] = useState([]);
  const [students, setStudents] = useState([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedAdvisor, setSelectedAdvisor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState('');
  const { showSuccess } = useToast();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [noticeTone, setNoticeTone] = useState('info');

  useEffect(() => {
    if (!notice) return undefined;
    const timeout = window.setTimeout(() => setNotice(''), 5000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const loadDirectory = useCallback(async () => {
    const [advisorList, studentList, staffList] = await Promise.all([
      coordinatorService.getAdvisors(),
      coordinatorService.getStudents(),
      coordinatorService.getUnlinkedRegisteredStaff(),
    ]);
    setAdvisors(advisorList);
    setStudents(studentList);
    setRegisteredStaff(staffList);
    setError('');
    return advisorList;
  }, []);

  useEffect(() => {
    let cancelled = false;
    let refreshing = false;

    const refreshDirectory = () => {
      if (cancelled || refreshing || document.visibilityState !== 'visible') return;
      refreshing = true;
      loadDirectory()
        .catch((loadError) => {
          if (!cancelled) setError(getErrorMessage(loadError, 'Could not load advisors.'));
        })
        .finally(() => {
          refreshing = false;
          if (!cancelled) setLoading(false);
        });
    };

    refreshDirectory();
    const interval = window.setInterval(refreshDirectory, 10000);
    window.addEventListener('focus', refreshDirectory);
    document.addEventListener('visibilitychange', refreshDirectory);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener('focus', refreshDirectory);
      document.removeEventListener('visibilitychange', refreshDirectory);
    };
  }, [loadDirectory]);

  // Active advisors and available registered staff merged into one directory.
  const staffDirectory = useMemo(() => {
    const seenEmails = new Set();
    const combined = [];

    for (const advisor of advisors) {
      if (!isActiveAdvisor(advisor)) continue;
      const emailKey = advisor.user?.email?.trim().toLocaleLowerCase();
      if (!emailKey || seenEmails.has(emailKey)) continue;
      seenEmails.add(emailKey);
      combined.push({
        _id: advisor._id,
        fullName: advisor.user?.fullName || 'Name unavailable',
        email: advisor.user?.email || 'Email unavailable',
        active: true,
        advisor,
      });
    }

    for (const staff of registeredStaff) {
      const emailKey = staff.email?.trim().toLocaleLowerCase();
      if (!emailKey || seenEmails.has(emailKey)) continue;
      seenEmails.add(emailKey);
      combined.push({
        _id: staff._id,
        fullName: staff.fullName || 'Name unavailable',
        email: staff.email || 'Email unavailable',
        active: false,
        advisor: null,
      });
    }

    for (const advisor of advisors) {
      if (isActiveAdvisor(advisor)) continue;
      const email = advisor.user?.email;
      const emailKey = email?.trim().toLocaleLowerCase();
      if (!emailKey || seenEmails.has(emailKey)) continue;
      seenEmails.add(emailKey);
      combined.push({
        _id: advisor._id,
        fullName: advisor.user?.fullName || 'Name unavailable',
        email: email || 'Email unavailable',
        active: false,
        advisor,
      });
    }

    return combined;
  }, [advisors, registeredStaff]);

  const filteredDirectory = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return staffDirectory.filter((entry) => {
      const matchesSearch = !term
        || entry.fullName?.toLocaleLowerCase().includes(term)
        || entry.email?.toLocaleLowerCase().includes(term);
      const matchesStatus = !statusFilter
        || (statusFilter === 'ACTIVE' ? entry.active : !entry.active);
      return matchesSearch && matchesStatus;
    });
  }, [staffDirectory, query, statusFilter]);

  const clearFilters = () => {
    setQuery('');
    setStatusFilter('');
    setNotice('');
  };

  const handleRemoveAdvisor = async (advisor) => {
    const advisorId = advisor._id;
    setBusyKey(advisorId);
    setError('');
    setNotice('');

    try {
      await coordinatorService.removeAdvisor(advisorId);
      setNotice(`${advisor.user?.fullName || 'Advisor'} was removed.`);
      setNoticeTone('removed');
      try {
        await loadDirectory();
        if (selectedAdvisor?._id === advisorId) {
          setSelectedAdvisor(null);
        }
      } catch (refreshError) {
        setError(`Advisor was removed, but the directory could not refresh: ${getErrorMessage(refreshError, 'refresh failed')}`);
      }
    } catch (actionError) {
      setError(getErrorMessage(actionError, 'Could not remove advisor.'));
    } finally {
      setBusyKey('');
    }
  };

  const addRegisteredStaff = async (entry) => {
    setBusyKey(entry._id);
    setError('');
    setNotice('');
    try {
      await coordinatorService.addAdvisor(entry.email);
      showSuccess(
        entry.advisor
          ? `${entry.fullName || 'Advisor'} was added as an advisor.`
          : `Invitation sent to ${entry.fullName}. They will appear as an advisor after setting up their password.`
      );
      await loadDirectory();
    } catch (addError) {
      setError(
        getErrorMessage(
          addError,
          entry.advisor ? 'Could not add the advisor.' : 'Could not send the advisor invitation.'
        )
      );
    } finally {
      setBusyKey('');
    }
  };

  const columns = [
    {
      key: 'fullName',
      title: 'Name',
      render: (value) => <span className="coordinator-advisors__name">{value}</span>,
    },
    { key: 'email', title: 'Email', render: (value) => value },
    {
      key: 'status',
      title: 'Status',
      render: (_, row) => <StatusIndicator active={row.active} />,
    },
    {
      key: 'actions',
      title: 'Action',
      nowrap: true,
      render: (_, row) => (
        <ActionButton
          active={row.active}
          disabled={busyKey === row._id}
          onClick={() => (row.active ? handleRemoveAdvisor(row.advisor) : addRegisteredStaff(row))}
        />
      ),
    },
  ];

  return (
    <CoordinatorLayout>
      <div className="coordinator-advisors">
        <header className="coordinator-advisors__heading">
          <p className="coordinator-advisors__eyebrow">People</p>
          <h2>Manage Advisors</h2>
        </header>

        {error && <Notice variant="error">{error}</Notice>}
        {notice && (
          <Notice variant={noticeTone === 'removed' ? 'error' : noticeTone === 'added' ? 'success' : 'warning'}>
            {notice}
          </Notice>
        )}

        <section className="coordinator-advisors__filters" aria-label="Advisor filters">
          <div className="coordinator-advisors__filter-field">
            <label htmlFor="advisor-search">Search advisors</label>
            <input
              id="advisor-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search name or email"
            />
          </div>
          <div className="coordinator-advisors__filter-field">
            <span className="coordinator-advisors__filter-label">Status:</span>
            <div className="coordinator-advisors__status-filter" role="group" aria-label="Filter advisors by status">
              {[
                { label: 'All', value: '' },
                { label: 'Active', value: 'ACTIVE' },
                { label: 'Inactive', value: 'INACTIVE' },
              ].map(({ label, value }) => (
                <button
                  key={label}
                  type="button"
                  className={statusFilter === value ? 'is-selected' : ''}
                  aria-pressed={statusFilter === value}
                  onClick={() => setStatusFilter(value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <button type="button" className="coordinator-advisors__clear" onClick={clearFilters}>
            Clear Filters
          </button>
        </section>

        {loading ? (
          <StateBlock>Loading advisors…</StateBlock>
        ) : (
          <Table
            columns={columns}
            data={filteredDirectory}
            keyField="_id"
            className="coordinator-advisors__table"
            onRowClick={(row) => row.advisor && setSelectedAdvisor(row.advisor)}
          />
        )}
      </div>

      <AdvisorDetails
        advisor={selectedAdvisor}
        students={students}
        onClose={() => setSelectedAdvisor(null)}
      />
    </CoordinatorLayout>
  );
}
