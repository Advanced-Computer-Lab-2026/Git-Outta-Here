import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Dropdown from '../../components/common/Dropdown/Dropdown';
import { useNavigate } from 'react-router-dom';
import coordinatorService from '../../services/coordinatorService';
import Table from '../../components/common/Table/Table';
import MessageSlot from '../../components/common/Toast/MessageSlot';
import ConfirmDialog from '../../components/common/ConfirmDialog/ConfirmDialog';
import CoordinatorLayout from '../../components/coordinator/CoordinatorLayout';
import { useToast } from '../../context/ToastContext';
// Same page design as the administrator Users page: filter bar, status text, switch in the Action column.
import '../administrator/adminUsers.css';
import './coordinatorPages.css';
import { useSessionState } from '../../hooks/useSessionState';

import RouteLoadingGate from '../../components/common/LoadingScreen/RouteLoadingGate';
const gate = (element, wrapperClass = 'admin-users') => (
  <RouteLoadingGate wrapperClass={wrapperClass}>{element}</RouteLoadingGate>
);

function getErrorMessage(error, fallback) {
  return error.response?.data?.message || error.message || fallback;
}

function isActiveAdvisor(advisor) {
  return advisor.status === 'ACTIVE'
    && advisor.user?.status === 'ACTIVE'
    && Boolean(advisor.user?.registeredStaff);
}

// The administrator deactivated this account on the Users page: the user is INACTIVE but the
// coordinator never removed the advisor. The coordinator cannot add them back from here
// (only the administrator can reactivate the account), so the row is hidden.
// Advisors the coordinator removed (status REMOVED) stay listed so they can be added again.
function isDeactivatedAccount(advisor) {
  return advisor.user?.status === 'INACTIVE' && advisor.status !== 'REMOVED';
}

