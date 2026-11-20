import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../hooks/useAuth';
import NotificationBell from '../NotificationBell/NotificationBell';

import './Navbar.css';
export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    // replace: true prevents the back button from returning to a protected page.
    // This satisfies NFR #3 (navigation must be reversible without the browser back button).
    navigate('/login', { replace: true });
  };
  return (
    <header className="navbar navbar__header-1">
      <div className="nav-brand">
      </div>
      <div className="nav-actions navbar__div-1">
        <NotificationBell/>
        {user ? (
          <div className="navbar__div-2">
            <span>{user.name} ({user.role})</span>
            <button onClick={handleLogout} className="navbar__button-1">Logout</button>
          </div>
        ) : (
          <Link to="/login">Login</Link>
        )}
      </div>
    </header>
  );
}
