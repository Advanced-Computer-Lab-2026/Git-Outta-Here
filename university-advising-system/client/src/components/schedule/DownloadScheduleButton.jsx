import React from 'react';

/**
 * "Download as PDF" icon for a schedule card: opens the browser's print dialog, where the card
 * is the only thing printed (see the print rules in adminSchedule.css). Shown at the top right of the card.
 */
export default function DownloadScheduleButton() {
  return (
    <div className="weekly-schedule__card-tools no-print">
      <button
        type="button"
        className="icon-btn"
        onClick={() => window.print()}
        title="Download as PDF"
        aria-label="Download schedule as PDF"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3v12" />
          <path d="M7 11l5 5 5-5" />
          <path d="M5 21h14" />
        </svg>
      </button>
    </div>
  );
}
