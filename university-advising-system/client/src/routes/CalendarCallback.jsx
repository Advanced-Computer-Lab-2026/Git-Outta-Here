// Requirements: 116, 153 — where Google returns after consent

import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

// Google has one registered return address, so it forwards each role to its own Calendar Sync page.
export default function CalendarCallback() {
  const { user } = useAuth();
  const { search } = useLocation();
  const role = String(user?.role || '').toLowerCase();
  if (!['student', 'advisor', 'coordinator'].includes(role)) return <Navigate to="/login" replace />;
  return <Navigate to={`/${role}/calendar${search}`} replace />;
}
