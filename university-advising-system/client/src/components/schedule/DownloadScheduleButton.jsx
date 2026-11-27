import React, { useState } from 'react';
import DownloadIconButton from '../common/DownloadIconButton/DownloadIconButton';
import { useToast } from '../../context/ToastContext';
import { downloadSchedulePdf, schedulePdfFileName } from '../../utils/schedulePdf';
import useCourseNames from '../../hooks/useCourseNames';

/**
 * "Download as PDF" icon for a schedule card, shown at the top right of the card. It builds the PDF
 * from the schedule (title as the header, then the weekly grid) and saves it at once, with no print preview.
 */
export default function DownloadScheduleButton({ title, slots, courseNames, extra = null }) {
  const [busy, setBusy] = useState(false);
  const { showError } = useToast();
  // The PDF shows the course name under the code like the on-screen grid; without a lookup it uses the catalogue.
  const catalogue = useCourseNames(!(courseNames instanceof Map));

  const handleDownload = async () => {
    setBusy(true);
    try {
      const names = courseNames instanceof Map ? new Map([...catalogue, ...courseNames]) : catalogue;
      await downloadSchedulePdf({ title, slots, courseNames: names, fileName: schedulePdfFileName(title) });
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
