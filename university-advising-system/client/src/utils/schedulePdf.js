import { GRID_DAYS, GRID_SLOTS } from '../components/schedule/ScheduleGrid';
import { formatRoom } from './formatUtils';
import logoUrl from '../assets/images/guc.png';

/**
 * Builds the weekly schedule as a PDF and saves it straight away (no print preview).
 * Same structure as ScheduleGrid: a header with the card title ("Group 3 · Winter 2026"), then
 * a "Day \ Slot" table with the five time slots; a day without classes is one "Free" cell.
 * jsPDF is loaded on demand so it is not part of the main bundle.
 */

const COLORS = {
  ink: [30, 27, 19],
  body: [75, 71, 57],
  muted: [124, 119, 103],
  border: [205, 198, 180],
  band: [247, 246, 241],
  booked: [252, 249, 236],
  free: [251, 245, 217],
  freeText: [106, 96, 45],
  head: [98, 97, 92],
  slotMuted: [115, 115, 115],
  gridLine: [240, 239, 235],
  headLine: [232, 230, 224],
};

// The website shows a slot's type and room with the first letter of every word capital (CSS capitalize).
const capitalizeWords = (text) => String(text || '').replace(/(^|\s)(\S)/g, (_, space, ch) => `${space}${ch.toUpperCase()}`);

