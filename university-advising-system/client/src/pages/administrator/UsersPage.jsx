import React, { useCallback, useEffect, useState } from 'react';
import { userService } from '../../services/userService';
import Table from '../../components/common/Table/Table';
import './adminUsers.css';

export default function UsersPage() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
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

  useEffect(() => {
    if (!successMessage) return undefined;
    const timeoutId = window.setTimeout(() => setSuccessMessage(''), 10000);
    return () => window.clearTimeout(timeoutId);
  }, [successMessage]);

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
    setSuccessMessage('');
    try {
      await userService.updateUserStatus(user._id, newStatus);
      setUsers((currentUsers) =>
        currentUsers.map((currentUser) =>
          currentUser._id === user._id ? { ...currentUser, status: newStatus } : currentUser
        )
      );
      setSuccessMessage(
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
      render: (_, user) => (
        user.status === 'ACTIVE' ? (
          <button
            type="button"
            className="admin-users__action admin-users__action--danger"
            onClick={() => {
              setActionError('');
              setSuccessMessage('');
              setUserToDeactivate(user);
            }}
            disabled={Boolean(updatingUserId)}
          >
            Deactivate
          </button>
        ) : (
          <button
            type="button"
            className="admin-users__action admin-users__action--secondary"
            onClick={() => updateStatus(user, 'ACTIVE')}
            disabled={Boolean(updatingUserId)}
          >
            {updatingUserId === user._id ? 'Updating…' : 'Activate'}
          </button>
        )
      ),
    },
  ];

  return (
    <div className="admin-users">
      <header className="admin-users__heading">
        <p>People</p>
        <h2>User Accounts</h2>
      </header>

      {actionError && !userToDeactivate && (
        <div className="admin-users__notice is-error" role="alert">
          {actionError}
        </div>
      )}
      {successMessage && (
        <div className="admin-users__notice is-success" role="status">
          {successMessage}
        </div>
      )}
      <section className="admin-users__filters" aria-label="User account filters">
        <div className="admin-users__filter-field admin-users__filter-search">
          <label htmlFor="user-account-search">Search users</label>
          <input
            id="user-account-search"
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search by name or email"
          />
        </div>
        <div className="admin-users__filter-field">
          <label htmlFor="user-role-filter">Role:</label>
          <select
            id="user-role-filter"
            value={roleFilter}
            onChange={(event) => setRoleFilter(event.target.value)}
          >
            <option value="">All Roles</option>
            {roles.map((role) => (
              <option key={role} value={role}>{formatRole(role)}</option>
            ))}
          </select>
        </div>
        <div className="admin-users__filter-field">
          <span className="admin-users__filter-label">Status:</span>
          <div className="admin-users__status-filter" role="group" aria-label="Filter users by status">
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
        <button type="button" className="admin-users__clear" onClick={clearFilters}>
          Clear Filters
        </button>
      </section>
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
