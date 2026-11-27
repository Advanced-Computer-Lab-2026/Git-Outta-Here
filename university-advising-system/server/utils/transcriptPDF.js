// Requirements: 56 — transcript PDF

const PDFDocument = require('pdfkit');

const { drawLogo, drawStripe } = require('./pdfLogo');

// A GPA is shown with at least one decimal (4 -> 4.0, 4.00 -> 4.0, 3.7 -> 3.7) and a second decimal when it is not zero (1.92), the same as the client.
function formatGpa(value, empty = 'N/A') {
  if (value === null || value === undefined || value === '') return empty;
  const n = Number(value);
  if (!Number.isFinite(n)) return String(value);
  const text = String(Math.round(n * 100) / 100);
  return text.includes('.') ? text : `${text}.0`;
}

const GRADE_POINTS = {
  'A+': 0.7, A: 1.0, 'A-': 1.3, 'B+': 1.7, B: 2.0, 'B-': 2.3,
  'C+': 2.7, C: 3.0, 'C-': 3.3, 'D+': 3.7, D: 4.0, F: 5.0, FF: 5.0,
};

function calcTotals(courses = []) {
  let attempted = 0;
  let earned = 0;
  let qp = 0;
  let graded = 0;
  courses.forEach((c) => {
    const hrs = Number(c.creditHours) || 0;
    attempted += hrs;
    if (c.grade !== 'F' && c.grade !== 'FF' && c.status === 'COMPLETED') earned += hrs;
    const gp = GRADE_POINTS[c.grade];
    if (gp !== undefined) { qp += gp * hrs; graded += hrs; }
  });
  return {
    attempted,
    earned,
    gpa: graded > 0 ? (qp / graded).toFixed(2) : '0.00',
  };
}

function ensureSpace(doc, needed = 80) {
  if (doc.y + needed > doc.page.height - doc.page.margins.bottom) doc.addPage();
}

function createTranscriptPDF(data, stream) {
  const doc = new PDFDocument({ margin: 40, size: 'A4' });
  doc.pipe(stream);

  const left = doc.page.margins.left;
  const right = doc.page.width - doc.page.margins.right;
  const contentW = right - left;

  // Logo at the top right, title centred
  drawStripe(doc);
  drawLogo(doc, { top: 24 });
  doc.fontSize(18).font('Helvetica-Bold').fillColor('#111827')
    .text('OFFICIAL ACADEMIC TRANSCRIPT', left, doc.y, { align: 'center', width: contentW });
  doc.moveDown(1.2);

  // Student info: 3 fields per row, space after title
  const info = data.studentDetails || {};
  const yearLabel = (data.academicYear || '').replace(/\//g, '-');
  const rows = [
    [
      ['Student Name', info.studentName || 'N/A'],
      ['Student ID', info.studentId || 'N/A'],
      ['Faculty', info.faculty || 'N/A'],
    ],
    [
      ['Major', info.major || 'N/A'],
      ['Advisor', info.advisor || 'Unassigned'],
      ['Academic Year', yearLabel || 'N/A'],
    ],
  ];
  const colW = contentW / 3;
  rows.forEach((cols) => {
    const y = doc.y;
    cols.forEach(([label, value], i) => {
      const x = left + i * colW;
      doc.font('Helvetica').fontSize(8).fillColor('#6b7280').text(label, x, y, { width: colW - 8, align: 'center' });
      doc.font('Helvetica-Bold').fontSize(10).fillColor('#111827').text(String(value), x, y + 11, { width: colW - 8, align: 'center' });
    });
    doc.y = y + 30;
  });
  doc.moveDown(0.6);

  // Summary (no credits attempted)
  const summary = data.summary || {};
  const sumY = doc.y;
  const sumCols = [
    ['Cumulative GPA', formatGpa(info.cumulativeGPA)],
    ['Term/Year GPA', formatGpa(summary.academicYearGPA)],
    ['Credits Earned', summary.totalCreditsEarned ?? 0],
  ];
  sumCols.forEach(([label, value], i) => {
    const x = left + i * colW;
    doc.font('Helvetica').fontSize(8).fillColor('#6b7280').text(label, x, sumY, { width: colW - 8, align: 'center' });
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#111827').text(String(value), x, sumY + 11, { width: colW - 8, align: 'center' });
  });
  doc.y = sumY + 30;
  doc.moveDown(0.8);

  // Slots/terms (page-like tables, no Status column)
  const yearParts = String(yearLabel).split('-');
  const start = yearParts[0] || '';
  const end = yearParts[1] || '';
  const slots = Array.isArray(data.slots) && data.slots.length
    ? data.slots
    : [
        { label: `Winter ${start}`, courses: (data.transcript || {}).winter || [] },
        { label: `Spring ${end} Makeup`, courses: (data.transcript || {}).firstMakeup || [] },
        { label: `Spring ${end}`, courses: (data.transcript || {}).spring || [] },
        { label: `Summer ${end} Round 1`, courses: (data.transcript || {}).summer || [] },
        { label: `Summer ${end} Round 2`, courses: [] },
        { label: `Summer ${end} September Makeup`, courses: (data.transcript || {}).secondMakeup || [] },
      ];

  const tableX = left;
  const widths = [90, 250, 85, 85]; // code, name, credit hours, grade
  const headers = ['Course code', 'Course name', 'Credit hours', 'Grade'];

  slots.forEach((slot) => {
    const courses = slot.courses || [];
    const totals = slot.totals || calcTotals(courses);
    const headerH = 22;
    const rowH = 20;
    const footerH = courses.length ? 22 : 0;
    const bodyRows = Math.max(courses.length, 1);
    const tableH = headerH + bodyRows * rowH + footerH;

    ensureSpace(doc, tableH + 50);
    doc.font('Helvetica-Bold').fontSize(11).fillColor('#111827').text(slot.label, left, doc.y);
    doc.moveDown(0.4);

    let y = doc.y;
    const drawRow = (values, opts = {}) => {
      const { header = false, footer = false } = opts;
      const h = header || footer ? headerH : rowH;
      const bg = header ? '#f7f7f4' : '#ffffff';
      doc.save();
      doc.rect(tableX, y, contentW, h).fill(bg);
      doc.rect(tableX, y, contentW, h).strokeColor('#e8e6e0').lineWidth(0.5).stroke();
      let x = tableX;
      widths.forEach((w, i) => {
        if (i > 0) doc.moveTo(x, y).lineTo(x, y + h).strokeColor('#e8e6e0').stroke();
        const text = values[i] == null ? '' : String(values[i]);
        doc.font(header || footer ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(header ? 9 : 9)
          .fillColor('#374151')
          .text(text, x + 6, y + 6, { width: w - 12, height: h - 8, ellipsis: true });
        x += w;
      });
      doc.restore();
      y += h;
    };

    drawRow(headers, { header: true });
    if (courses.length) {
      courses.forEach((c) => {
        drawRow([
          c.courseCode || '',
          c.courseName || '',
          `${c.creditHours || 0} hrs`,
          c.grade ?? c.status ?? '-',
        ]);
      });
      drawRow(['', '', `${totals.earned ?? totals.totalCreditsEarned ?? 0} hrs`, `GPA: ${formatGpa(totals.gpa, '0.0')}`], { footer: true });
    } else {
      drawRow(['', '', '', '']);
    }

    doc.y = y;
    doc.moveDown(1.1);
  });

  doc.end();
}

module.exports = { createTranscriptPDF };
