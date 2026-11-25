// Requirements: 94, 102 — payment receipt, deferred-payment confirmation and refund record PDFs

const PDFDocument = require('pdfkit');
const { drawLogo, drawStripe } = require('./pdfLogo');

/**
 * Requirement 94: paid receipt and deferred-payment confirmation PDFs.
 *
 * Same structure as the receipt shown on the website (client/src/components/extraHours/PaymentReceipt.jsx):
 * title, one sentence, a label/value list, then the course lines. Every fact is stated once.
 *  - Paid receipt: transaction reference and payment method.
 *  - Deferred confirmation: installment reference, amount due, related installment and confirmation date.
 *    STRICT INVARIANT: a deferred confirmation is never labelled a receipt, and says so once.
 */

const COLORS = {
  ink: '#171717',
  muted: '#737373',
  line: '#e8e6e0',
};

const PAGE_W = 595.28;
const MARGIN = 48;
const CONTENT_W = PAGE_W - MARGIN * 2;

function formatDateTime(value) {
  const d = value ? new Date(value) : new Date();
  return d.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function money(n) {
  return `EGP ${Number(n || 0).toLocaleString('en-US')}`;
}

function drawHeader(doc, { title, sentence, notice }) {
  drawStripe(doc);
  drawLogo(doc);
  doc.fillColor(COLORS.ink).font('Helvetica-Bold').fontSize(10)
    .text('GERMAN UNIVERSITY IN CAIRO', MARGIN, 40, { characterSpacing: 0.4 });
  doc.fillColor(COLORS.muted).font('Helvetica').fontSize(9)
    .text('Office of Academic Advising and Student Accounts', MARGIN, doc.y + 2);

  doc.fillColor(COLORS.ink).font('Helvetica-Bold').fontSize(24)
    .text(title, MARGIN, doc.y + 28, { width: CONTENT_W });
  doc.fillColor(COLORS.muted).font('Helvetica').fontSize(11.5)
    .text(sentence, MARGIN, doc.y + 4, { width: CONTENT_W });

  if (notice) {
    doc.fillColor(COLORS.ink).font('Helvetica-Bold').fontSize(11.5)
      .text(notice.bold, MARGIN, doc.y + 16, { width: CONTENT_W, continued: true });
    doc.font('Helvetica').text(` ${notice.rest}`);
  }
  doc.y += 18;
}

// Label on the left, value on the right, a hairline between rows (no boxes inside boxes)
function drawRows(doc, rows) {
  let y = doc.y;
  doc.moveTo(MARGIN, y).lineTo(MARGIN + CONTENT_W, y).lineWidth(0.7).strokeColor(COLORS.line).stroke();

  rows.forEach(([label, value]) => {
    doc.font('Helvetica-Bold').fontSize(11);
    const valueWidth = CONTENT_W - 190;
    const valueHeight = doc.heightOfString(String(value), { width: valueWidth, align: 'right' });
    const rowH = Math.max(valueHeight, 14) + 22;

    doc.fillColor(COLORS.muted).font('Helvetica-Bold').fontSize(8.5)
      .text(label.toUpperCase(), MARGIN, y + 13, { width: 170, characterSpacing: 0.5 });
    doc.fillColor(COLORS.ink).font('Helvetica-Bold').fontSize(11)
      .text(String(value), MARGIN + 190, y + 11, { width: valueWidth, align: 'right' });

    y += rowH;
    doc.moveTo(MARGIN, y).lineTo(MARGIN + CONTENT_W, y).lineWidth(0.7).strokeColor(COLORS.line).stroke();
  });
  doc.y = y;
}

// Course lines with hours and price per hour; a subtotal column only when there are several courses
// (with one course the subtotal would just repeat the amount above)
function drawCourses(doc, { termName, lines }) {
  const showSubtotal = lines.length > 1;
  let y = doc.y + 22;

  doc.fillColor(COLORS.ink).font('Helvetica-Bold').fontSize(12).text('Courses and hours', MARGIN, y);
  doc.fillColor(COLORS.muted).font('Helvetica').fontSize(10.5)
    .text(termName, MARGIN, y + 1, { width: CONTENT_W, align: 'right' });
  y = doc.y + 12;

  const colHours = MARGIN + (showSubtotal ? 270 : 330);
  const colRate = MARGIN + (showSubtotal ? 335 : 400);
  const colSub = MARGIN + 420;

  doc.fillColor(COLORS.muted).font('Helvetica-Bold').fontSize(8.5);
  doc.text('COURSE', MARGIN, y, { characterSpacing: 0.5 });
  doc.text('HOURS', colHours, y, { width: 55, align: 'right', characterSpacing: 0.5 });
  doc.text('RATE PER HOUR', colRate, y, { width: showSubtotal ? 80 : CONTENT_W - 400 + 0, align: 'right', characterSpacing: 0.5 });
  if (showSubtotal) doc.text('SUBTOTAL', colSub, y, { width: CONTENT_W - 420, align: 'right', characterSpacing: 0.5 });
  y += 16;
  doc.moveTo(MARGIN, y).lineTo(MARGIN + CONTENT_W, y).lineWidth(0.7).strokeColor(COLORS.line).stroke();

  lines.forEach((l) => {
    const nameWidth = (showSubtotal ? 255 : 315);
    doc.font('Helvetica').fontSize(11);
    const textH = doc.heightOfString(`${l.code} ${l.name}`, { width: nameWidth });
    const rowH = Math.max(textH, 14) + 20;

    doc.fillColor(COLORS.ink).font('Helvetica-Bold').fontSize(11)
      .text(l.code, MARGIN, y + 10, { width: nameWidth, continued: true });
    doc.font('Helvetica').text(` ${l.name}`);

    doc.fillColor(COLORS.ink).font('Helvetica').fontSize(11);
    doc.text(String(l.hours), colHours, y + 10, { width: 55, align: 'right' });
    doc.text(money(l.rate), colRate, y + 10, { width: showSubtotal ? 80 : CONTENT_W - 400, align: 'right' });
    if (showSubtotal) {
      doc.font('Helvetica-Bold').text(money(l.subtotal), colSub, y + 10, { width: CONTENT_W - 420, align: 'right' });
    }

    y += rowH;
    doc.moveTo(MARGIN, y).lineTo(MARGIN + CONTENT_W, y).lineWidth(0.7).strokeColor(COLORS.line).stroke();
  });
  doc.y = y;
}

function drawFooter(doc) {
  // The footer sits inside the bottom margin; drop the margin so PDFKit doesn't open a second page for it
  doc.page.margins.bottom = 0;
  doc.fillColor(COLORS.muted).font('Helvetica').fontSize(8.5)
    .text('Computer-generated by the University Advising System. No signature required.',
      MARGIN, 790, { width: CONTENT_W, align: 'center' });
}

// Course lines: hours and price per hour come from the itemized cost when present
function buildLines(data) {
  const subtotals = (data.itemizedCost && data.itemizedCost.subtotals) || [];
  const courses = data.courses || [];

  if (subtotals.length > 0) {
    return subtotals.map((item) => {
      const matched = courses.find((c) => c.courseCode === item.courseCode) || {};
      const hours = Number(item.creditHours || matched.creditHours || 0);
      const rate = Number(item.pricePerHour || (matched.isRepeated ? 1000 : 800));
      return {
        code: item.courseCode,
        name: matched.courseName || item.courseName || '',
        hours,
        rate,
        subtotal: Number(item.subtotal || hours * rate)
      };
    });
  }
  return courses.map((c) => {
    const hours = Number(c.creditHours || 0);
    const rate = c.isRepeated ? 1000 : 800;
    return { code: c.courseCode, name: c.courseName || '', hours, rate, subtotal: hours * rate };
  });
}

function studentLine(student) {
  const parts = [student.studentName || 'N/A', student.studentId, student.major].filter(Boolean);
  return parts.join(' · ');
}

/** Paid receipt */
function createReceiptPDF(data, stream) {
  const doc = new PDFDocument({ margin: MARGIN, size: 'A4' });
  doc.pipe(stream);

  const student = data.student || {};
  const payment = data.payment || {};
  const termName = data.term || 'Winter 2026';
  const amount = Number((data.itemizedCost && data.itemizedCost.totalCost) || payment.amount || 0);

  // "Wallet", or "Card ending 4242": the method and the last four digits only, never the brand or full number.
  let method = 'Wallet';
  if (payment.paymentMethod === 'GATEWAY') {
    method = payment.cardLast4 ? `Card ending ${payment.cardLast4}` : 'Card';
  }

  drawHeader(doc, {
    title: 'Payment receipt',
    sentence: 'Confirms settlement of your approved extra credit hours.'
  });

  drawRows(doc, [
    ['Transaction reference', payment.transactionReference || 'N/A'],
    ['Amount paid', money(amount)],
    ['Payment method', method],
    ['Date', formatDateTime(payment.paidAt)],
    ['Student', studentLine(student)]
  ]);

  drawCourses(doc, { termName, lines: buildLines(data) });
  drawFooter(doc);
  doc.end();
}

/** Deferred-payment confirmation. Never labelled a receipt. */
function createDeferredConfirmationPDF(data, stream) {
  const doc = new PDFDocument({ margin: MARGIN, size: 'A4' });
  doc.pipe(stream);

  const student = data.student || {};
  const deferred = data.deferredCharge || {};
  const termName = data.term || 'Winter 2026';
  const amountDue = Number(deferred.amount || (data.itemizedCost && data.itemizedCost.totalCost) || 0);

  drawHeader(doc, {
    title: 'Deferred-payment confirmation',
    sentence: 'Confirms the deferral of your extra-hours fee.',
    notice: {
      bold: 'This is not a paid receipt.',
      rest: 'Payment is due with your next university installment.'
    }
  });

  drawRows(doc, [
    ['Installment reference', deferred.installmentReference || 'N/A'],
    ['Amount due', money(amountDue)],
    ['Related installment', deferred.relatedInstallment || 'Next University Installment'],
    ['Confirmation date', formatDateTime(deferred.confirmedAt)],
    ['Student', studentLine(student)]
  ]);

  drawCourses(doc, { termName, lines: buildLines(data) });
  drawFooter(doc);
  doc.end();
}

/** Refund record: a paid extra-hours fee returned from the university to the student's wallet (Req. 102). */
function createRefundRecordPDF(data, stream) {
  const doc = new PDFDocument({ margin: MARGIN, size: 'A4' });
  doc.pipe(stream);

  const student = data.student || {};
  const refund = data.refund || {};
  const termName = data.term || 'Winter 2026';

  drawHeader(doc, {
    title: 'Refund record',
    sentence: 'This amount was returned to your wallet.'
  });

  drawRows(doc, [
    ['Reference', refund.reference || 'N/A'],
    ['Amount refunded', money(refund.amount)],
    ['Refunded to', refund.refundedTo || 'Wallet'],
    ['Date', formatDateTime(refund.refundedAt)],
    ['Student', studentLine(student)]
  ]);

  drawCourses(doc, { termName, lines: buildLines(data) });
  drawFooter(doc);
  doc.end();
}

module.exports = {
  createReceiptPDF,
  createDeferredConfirmationPDF,
  createRefundRecordPDF
};