/** The university logo as a data URL for jsPDF; null if it cannot be loaded (the PDF is then made without it). */
async function loadLogo() {
  try {
    const blob = await (await fetch(logoUrl)).blob();
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

const norm = (code) => String(code || '').replace(/\s+/g, '').toUpperCase();

export async function downloadSchedulePdf({ title, slots = [], courseNames, fileName = 'weekly-schedule.pdf' }) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const margin = 10;
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const lookup = courseNames instanceof Map ? courseNames : null;

  // Black / red / gold stripe across the top of the page, left to right.
  [[23, 23, 23], [185, 28, 28], [226, 190, 66]].forEach((rgb, i) => {
    doc.setFillColor(...rgb);
    doc.rect((pageW / 3) * i, 0, pageW / 3, 2.2, 'F');
  });

  // Header: the card title with the university logo at the right, and a rule under it.
  const logo = await loadLogo();
  if (logo) doc.addImage(logo, 'PNG', pageW - margin - 15, margin - 1, 15, 13.2);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(...COLORS.ink);
  doc.text(title || 'Weekly schedule', margin, margin + 8);
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.3);
  doc.line(margin, margin + 12, pageW - margin, margin + 12);

  // Table geometry.
  const top = margin + 18;
  const dayW = 28;
  const colW = (pageW - margin * 2 - dayW) / GRID_SLOTS.length;
  const headH = 9;
  const pad = 2;
  const lineH = 3.6;

  // Measure wrapped text at the size it is drawn at.
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);

  // Lines of text of every booked cell, so each row can be as tall as its content needs.
  const cellLines = (day, period) =>
    (slots || [])
      .filter((s) => s.day === day && s.startTime === period.start && s.endTime === period.end)
      .map((s) => {
        const name = s.courseName || lookup?.get(norm(s.courseCode)) || '';
        // Same order and look as the website: bold code, course name, type, room (type and room capitalised, muted).
        const lines = [{ text: s.courseCode || '—', bold: true, color: COLORS.ink }];
        if (name) doc.splitTextToSize(name, colW - pad * 2).forEach((t) => lines.push({ text: t, color: COLORS.body }));
        if (s.componentType) lines.push({ text: capitalizeWords(s.componentType), color: COLORS.slotMuted });
        const room = formatRoom(s.room);
        if (room) lines.push({ text: capitalizeWords(room), color: COLORS.slotMuted });
        return lines;
      });

  const rows = GRID_DAYS.map((day) => {
    const hasSlots = (slots || []).some((s) => s.day === day);
    const cells = hasSlots ? GRID_SLOTS.map((p) => cellLines(day, p)) : null;
    const maxLines = cells ? Math.max(1, ...cells.map((c) => c.reduce((n, l) => n + l.length, 0))) : 1;
    return { day, cells, height: Math.max(14, maxLines * lineH + pad * 2) };
  });
  // Shrink the rows if the content is taller than the page.
  const avail = pageH - margin - top - headH;
  const total = rows.reduce((n, r) => n + r.height, 0);
  const scale = total > avail ? avail / total : 1;

  // Header band: small uppercase labels, the times centred, with the website's light grid lines.
  const tableW = dayW + colW * GRID_SLOTS.length;
  doc.setFillColor(...COLORS.band);
  doc.rect(margin, top, tableW, headH, 'F');
  doc.setDrawColor(...COLORS.headLine);
  doc.setLineWidth(0.2);
  doc.line(margin, top + headH, margin + tableW, top + headH);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLORS.head);
  doc.text('DAY \\ SLOT', margin + pad + 1, top + 5.6, { charSpace: 0.2 });
  GRID_SLOTS.forEach((p, i) => {
    const x = margin + dayW + colW * i;
    doc.line(x, top, x, top + headH);
    doc.text(`${p.start} – ${p.end}`, x + colW / 2, top + 5.6, { align: 'center', charSpace: 0.2 });
  });

  let y = top + headH;
  rows.forEach((row, rowIndex) => {
    const h = row.height * scale;
    const lastRow = rowIndex === rows.length - 1;
    doc.setDrawColor(...COLORS.gridLine);
    doc.setLineWidth(0.2);

    // The day name: uppercase, on the header band, in the middle of the row.
    doc.setFillColor(...COLORS.band);
    doc.rect(margin, y, dayW, h, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...COLORS.head);
    doc.text(row.day.toUpperCase(), margin + pad + 1, y + h / 2 + 1, { charSpace: 0.2 });
    doc.line(margin + dayW, y, margin + dayW, y + h);

    if (!row.cells) {
      // A day without classes is one "Free" cell, centred.
      doc.setFillColor(...COLORS.free);
      doc.rect(margin + dayW, y, colW * GRID_SLOTS.length, h, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(...COLORS.freeText);
      doc.text('Free', margin + dayW + (colW * GRID_SLOTS.length) / 2, y + h / 2 + 1.2, { align: 'center' });
    } else {
      row.cells.forEach((slotsInCell, i) => {
        const x = margin + dayW + colW * i;
        if (slotsInCell.length) {
          doc.setFillColor(...COLORS.booked);
          doc.rect(x, y, colW, h, 'F');
        }
        if (i < GRID_SLOTS.length - 1) doc.line(x + colW, y, x + colW, y + h);
        // The content of the cell is centred vertically, left aligned like the website.
        const lineCount = slotsInCell.reduce((n, lines) => n + lines.length, 0);
        let ty = y + (h - lineCount * lineH * scale) / 2 + 2.6;
        slotsInCell.forEach((lines) => {
          lines.forEach((line) => {
            doc.setFont('helvetica', line.bold ? 'bold' : 'normal');
            doc.setFontSize(8);
            doc.setTextColor(...line.color);
            doc.text(line.text, x + pad + 1, ty);
            ty += lineH * scale;
          });
        });
      });
    }
    if (!lastRow) doc.line(margin, y + h, margin + tableW, y + h);
    y += h;
  });

  // The rounded outline of the website's table.
  doc.setDrawColor(...COLORS.headLine);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, top, tableW, y - top, 1.5, 1.5, 'S');

  doc.save(fileName);
}

/** File name for a schedule PDF: "Schedule_Group-3_Winter-2026.pdf". */
export function schedulePdfFileName(title) {
  const safe = String(title || 'weekly-schedule').replace(/[^\w]+/g, '-').replace(/^-+|-+$/g, '');
  return `Schedule_${safe}.pdf`;
}
