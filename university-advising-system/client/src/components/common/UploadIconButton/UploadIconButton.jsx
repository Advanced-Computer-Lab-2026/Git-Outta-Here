import React from 'react';
import { UploadIcon } from '../TransferIcons/TransferIcons';

/**
 * The one upload icon button (no text). The caller decides what the click does; the look and
 * hover are the shared `icon-btn`. Pass `className="filter-bar__icon-btn"` at the end of a filter bar.
 */
export default function UploadIconButton({
  onClick,
  disabled = false,
  title = 'Upload',
  label = 'Upload',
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
      <UploadIcon />
    </button>
  );
}
