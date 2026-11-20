// Requirements: 56 — transcript PDF

const PDFDocument = require('pdfkit');

function createTranscriptPDF(data, stream) {
  const doc = new PDFDocument({ margin: 50 });
  doc.pipe(stream);

  doc.fontSize(20).text('Official Academic Transcript', { align: 'center' });
  doc.moveDown();
  doc.fontSize(12).text(`Student Name: ${data.name || 'N/A'}`);
  doc.text(`Student ID: ${data.studentId || 'N/A'}`);
  doc.text(`Major: ${data.major || 'Computer Science'}`);
  doc.moveDown();

  doc.text(`Cumulative GPA: ${data.gpa || '4.00'}`);
  doc.text(`Total Credits Earned: ${data.creditsEarned || '0'}`);
  doc.end();
}

module.exports = { createTranscriptPDF };
