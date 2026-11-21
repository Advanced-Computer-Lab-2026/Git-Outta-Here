// Small line icons for the schedule builder. They draw in currentColor, so they follow the button's text
// colour (icon-btn states included).
import React from 'react';

const Svg = ({ children }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {children}
  </svg>
);

export const ArrowRightIcon = () => (
  <Svg><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></Svg>
);

export const ArrowLeftIcon = () => (
  <Svg><path d="M19 12H5" /><path d="m11 6-6 6 6 6" /></Svg>
);

// A document with a plus: "create a draft".
export const NewDraftIcon = () => (
  <Svg>
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
    <path d="M14 3v5h5" />
    <path d="M12 11v6" />
    <path d="M9 14h6" />
  </Svg>
);
