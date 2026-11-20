import React, { useCallback, useEffect, useState } from 'react';
import { userService } from '../../services/userService';
import Table from '../../components/common/Table/Table';
import { useToast } from '../../context/ToastContext';
import './adminUsers.css';

export default function UsersPage() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const { showSuccess } = useToast();
  const [actionError, setActionError] = useState('');
  const [userToDeactivate, setUserToDeactivate] = useState(null);
  const [updatingUserId, setUpdatingUserId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await userService.getAllUsers();
      setUsers(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Error loading users:', err);
      setLoadError(err.response?.data?.message || 'Could not load user accounts. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const roles = [...new Set(users.map((user) => user.role).filter(Boolean))]
    .sort((first, second) => first.localeCompare(second));
  const normalizedSearch = searchQuery.trim().toLowerCase();
  const formatRole = (role) => role
    .toLowerCase()
    .replace(/\b\w/g, (character) => character.toUpperCase());
  const filteredUsers = users.filter((user) => {
    const matchesSearch = !normalizedSearch
      || (user.fullName || '').toLowerCase().startsWith(normalizedSearch)
      || (user.email || '').toLowerCase().startsWith(normalizedSearch);
    const matchesRole = !roleFilter || user.role === roleFilter;
    const matchesStatus = !statusFilter || user.status === statusFilter;
    return matchesSearch && matchesRole && matchesStatus;
  });

  const clearFilters = () => {
    setSearchQuery('');
    setRoleFilter('');
    setStatusFilter('');
  };

  const updateStatus = async (user, newStatus) => {
    setUpdatingUserId(user._id);
    setActionError('');
    try {
      await userService.updateUserStatus(user._id, newStatus);
      setUsers((currentUsers) =>
        currentUsers.map((currentUser) =>
          currentUser._id === user._id ? { ...currentUser, status: newStatus } : currentUser
        )
      );
      showSuccess(
        `${user.fullName || 'User'}'s account has been ${newStatus === 'ACTIVE' ? 'activated' : 'deactivated'} successfully.`
      );
      setUserToDeactivate(null);
    } catch (err) {
      console.error('Error updating user status:', err);
      setActionError(err.response?.data?.message || 'Could not update this user account. Please try again.');
    } finally {
      setUpdatingUserId('');
    }
  };

  const columns = [
    {
      key: 'fullName',
      title: 'Name',
      render: (value) => <span className="admin-users__name">{value || '—'}</span>,
    },
    { key: 'email', title: 'Email', render: (value) => value || '—' },
    {
      key: 'role',
      title: 'Role',
      render: (value) => (
        <span className="admin-users__role">{value ? formatRole(value) : '—'}</span>
      ),
    },
    {
      key: 'status',
      title: 'Status',
      render: (value) => (
        <span className={`admin-users__status${value === 'ACTIVE' ? ' is-active' : ' is-inactive'}`}>
          <span aria-hidden="true" />
          {value === 'ACTIVE' ? 'Active' : 'Inactive'}
        </span>
      ),
    },
    {
      key: 'actions',
      title: 'Action',
      nowrap: true,
      render: (_, user) => {
        const isActive = user.status === 'ACTIVE';
        return (
          <button
            type="button"
            role="switch"
            aria-checked={isActive}
            aria-label={`${isActive ? 'Deactivate' : 'Activate'} ${user.fullName || 'account'}`}
            title={isActive ? 'Deactivate account' : 'Activate account'}
            className={`admin-users__toggle${isActive ? ' is-on' : ''}`}
            disabled={Boolean(updatingUserId)}
            onClick={() => {
              if (isActive) {
                setActionError('');
                setUserToDeactivate(user);
              } else {
                updateStatus(user, 'ACTIVE');
              }
            }}
          >
            <span className="admin-users__toggle-knob" aria-hidden="true" />
          </button>
        );
      },
    },
  ];

  return (
    <div className="admin-users">

      {actionError && !userToDeactivate && (
        <div className="admin-users__notice is-error" role="alert">
          {actionError}
        </div>
      )}
      <section className="admin-users__filters filter-bar" aria-label="User account filters">
        <div className="filter-bar__field filter-bar__field--grow">
          <label htmlFor="user-account-search">Search users</label>
          <input
            id="user-account-search"
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search ID, name, or email"
          />
        </div>
        <div className="filter-bar__field filter-bar__field--fixed">
          <label htmlFor="user-role-filter">Role:</label>
          <select
            id="user-role-filter"
            value={roleFilter}
            onChange={(event) => setRoleFilter(event.target.value)}
          >
            <option value="">All</option>
            {roles.map((role) => (
              <option key={role} value={role}>{formatRole(role)}</option>
            ))}
          </select>
        </div>
        <div className="filter-bar__field filter-bar__field--fixed">
          <label htmlFor="user-status-filter">Status:</label>
          <select
            id="user-status-filter"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="">All</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>
        </div>
      </section>

      {(searchQuery.trim() || roleFilter || statusFilter) && (
        <div className="active-filters">
          {searchQuery.trim() && (
            <span className="active-filters__chip">
              Search: {searchQuery.trim()}
              <button type="button" aria-label="Remove search" onClick={() => setSearchQuery('')}>
                ×
              </button>
            </span>
          )}
          {roleFilter && (
            <span className="active-filters__chip">
              Role: {formatRole(roleFilter)}
              <button type="button" aria-label={`Remove role filter ${formatRole(roleFilter)}`} onClick={() => setRoleFilter('')}>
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
      {loadError ? (
        <div className="admin-users__load-error" role="alert">
          <p>{loadError}</p>
          <button type="button" className="admin-users__action" onClick={loadUsers}>Try Again</button>
        </div>
      ) : loading ? (
        <div className="admin-users__loading">Loading user accounts…</div>
      ) : (
        <Table
          columns={columns}
          data={filteredUsers}
          keyField="_id"
          className="admin-users__table"
        />
      )}

      {userToDeactivate && (
        <div
          className="admin-users__dialog-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !updatingUserId) setUserToDeactivate(null);
          }}
        >
          <section
            className="admin-users__dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="deactivate-user-title"
            aria-describedby="deactivate-user-description"
          >
            <div className="admin-users__dialog-icon" aria-hidden="true">!</div>
            <p className="admin-users__dialog-eyebrow">Account Access</p>
            <h2 id="deactivate-user-title">Deactivate this account?</h2>
            <p id="deactivate-user-description">
              {userToDeactivate.fullName || userToDeactivate.email} will no longer be able to access the scheduling system.
              You can reactivate the account later.
            </p>
            {actionError && <p className="admin-users__dialog-error" role="alert">{actionError}</p>}
            <div className="admin-users__dialog-actions">
              <button
                type="button"
                className="admin-users__cancel"
                onClick={() => setUserToDeactivate(null)}
                disabled={Boolean(updatingUserId)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-users__confirm"
                onClick={() => updateStatus(userToDeactivate, 'INACTIVE')}
                disabled={Boolean(updatingUserId)}
              >
                {updatingUserId === userToDeactivate._id ? 'Deactivating…' : 'Deactivate Account'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
