import React, { useState } from 'react';
import DownloadIconButton from '../common/DownloadIconButton/DownloadIconButton';
import { useToast } from '../../context/ToastContext';
import { downloadSchedulePdf, schedulePdfFileName } from '../../utils/schedulePdf';

/**
 * "Download as PDF" icon for a schedule card, shown at the top right of the card. It builds the PDF
 * from the schedule (title as the header, then the weekly grid) and saves it at once, with no print preview.
 */
export default function DownloadScheduleButton({ title, slots, courseNames, extra = null }) {
  const [busy, setBusy] = useState(false);
  const { showError } = useToast();

  const handleDownload = async () => {
    setBusy(true);
    try {
      await downloadSchedulePdf({ title, slots, courseNames, fileName: schedulePdfFileName(title) });
    } catch (err) {
      showError('The schedule PDF could not be created. Try again in a moment.', 'Download failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="weekly-schedule__card-tools no-print">
      {extra}
      <DownloadIconButton onClick={handleDownload} disabled={busy} label="Download schedule as PDF" />
    </div>
  );
}
