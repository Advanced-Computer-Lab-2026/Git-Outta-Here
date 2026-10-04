const SchedulingPreference = require('../models/SchedulingPreference');
const Student = require('../models/Student');
const { successResponse, errorResponse } = require('../utils/responseUtils');

// ==========================================
// Req 57 - Submit or Update Scheduling Preferences
// ==========================================
exports.submitPreferences = async (req, res, next) => {
  try {
    let studentId = req.user ? req.user._id : req.body.studentId;

    // If they sent a string like 'mock-student-123' instead of a real Mongo ObjectId,
    // let's look them up in the Student table to get their real _id
    if (studentId && !studentId.toString().match(/^[0-9a-fA-F]{24}$/)) {
      const studentRecord = await Student.findOne({ studentId: studentId });
      if (studentRecord) {
        studentId = studentRecord.user; // Use the real ObjectId
      } else {
        // Fallback to the first student in the DB for testing purposes
        const fallbackStudent = await Student.findOne({});
        if (fallbackStudent) {
          studentId = fallbackStudent.user;
        } else {
          return errorResponse(res, 'No students found in the database. Please seed the database first.', 404);
        }
      }
    }

    const {
      termId,
      preferredDaysOff,
      avoidedDays,
      preferredTimeSlots,
      avoidedTimeRanges,
      preferredGroups,
      notes,
      priorityOrder
    } = req.body;

    // 1. Search if the student already submitted preferences for this specific term
    // (Using just studentId if termId is missing/dummy)
    let query = { student: studentId };
    if (termId && termId.match(/^[0-9a-fA-F]{24}$/)) query.term = termId;

    let preference = await SchedulingPreference.findOne(query);

    if (preference) {
      // 2. If it exists, UPDATE it
      preference.preferredDaysOff = preferredDaysOff || [];
      preference.avoidedDays = avoidedDays || [];
      preference.preferredTimeSlots = preferredTimeSlots || [];
      preference.avoidedTimeRanges = avoidedTimeRanges || [];
      preference.preferredGroups = preferredGroups || [];
      preference.metadata = {
        priorityOrder: priorityOrder || [],
        notes: notes || ''
      };
      preference.status = 'SUBMITTED';
      
      await preference.save();
      return successResponse(res, preference, 'Scheduling preferences updated successfully!');
      
    } else {
      // 3. If it doesn't exist, CREATE a new one
      preference = new SchedulingPreference({
        student: studentId,
        term: termId,
        status: 'SUBMITTED',
        preferredDaysOff: preferredDaysOff || [],
        avoidedDays: avoidedDays || [],
        preferredTimeSlots: preferredTimeSlots || [],
        avoidedTimeRanges: avoidedTimeRanges || [],
        preferredGroups: preferredGroups || [],
        metadata: {
          priorityOrder: priorityOrder || [],
          notes: notes || ''
        }
      });
      
      await preference.save();
      return successResponse(res, preference, 'Scheduling preferences submitted successfully!', 201);
    }

  } catch (err) {
    next(err); // Pass error to global error handler
  }
};
