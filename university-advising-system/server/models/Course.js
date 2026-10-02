const mongoose = require('mongoose');
//will help later on for populating my part semesters 9-10
const CourseSchema = new mongoose.Schema({
  courseCode:          { type: String, required: true, unique: true }, // "CSEN 901"
  courseName:          { type: String, required: true },
  creditHours:         { type: Number, required: true },
  courseType:          { type: String, enum: ['core','elective','huma'], required: true },
  faculty:             { type: String, default: 'MET' },
  major:               { type: String, enum: ['CS','DMET','BOTH'], default: 'BOTH' },
  recommendedSemesters:{type: [Number],required: true, validate: {
    validator: (semesters) =>
      semesters.every((s) => s >= 1 && s <= 10),
    message: "Semesters must be between 1 and 10",
  },
},
  offeringSeason:      { type: [String], enum: ['Winter','Spring','Summer'] },
  prerequisites:       [String],
  lectureHours:        { type: Number, default: 0 },
  tutorialHours:       { type: Number, default: 0 },
  labHours:            { type: Number, default: 0 },
  status:              { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' },
}, { timestamps: true });

module.exports = mongoose.model('Course', CourseSchema);