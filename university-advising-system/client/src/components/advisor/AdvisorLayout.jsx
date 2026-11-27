import React from 'react';
import AppShell from '../layout/AppShell';
import advisorShellConfig from '../layout/roles/advisor';

export default function AdvisorLayout({ children }) {
  return <AppShell config={advisorShellConfig}>{children}</AppShell>;
}
