import React from 'react';
import AppShell from '../layout/AppShell';
import coordinatorShellConfig from '../layout/roles/coordinator';

export default function CoordinatorLayout({ children }) {
  return <AppShell config={coordinatorShellConfig}>{children}</AppShell>;
}
