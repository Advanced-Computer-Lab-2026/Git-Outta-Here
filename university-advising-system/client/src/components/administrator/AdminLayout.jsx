import React from 'react';
import AppShell from '../layout/AppShell';
import adminShellConfig from '../layout/roles/admin';

export default function AdminLayout({ children }) {
  return <AppShell config={adminShellConfig}>{children}</AppShell>;
}
