import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../hooks/useAuth';
import NotificationBell from '../NotificationBell/NotificationBell';

export default function Navbar() {
  const { user, logout } = useAuth();
  return (
    <header className="navbar" style={{ display: 'flex', justifyContent: 'space-between', padding: '1rem 2rem', background: '#fff', borderBottom: '1px solid #e2e8f0' }}>
      <div className="nav-brand">
        <Link to="/" style={{ fontWeight: 'bold', fontSize: '1.25rem', color: '#1d4ed8' }}>University Advising</Link>
      </div>
      <div className="nav-actions" style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
        <NotificationBell />
        {user ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <span>{user.name} ({user.role})</span>
            <button onClick={logout} style={{ padding: '0.4rem 0.8rem', borderRadius: '4px', border: '1px solid #ccc' }}>Logout</button>
          </div>
        ) : (
          <Link to="/login">Login</Link>
        )}
      </div>
    </header>
  );
}
