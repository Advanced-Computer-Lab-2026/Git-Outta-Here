// Requirements: 14, 62–82 — an Advisor may only edit the schedule draft of a student assigned to them

const mongoose = require('mongoose');
const Student = require('../models/Student');
const Advisor = require('../models/Advisor');

// Coordinators pass. For an Advisor, :studentIdentifier (Mongo id or student ID) must belong to a student whose
// current advisor is them, so a previous advisor loses access once the student is reassigned (Req. 14).
// An unknown student is left to the controller, which answers 404.
module.exports = async (req, res, next) => {
  try {
    if (req.user?.role !== 'ADVISOR') return next();
    const identifier = req.params.studentIdentifier;
    const query = mongoose.Types.ObjectId.isValid(identifier)
      ? { $or: [{ _id: identifier }, { studentId: identifier }] }
      : { studentId: identifier };
    const student = await Student.findOne(query).select('advisor').lean();
    if (!student) return next();
    const advisor = await Advisor.findOne({ user: req.user.id }).select('_id').lean();
    if (!advisor || !student.advisor || String(student.advisor) !== String(advisor._id)) {
      return res.status(403).json({ success: false, message: 'This student is not assigned to you', errors: null });
    }
    return next();
  } catch (err) {
    return next(err);
  }
};
