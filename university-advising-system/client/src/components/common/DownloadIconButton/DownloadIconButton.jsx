import React from 'react';
import { DownloadIcon } from '../TransferIcons/TransferIcons';

/**
 * The one "Download as PDF" icon button (no text). Used at the top right of a card: the weekly
 * schedule, the profile calendar and the academic records page. The caller decides what the click
 * does; the look and hover are the shared `icon-btn`.
 */
export default function DownloadIconButton({
  onClick,
  disabled = false,
  title = 'Download as PDF',
  label = 'Download as PDF',
  className = '',
}) {
  return (
    <button
      type="button"
      className={`icon-btn${className ? ` ${className}` : ''}`}
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={label}
    >
      <DownloadIcon />
    </button>
  );
}
