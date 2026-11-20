// Requirements: 54, 55, 56 — demo data helper

const mongoose = require('mongoose');
const config = require('../../config/env');
const User = require('../../models/User');
const Student = require('../../models/Student');
const Course = require('../../models/Course');
const AcademicRecord = require('../../models/AcademicRecord');
const ProcessedSchedule = require('../../models/ProcessedSchedule');

/**
 * Deterministic transcript seeding aligned with main seed logic:
 * - Completed records for semesters < currentSemester (Winter/Spring), Summer retakes.
 * - No CURRENT records; "Current" is derived from processed schedules at read time.
 * - Legacy transcripts.json fixtures are not used.
 */
async function seed() {
  try {
    await mongoose.connect(config.MONGO_URI);
    await AcademicRecord.deleteMany({});
    const allStudents = await Student.find({}).lean();
    const allCourses = await Course.find({}).lean();
    const passingGrades = ['A', 'A-', 'B+', 'B', 'B-', 'C+'];
    const recordsToInsert = [];

    const eligibleFor = (student, sem) => allCourses.filter((c) => {
      if (c.status !== 'ACTIVE') return false;
      if (!(c.major === 'BOTH' || c.major === student.major)) return false;
      if (student.faculty && c.faculty && c.faculty !== student.faculty) return false;
      const rec = Array.isArray(c.recommendedSemester) && c.recommendedSemester.length ? c.recommendedSemester : (c.recommendedSemesters || []);
      if (!rec.map(Number).includes(Number(sem))) return false;
      const seasons = Array.isArray(c.offeringSeason) ? c.offeringSeason : [];
      if (seasons.length === 1 && seasons[0] === 'Summer') return false;
      const expected = Number(sem) % 2 === 1 ? 'Winter' : 'Spring';
      return seasons.length === 0 || seasons.includes(expected) || (seasons.includes('Winter') && seasons.includes('Spring'));
    }).sort((a, b) => String(a.courseCode).localeCompare(String(b.courseCode)));

    const acadYearFor = (currentSem, sem) => {
      const curIdx = Math.floor((Number(currentSem || 1) - 1) / 2);
      const idx = Math.floor((Number(sem) - 1) / 2);
      const start = 2026 - (curIdx - idx);
      return `${start}-${start + 1}`;
    };

    allStudents.forEach((student) => {
      const currentSem = Number(student.currentSemester || 1);
      const passed = new Set();
      const failedQueue = [];
      const keyOf = (courseId, year, season) => `${courseId}_${year}_${season}`;
      const seen = new Set();

      const email = String(student.email || '').toLowerCase(); // not populated on lean student; best-effort
      // fallback: resolve email via lookup if needed
      let studentEmail = email;
      // helper script runs without populated user in loop; keep generic but allow known IDs? easier: no-op, main seed handles Ali. 
      // For consistency, mirror main logic using a simple rule: known ali by studentId
      if (String(student.studentId) === '64-10001' && sem === 1) studentEmail = 'ahmed.ali@student.guc.edu.eg';
      // (kept simple in helper)

      for (let sem = 1; sem < currentSem; sem++) {
        const year = acadYearFor(currentSem, sem);
        const season = sem % 2 === 1 ? 'WINTER' : 'SPRING';
        const planned = eligibleFor(student, sem).slice(0, 5);
        let forceFailCode = null;
        if (String(student.studentId) === '64-10001' && sem === 1) forceFailCode = 'EDPT 201';
        else if (student.academicStanding === 'PROBATION' && sem === 1 && planned[0]) forceFailCode = planned[0].courseCode;

        planned.forEach((course, idx) => {
          const cKey = keyOf(course._id.toString(), year, season);
          if (seen.has(cKey)) return;
          seen.add(cKey);
          const isFail = forceFailCode && course.courseCode === forceFailCode;
          recordsToInsert.push({
            student: student._id,
            course: course._id,
            semester: sem,
            academicYear: year,
            termSeason: season,
            status: 'COMPLETED',
            grade: isFail ? 'F' : passingGrades[(idx + sem) % passingGrades.length],
          });
          if (isFail) failedQueue.push({ course });
          else passed.add(course._id.toString());
        });

        while (failedQueue.length) {
          const { course } = failedQueue.shift();
          if (passed.has(course._id.toString())) continue;
          if (String(student.studentId) === '64-10001' && course.courseCode === 'EDPT 201') continue;
          const retakeYear = acadYearFor(currentSem, sem);
          const cKey = keyOf(course._id.toString(), retakeYear, 'SUMMER');
          if (seen.has(cKey)) continue;
          seen.add(cKey);
          recordsToInsert.push({
            student: student._id,
            course: course._id,
            semester: sem,
            academicYear: retakeYear,
            termSeason: 'SUMMER',
            status: 'COMPLETED',
            grade: 'C',
          });
          passed.add(course._id.toString());
        }
      }
    });

    if (recordsToInsert.length) await AcademicRecord.insertMany(recordsToInsert);
    console.log(`Seeded ${recordsToInsert.length} deterministic completed academic records for ${allStudents.length} students (no CURRENT records; current derived from processed schedules).`);
  } catch (err) {
    console.error('Transcript seeding failed:', err);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seed();
