import React from 'react';

/**
 * The four file-transfer glyphs, one drawing each, used by every download, upload, export and import control.
 *  - Download / Upload: a bold arrow over a base line (a file leaving or entering the device).
 *  - Export / Import: the arrow over an open box (a tray), for moving data out of or into the app.
 * Colour follows the text colour (currentColor); size defaults to 18px.
 */
function Glyph({ size = 18, className = '', children }) {
  return (
    <svg
      className={className || undefined}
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
      {children}
    </svg>
  );
}

export function DownloadIcon(props) {
  return (
    <Glyph {...props}>
      <path d="M12 3v12" />
      <path d="M7 10l5 5 5-5" />
      <path d="M5 21h14" />
    </Glyph>
  );
}

export function UploadIcon(props) {
  return (
    <Glyph {...props}>
      <path d="M12 17V5" />
      <path d="M7 10l5-5 5 5" />
      <path d="M5 21h14" />
    </Glyph>
  );
}

export function ExportIcon(props) {
  return (
    <Glyph {...props}>
      <path d="M4 14v5a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5" />
      <path d="M12 15V3" />
      <path d="M7 8l5-5 5 5" />
    </Glyph>
  );
}

export function ImportIcon(props) {
  return (
    <Glyph {...props}>
      <path d="M4 14v5a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5" />
      <path d="M12 3v12" />
      <path d="M7 10l5 5 5-5" />
    </Glyph>
  );
}
