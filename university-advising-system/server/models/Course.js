// Requirements: 18–21 — course catalogue

const mongoose = require('mongoose');
//will help later on for populating my part semesters 9-10
const CourseSchema = new mongoose.Schema({
  courseCode:          { type: String, required: true, unique: true, trim: true }, // "CSEN 901"
  courseName:          { type: String, required: true, trim: true },
  creditHours:         { type: Number, required: true, min: 1, max: 8, validate: Number.isInteger },
  courseType:          { type: String, enum: ['core','elective','huma'], required: true },
  faculty:             { type: String, default: 'MET' },
  major:               { type: String, enum: ['CS','DMET','BOTH'], default: 'BOTH' },
  recommendedSemester:{type: [Number], validate: {
    validator: (semesters) =>
      !semesters || semesters.every((semester) => Number.isInteger(semester) && semester >= 1 && semester <= 10),
    message: "Semesters must be whole numbers between 1 and 10",
  },
},
  recommendedSemesters:{type: [Number]},
  offeringSeason:      { type: [String], enum: ['Winter','Spring','Summer'] },
  prerequisites:       { type: [String], default: [], validate: [(values) => values.length <= 3, 'No more than three prerequisites may be selected.'] },
  lectureHours:        { type: Number, default: 0, min: 0 },
  tutorialHours:       { type: Number, default: 0, min: 0 },
  labHours:            { type: Number, default: 0, min: 0 },
  status:              { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' },
}, { timestamps: true });

CourseSchema.pre('validate', function validateCourseConstraints(next) {
  if ((!this.recommendedSemester || this.recommendedSemester.length === 0) && Array.isArray(this.recommendedSemesters) && this.recommendedSemesters.length > 0) {
    this.recommendedSemester = this.recommendedSemesters;
  }
  if ((!this.recommendedSemesters || this.recommendedSemesters.length === 0) && Array.isArray(this.recommendedSemester) && this.recommendedSemester.length > 0) {
    this.recommendedSemesters = this.recommendedSemester;
  }

  const totalContactHours = this.lectureHours + this.tutorialHours + this.labHours;
  if (totalContactHours > this.creditHours) {
    this.invalidate('lectureHours', 'Lecture, tutorial, and lab hours cannot exceed credit hours in total.');
  }

  const seasons = this.offeringSeason || [];
  const allowedParity = seasons.includes('Winter') && !seasons.includes('Spring')
    ? 1
    : seasons.includes('Spring') && !seasons.includes('Winter')
      ? 0
      : null;
  const invalidSemester = (this.recommendedSemester || []).some((semester) =>
    allowedParity !== null && semester % 2 !== allowedParity
  );
  if (invalidSemester) {
    this.invalidate(
      'recommendedSemester',
      'Winter courses can only use odd semesters, and Spring courses can only use even semesters.'
    );
  }
  if (seasons.length === 1 && seasons[0] === 'Summer' && (this.recommendedSemester || []).length > 0) {
    this.invalidate('recommendedSemester', 'Summer courses do not require a semester number.');
  }
  next();
});

module.exports = mongoose.model('Course', CourseSchema);