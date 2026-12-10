import React from 'react';

// Same drawing as client/src/components/common/ExtraHours/ExtraHoursFinancialsView.jsx.
// Duplicated here so the chef portal doesn't evaluate the entire Financials view
// (and its auth/service imports) just to render one SVG.
export function HistoryIcon({ size = 18 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <polyline points="3 4 3 9 8 9" />
      <polyline points="12 7 12 12 15 14" />
    </svg>
  );
}