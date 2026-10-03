const PDFDocument = require('pdfkit');

function createTranscriptPDF(data, stream) {
  const doc = new PDFDocument({ margin: 40 });
  doc.pipe(stream);

  // Header Section
  doc
    .fontSize(20)
    .font('Helvetica-Bold')
    .text('OFFICIAL ACADEMIC TRANSCRIPT', { align: 'center' });
  doc.moveDown(0.5);

  // Student Info Block
  doc.fontSize(10).font('Helvetica');
  doc.text(`Student Name: ${data.studentDetails.studentName}`);
  doc.text(`Student ID:   ${data.studentDetails.studentId}`);
  doc.text(`Faculty:      ${data.studentDetails.faculty}`);
  doc.text(`Major:        ${data.studentDetails.major}`);
  doc.text(`Advisor:      ${data.studentDetails.advisor}`);
  doc.text(`Academic Year:${data.academicYear}`);
  doc.moveDown(0.5);

  // Summary Metrics Block
  doc
    .font('Helvetica-Bold')
    .text(`Cumulative GPA:    ${data.studentDetails.cumulativeGPA}`);
  doc.text(`Term/Year GPA:     ${data.summary.academicYearGPA}`);
  doc.text(`Credits Attempted: ${data.summary.totalCreditsAttempted}`);
  doc.text(`Credits Earned:    ${data.summary.totalCreditsEarned}`);
  doc.moveDown(1);

  // Divider Line
  doc.moveTo(40, doc.y).lineTo(570, doc.y).stroke('#000000');
  doc.moveDown(1);

  // Render Term Sections
  const termLabels = {
    winter: 'WINTER TERM',
    spring: 'SPRING TERM',
    summer: 'SUMMER TERM',
    firstMakeup: 'FIRST MAKEUP TERM',
    secondMakeup: 'SECOND MAKEUP TERM',
  };

  Object.keys(termLabels).forEach((termKey) => {
    const courses = data.transcript[termKey];
    if (courses && courses.length > 0) {
      doc.fontSize(12).font('Helvetica-Bold').text(termLabels[termKey]);
      doc.moveDown(0.3);

      // Table Headers
      const startX = 40;
      let currentY = doc.y;
      doc.fontSize(9).font('Helvetica-Bold');
      doc.text('Course Code', startX, currentY, { width: 90 });
      doc.text('Course Name', startX + 90, currentY, { width: 250 });
      doc.text('Credits', startX + 340, currentY, { width: 60 });
      doc.text('Grade', startX + 410, currentY, { width: 60 });
      doc.text('Status', startX + 470, currentY, { width: 60 });

      doc.moveDown(0.3);
      currentY = doc.y;
      doc
        .moveTo(startX, currentY)
        .lineTo(570, currentY)
        .stroke('#CCCCCC');
      doc.moveDown(0.3);

      // Table Rows
      doc.font('Helvetica');
      courses.forEach((c) => {
        currentY = doc.y;
        doc.text(c.courseCode, startX, currentY, { width: 90 });
        doc.text(c.courseName, startX + 90, currentY, { width: 250 });
        doc.text(String(c.creditHours), startX + 340, currentY, { width: 60 });
        doc.text(c.grade || 'N/A', startX + 410, currentY, { width: 60 });
        doc.text(c.status, startX + 470, currentY, { width: 60 });
        doc.moveDown(0.4);
      });

      doc.moveDown(0.8);
    }
  });

  doc.end();
}

module.exports = { createTranscriptPDF };