import React from 'react';
import AppShell from '../layout/AppShell';
import studentShellConfig from '../layout/roles/student';

export default function StudentLayout({ children }) {
  return <AppShell config={studentShellConfig}>{children}</AppShell>;
}
