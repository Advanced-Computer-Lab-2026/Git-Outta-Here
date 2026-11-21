import React from 'react';

// Shared inline icons: 2px round strokes, currentColor, sized by the caller (16px in rows, 18px in bars).
const base = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
};

export const PenIcon = ({ size = 16 }) => (
  <svg width={size} height={size} {...base}>
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
  </svg>
);

export const TrashIcon = ({ size = 16 }) => (
  <svg width={size} height={size} {...base}>
    <path d="M3 6h18" />
    <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
    <path d="M10 11v6" />
    <path d="M14 11v6" />
  </svg>
);

// File with a plus: create.
export const CreateIcon = ({ size = 18 }) => (
  <svg width={size} height={size} {...base}>
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <path d="M14 2v6h6" />
    <path d="M12 18v-6" />
    <path d="M9 15h6" />
  </svg>
);

// Two overlapping pages with folded corners: duplicate.
export const DuplicateIcon = ({ size = 18 }) => (
  <svg width={size} height={size} {...base}>
    <path d="M4.5 8H10l5 5v7a1 1 0 0 1-1 1H4.5a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
    <path d="M10 8v5h5" />
    <path d="M8 8V4a1 1 0 0 1 1-1h6.5l5 5v7a1 1 0 0 1-1 1H15" />
    <path d="M15.5 3v5h5" />
  </svg>
);
