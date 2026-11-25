// Requirements: 94, 102 — payment receipt, deferred-payment confirmation and refund record PDFs

const PDFDocument = require('pdfkit');
const { drawLogo, drawStripe } = require('./pdfLogo');

/**
 * Requirement 94: paid receipt and deferred-payment confirmation PDFs.
 *
 * Same layout as the receipt shown on the website (client/src/components/extraHours/PaymentReceipt.jsx):
 * title and issuer with the university logo, the student on the left with the reference and date on the right,
 * a table of the course lines (No., Description, Hours, Rate, Total), then a note on the left and the settlement,
 * term and a dark Total bar on the right. The coloured stripe stays at the top.
 *  - Paid receipt: transaction reference and payment method.
 *  - Deferred confirmation: installment reference, amount due, settlement and confirmation date.
 *    STRICT INVARIANT: a deferred confirmation is never labelled a receipt, and says so once.
 *  - Refund record (Req 102): reference, refund date, "Refunded to: Wallet" and the amount refunded.
 */

const COLORS = {
  ink: '#171717',
  body: '#4b4739',
  muted: '#7c7767',
  line: '#e8e6e0',
  band: '#f7f6f1',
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

function hairline(doc, y) {
  doc.moveTo(MARGIN, y).lineTo(MARGIN + CONTENT_W, y).lineWidth(0.7).strokeColor(COLORS.line).stroke();
}

// Title and issuer on the left (the logo is drawn at the right by drawLogo)
function drawHeader(doc, title) {
  drawStripe(doc);
  drawLogo(doc);
  doc.fillColor(COLORS.ink).font('Helvetica-Bold').fontSize(22).text(title, MARGIN, 44, { width: CONTENT_W - 70 });
  doc.fillColor(COLORS.muted).font('Helvetica').fontSize(10).text('German University in Cairo', MARGIN, doc.y + 3);
  return Math.max(doc.y, 30 + 40) + 22;
}

// The student on the left, the reference and the date on the right
function drawMeta(doc, y, { student, referenceLabel, reference, dateLabel, date }) {
  const rightX = MARGIN + 250;
  const rightW = CONTENT_W - 250;

  doc.fillColor(COLORS.ink).font('Helvetica-Bold').fontSize(10).text('Student', MARGIN, y);
  // The reference sits on the line of the name, and the date on the line of the ID and major
  const nameY = doc.y + 4;
  doc.fillColor(COLORS.body).font('Helvetica').fontSize(11).text(student.studentName || 'N/A', MARGIN, nameY, { width: 230 });
  const subY = doc.y + 2;
  const sub = [student.studentId, student.major].filter(Boolean).join(' · ');
  if (sub) doc.fillColor(COLORS.muted).fontSize(10).text(sub, MARGIN, subY, { width: 230 });
  const leftEnd = doc.y;

  const rows = [[referenceLabel, reference, nameY], [dateLabel, date, subY]];
  let rightEnd = y;
  rows.forEach(([label, value, ry]) => {
    doc.fillColor(COLORS.ink).font('Helvetica-Bold').fontSize(9.5).text(label, rightX, ry + 1, { width: 110 });
    doc.fillColor(COLORS.body).font('Helvetica').fontSize(9.5).text(String(value), rightX + 110, ry + 1, { width: rightW - 110, align: 'right' });
    rightEnd = Math.max(rightEnd, doc.y);
  });
  return Math.max(leftEnd, rightEnd) + 18;
}

// Course lines like a receipt: a header band, then one row per course
function drawLines(doc, y, { lines, termName }) {
  const cNo = MARGIN + 10;
  const cDesc = MARGIN + 46;
  const wDesc = 228;
  const cHours = MARGIN + 280;
  const cRate = MARGIN + 336;
  const cTotal = MARGIN + 410;
  const right = MARGIN + CONTENT_W - 10;

  doc.rect(MARGIN, y, CONTENT_W, 26).fill(COLORS.band);
  doc.fillColor(COLORS.muted).font('Helvetica-Bold').fontSize(8);
  doc.text('NO.', cNo, y + 9, { width: 30, characterSpacing: 0.4 });
  doc.text('DESCRIPTION', cDesc, y + 9, { width: wDesc, characterSpacing: 0.4 });
  doc.text('HOURS', cHours, y + 9, { width: 44, align: 'right', characterSpacing: 0.4 });
  doc.text('RATE', cRate, y + 9, { width: 60, align: 'right', characterSpacing: 0.4 });
  doc.text('TOTAL', cTotal, y + 9, { width: right - cTotal, align: 'right', characterSpacing: 0.4 });
  y += 26;
  hairline(doc, y);

  if (!lines.length) {
    doc.fillColor(COLORS.body).font('Helvetica').fontSize(10.5).text(termName, cNo, y + 11, { width: CONTENT_W - 20 });
    y += 34;
    hairline(doc, y);
  }

  lines.forEach((l, index) => {
    const description = [l.code, l.name].filter(Boolean).join(' · ');
    doc.font('Helvetica').fontSize(10.5);
    const rowH = Math.max(doc.heightOfString(description, { width: wDesc }), 13) + 22;
    doc.fillColor(COLORS.ink).font('Helvetica-Bold').text(String(index + 1), cNo, y + 11, { width: 30 });
    doc.fillColor(COLORS.ink).font('Helvetica').text(description, cDesc, y + 11, { width: wDesc });
    doc.text(String(l.hours), cHours, y + 11, { width: 44, align: 'right' });
    doc.text(money(l.rate), cRate, y + 11, { width: 60, align: 'right' });
    doc.font('Helvetica-Bold').text(money(l.subtotal), cTotal, y + 11, { width: right - cTotal, align: 'right' });
    y += rowH;
    hairline(doc, y);
  });
  return y + 20;
}

// A note on the left; the settlement, the term and a dark Total bar on the right
function drawFoot(doc, y, { note, notice, settlementLabel, settlementValue, termName, totalLabel, amount }) {
  doc.fillColor(COLORS.ink).font('Helvetica-Bold').fontSize(10).text('Note', MARGIN, y);
  doc.fillColor(COLORS.body).font('Helvetica').fontSize(10.5).text(note, MARGIN, doc.y + 4, { width: 220 });
  if (notice) {
    doc.fillColor(COLORS.ink).font('Helvetica-Bold').fontSize(10.5).text(notice.bold, MARGIN, doc.y + 6, { width: 220, continued: true });
    doc.font('Helvetica').text(` ${notice.rest}`);
  }
  const leftEnd = doc.y;

  const rightX = MARGIN + CONTENT_W - 250;
  let ry = y;
  [[settlementLabel, settlementValue], ['Term', termName]].forEach(([label, value]) => {
    doc.fillColor(COLORS.ink).font('Helvetica-Bold').fontSize(9.5).text(label, rightX, ry, { width: 90 });
    doc.fillColor(COLORS.body).font('Helvetica').fontSize(9.5).text(String(value), rightX + 90, ry, { width: 160, align: 'right' });
    ry = Math.max(doc.y, ry + 13) + 6;
  });
  ry += 4;
  doc.roundedRect(rightX, ry, 250, 32, 4).fill(COLORS.ink);
  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(10.5).text(totalLabel, rightX + 14, ry + 11, { width: 110 });
  doc.fontSize(11.5).text(money(amount), rightX + 110, ry + 10, { width: 126, align: 'right' });
  return Math.max(leftEnd, ry + 32) + 26;
}

function drawThanks(doc, y, text) {
  doc.fillColor(COLORS.muted).font('Helvetica').fontSize(9.5).text(text, MARGIN, y, { width: CONTENT_W, align: 'center' });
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

  let y = drawHeader(doc, 'Payment receipt');
  y = drawMeta(doc, y, {
    student,
    referenceLabel: 'Transaction reference',
    reference: payment.transactionReference || 'N/A',
    dateLabel: 'Date',
    date: formatDateTime(payment.paidAt)
  });
  y = drawLines(doc, y, { lines: buildLines(data), termName });
  y = drawFoot(doc, y, {
    note: 'Confirms settlement of your approved extra credit hours.',
    settlementLabel: 'Payment method',
    settlementValue: method,
    termName,
    totalLabel: 'Amount paid',
    amount
  });
  drawThanks(doc, y, 'Thank you for your payment.');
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

  let y = drawHeader(doc, 'Deferred-payment confirmation');
  y = drawMeta(doc, y, {
    student,
    referenceLabel: 'Installment reference',
    reference: deferred.installmentReference || 'N/A',
    dateLabel: 'Confirmation date',
    date: formatDateTime(deferred.confirmedAt)
  });
  y = drawLines(doc, y, { lines: buildLines(data), termName });
  y = drawFoot(doc, y, {
    note: 'Confirms the deferral of your extra-hours fee.',
    notice: {
      bold: 'This is not a paid receipt.',
      rest: 'Payment is due with your next university installment.'
    },
    settlementLabel: 'Settlement',
    settlementValue: deferred.relatedInstallment || 'Next University Installment',
    termName,
    totalLabel: 'Amount due',
    amount: amountDue
  });
  drawThanks(doc, y, 'Thank you for confirming your payment choice.');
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

  let y = drawHeader(doc, 'Refund record');
  y = drawMeta(doc, y, {
    student,
    referenceLabel: 'Reference',
    reference: refund.reference || 'N/A',
    dateLabel: 'Date',
    date: formatDateTime(refund.refundedAt)
  });
  y = drawLines(doc, y, { lines: buildLines(data), termName });
  drawFoot(doc, y, {
    note: 'This amount was returned to your wallet.',
    settlementLabel: 'Refunded to',
    settlementValue: refund.refundedTo || 'Wallet',
    termName,
    totalLabel: 'Amount refunded',
    amount: refund.amount
  });
  drawFooter(doc);
  doc.end();
}

module.exports = {
  createReceiptPDF,
  createDeferredConfirmationPDF,
  createRefundRecordPDF
};
