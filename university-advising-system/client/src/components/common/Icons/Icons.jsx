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

// Question mark in a circle: help or more information.
export const HelpIcon = ({ size = 18 }) => (
  <svg width={size} height={size} {...base}>
    <circle cx="12" cy="12" r="10" />
    <path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3" />
    <path d="M12 17h.01" />
  </svg>
);

// Five-point star, filled: marks a preferred item.
export const StarIcon = ({ size = 12 }) => (
  <svg width={size} height={size} {...base} fill="currentColor" strokeWidth={1.5}>
    <path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z" />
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

// Funnel (filter) icon: a solid funnel in currentColor, for the Filters button.
export const FilterIcon = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
    <path d="M3.3 4.6A1 1 0 0 1 4.2 3h15.6a1 1 0 0 1 .8 1.6L14.5 12.4V19a1 1 0 0 1-.5.9l-3 1.8a1 1 0 0 1-1.5-.9v-8.4z" />
  </svg>
);

// A plus: add a row to a list (a course to a term).
export const PlusIcon = ({ size = 16 }) => (
  <svg width={size} height={size} {...base}>
    <path d="M12 5v14" />
    <path d="M5 12h14" />
  </svg>
);

// A circular arrow around a clock hand: history (the student's slot change requests).
export const HistoryIcon = ({ size = 18 }) => (
  <svg width={size} height={size} {...base}>
    <path d="M3 12a9 9 0 1 0 3-6.7" />
    <polyline points="3 4 3 9 8 9" />
    <polyline points="12 7 12 12 15 14" />
  </svg>
);

// A circle with three dots: a request that is waiting for an answer.
export const PendingIcon = ({ size = 16 }) => (
  <svg width={size} height={size} {...base}>
    <circle cx="12" cy="12" r="10" />
    <circle cx="8" cy="12" r="1" fill="currentColor" />
    <circle cx="12" cy="12" r="1" fill="currentColor" />
    <circle cx="16" cy="12" r="1" fill="currentColor" />
  </svg>
);

// A light bulb: fill in a suggestion (the same drawing as Suggest Dates in the term form).
export const LightbulbIcon = ({ size = 18 }) => (
  <svg width={size} height={size} {...base}>
    <path d="M9 18h6" />
    <path d="M10 21.5h4" />
    <path d="M12 2.5a6.5 6.5 0 0 0-3.8 11.8c.5.4.8 1 .8 1.7v.5h6v-.5c0-.7.3-1.3.8-1.7A6.5 6.5 0 0 0 12 2.5z" />
  </svg>
);

// Two arrows passing each other: ask for an exam to be swapped to another slot.
export const SwapIcon = ({ size = 16 }) => (
  <svg width={size} height={size} {...base}>
    <path d="M7 4 3 8l4 4" />
    <path d="M3 8h14" />
    <path d="m17 12 4 4-4 4" />
    <path d="M21 16H7" />
  </svg>
);

export const CheckIcon = ({ size = 16 }) => (
  <svg width={size} height={size} {...base}>
    <path d="M20 6 9 17l-5-5" />
  </svg>
);
