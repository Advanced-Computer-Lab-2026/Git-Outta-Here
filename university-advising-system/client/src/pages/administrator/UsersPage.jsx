import React, { useState, useEffect } from 'react';
import { userService } from '../../services/userService';
import Table from '../../components/common/Table/Table';

export default function UsersPage() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const data = await userService.getAllUsers();
      setUsers(data);
    } catch (err) {
      console.error('Error loading users:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleToggleStatus = async (id, currentStatus) => {
    const newStatus = currentStatus === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    
    console.log(`Toggling status for user ${id} from ${currentStatus} to ${newStatus}`);
    try {
      await userService.updateUserStatus(id, newStatus);
      // Optimistic update
      setUsers(prev => prev.map(u => u._id === id ? { ...u, status: newStatus } : u));
    } catch (err) {
      console.error('Error updating status:', err);
      alert('Failed to update user status');
    }
  };

  const columns = [
    { key: 'fullName', title: 'Full Name' },
    { key: 'email', title: 'Email' },
    { key: 'role', title: 'Role' },
    {
      key: 'status',
      title: 'Status',
      render: (val, row) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span style={{
            fontSize: '0.85rem',
            color: val === 'ACTIVE' ? '#15803d' : '#b91c1c',
            fontWeight: '600'
          }}>{val}</span>
          <button
            onClick={() => handleToggleStatus(row._id, val)}
            style={{
              padding: '0.2rem 0.5rem',
              fontSize: '0.7rem',
              borderRadius: '4px',
              cursor: 'pointer',
              border: '1px solid #cbd5e1',
              background: '#fff'
            }}
          >
            {val === 'ACTIVE' ? 'Deactivate' : 'Activate'}
          </button>
        </div>
      )
    },
  ];

  return (
    <div style={{ padding: '2rem', maxWidth: '1200px', margin: '0 auto' }}>
      <h2 style={{ color: '#1e3a8a', marginBottom: '1.5rem' }}>User Management</h2>
      {loading ? (
        <div style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>Loading users...</div>
      ) : (
        <Table columns={columns} data={users} keyField="_id" />
      )}
    </div>
  );
}