export default function AdvisorsPage() {
  const [advisors, setAdvisors] = useState([]);
  const [registeredStaff, setRegisteredStaff] = useState([]);
    const [query, setQuery] = useSessionState('coordinator:advisors:search', '');
  const [statusFilter, setStatusFilter] = useSessionState('coordinator:advisors:status', '');
    const [advisorToRemove, setAdvisorToRemove] = useState(null);
  const [removeError, setRemoveError] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busyKey, setBusyKey] = useState('');
  const { showSuccess, showError } = useToast();
  const navigate = useNavigate();

  const loadDirectory = useCallback(async () => {
    const [advisorList, staffList] = await Promise.all([
      coordinatorService.getAdvisors(),
      coordinatorService.getUnlinkedRegisteredStaff(),
    ]);
    setAdvisors(advisorList);
    setRegisteredStaff(staffList);
    setLoadError('');
    return advisorList;
  }, []);

  useEffect(() => {
    let cancelled = false;
    let refreshing = false;

    const refreshDirectory = () => {
      if (cancelled || refreshing || document.visibilityState !== 'visible') return;
      refreshing = true;
      loadDirectory()
        .catch((error) => {
          if (!cancelled) setLoadError(getErrorMessage(error, 'Could not load advisors. Please try again.'));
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
      if (isActiveAdvisor(advisor) || isDeactivatedAccount(advisor)) continue;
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
  };

  const handleRemoveAdvisor = async (advisor) => {
    const advisorId = advisor._id;
    setBusyKey(advisorId);
    setRemoveError('');

    try {
      await coordinatorService.removeAdvisor(advisorId);
    } catch (actionError) {
      setRemoveError(getErrorMessage(actionError, 'Could not remove this advisor. Please try again.'));
      setBusyKey('');
      return;
    }

    setAdvisorToRemove(null);
    showSuccess(
      `${advisor.user?.fullName || 'The advisor'} can no longer sign in and their students have no advisor until you reassign them. Their previous schedule actions are kept in the activity history.`,
      'Advisor removed'
    );
    try {
      await loadDirectory();
    } catch (refreshError) {
      showError(`The advisor was removed, but the list could not refresh: ${getErrorMessage(refreshError, 'refresh failed')}`);
    }
    setBusyKey('');
  };

  const addRegisteredStaff = async (entry) => {
    setBusyKey(entry._id);
    try {
      await coordinatorService.addAdvisor(entry.email);
      // An advisor who is added again simply shows as active in the list, so only a new invitation is announced.
      if (!entry.advisor) {
        showSuccess(
          `An invitation was sent to ${entry.email}. ${entry.fullName} appears as an active advisor after setting a password.`,
          'Invitation sent'
        );
      }
      await loadDirectory();
    } catch (addError) {
      showError(
        getErrorMessage(
          addError,
          entry.advisor ? 'Could not add the advisor. Please try again.' : 'Could not send the advisor invitation. Please try again.'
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
      render: (value) => <span className="admin-users__name">{value}</span>,
    },
    { key: 'email', title: 'Email', render: (value) => value },
    {
      key: 'status',
      title: 'Status',
      render: (_, row) => (
        <span className={`admin-users__status${row.active ? ' is-active' : ' is-inactive'}`}>
          <span aria-hidden="true" />
          {row.active ? 'Active' : 'Inactive'}
        </span>
      ),
    },
    {
      key: 'actions',
      title: 'Action',
      nowrap: true,
      render: (_, row) => (
        <button
          type="button"
          role="switch"
          aria-checked={row.active}
          aria-label={`${row.active ? 'Remove' : 'Add'} ${row.fullName} as an advisor`}
          title={row.active ? 'Remove advisor' : 'Add advisor'}
          className={`admin-users__toggle${row.active ? ' is-on' : ''}`}
          disabled={Boolean(busyKey)}
          onClick={(event) => {
            event.stopPropagation();
            if (row.active) {
              setRemoveError('');
              setAdvisorToRemove(row.advisor);
            } else {
              addRegisteredStaff(row);
            }
          }}
        >
          <span className="admin-users__toggle-knob" aria-hidden="true" />
        </button>
      ),
    },
  ];

  return (
    <CoordinatorLayout>
      {gate(<div className="admin-users">
        <section className="admin-users__filters filter-bar" aria-label="Advisor filters">
          <div className="filter-bar__field filter-bar__field--grow">
            <label htmlFor="advisor-search">Search advisors</label>
            <input
              id="advisor-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search name or email"
            />
          </div>
          <div className="filter-bar__field filter-bar__field--fixed">
            <label htmlFor="advisor-status-filter">Status:</label>
            <Dropdown
              id="advisor-status-filter"
              ariaLabel="Status"
              options={[{ value: '', label: 'All' }, { value: 'ACTIVE', label: 'Active' }, { value: 'INACTIVE', label: 'Inactive' }]}
              value={statusFilter}
              onChange={setStatusFilter}
            />
          </div>
        </section>

        {(query.trim() || statusFilter) && (
          <div className="active-filters">
            {query.trim() && (
              <span className="active-filters__chip">
                Search: {query.trim()}
                <button type="button" aria-label="Remove search" onClick={() => setQuery('')}>
                  ×
                </button>
              </span>
            )}
            {statusFilter && (
              <span className="active-filters__chip">
                Status: {statusFilter === 'ACTIVE' ? 'Active' : 'Inactive'}
                <button type="button" aria-label="Remove status filter" onClick={() => setStatusFilter('')}>
                  ×
                </button>
              </span>
            )}
            <button type="button" className="active-filters__clear" onClick={clearFilters}>
              Clear All
            </button>
          </div>
        )}

        <MessageSlot inline />
        {loadError && !advisors.length ? (
          <div className="admin-users__load-error" role="alert">
            <p>{loadError}</p>
            <button type="button" className="admin-users__action" onClick={() => { setLoading(true); loadDirectory().catch((error) => setLoadError(getErrorMessage(error, 'Could not load advisors. Please try again.'))).finally(() => setLoading(false)); }}>
              Try Again
            </button>
          </div>
        ) : loading ? (
          <div className="admin-users__loading">Loading advisors…</div>
        ) : (
          <Table
            columns={columns}
            data={filteredDirectory}
            keyField="_id"
            className="admin-users__table"
            emptyMessage="No advisors match these filters."
            onRowClick={(row) => row.advisor && navigate(`/coordinator/advisors/${row.advisor._id}`)}
          />
        )}
      </div>)}

      {advisorToRemove && (
        <ConfirmDialog
          idPrefix="remove-advisor"
          eyebrow="Advisor Access"
          title="Remove this advisor?"
          description={`${advisorToRemove.user?.fullName || 'This advisor'} will no longer be able to sign in, and their assigned students will have no advisor until you reassign them. Their previous schedule actions stay in the activity history.`}
          tone="danger"
          confirmLabel={busyKey === advisorToRemove._id ? 'Removing…' : 'Remove Advisor'}
          error={removeError}
          busy={Boolean(busyKey)}
          onCancel={() => setAdvisorToRemove(null)}
          onConfirm={() => handleRemoveAdvisor(advisorToRemove)}
        />
      )}
    </CoordinatorLayout>
  );
}
