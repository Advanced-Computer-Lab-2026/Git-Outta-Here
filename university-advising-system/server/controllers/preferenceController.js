const SchedulingPreference = require('../models/SchedulingPreference');
const Student = require('../models/Student');
const { successResponse, errorResponse } = require('../utils/responseUtils');

// ==========================================
// Req 57 - Submit or Update Scheduling Preferences
// ==========================================
exports.submitPreferences = async (req, res, next) => {
  try {
    const userId = req.user ? (req.user._id || req.user.id) : req.body.userId;
    let studentId = req.body.studentId;

    // Look up the actual Student record linked to this User ID
    if (userId && !studentId) {
      const studentRecord = await Student.findOne({ user: userId });
      if (studentRecord) {
        studentId = studentRecord._id; // Use the Student's ObjectId
      }
    }

    // Fallback for testing if still not found
    if (!studentId) {
      const fallbackStudent = await Student.findOne({});
      if (fallbackStudent) {
        studentId = fallbackStudent._id;
      } else {
        return errorResponse(res, 'No students found in the database. Please seed the database first.', 404);
      }
    }

    const {
      termId,
      preferredDaysOff,
      preferredDaysToAttend,
      avoidedDays,
      preferredTimeSlots,
      avoidedTimeRanges,
      preferredGroups,
      priorityOrder,
      notes
    } = req.body;

    // 1. Search if the student already submitted preferences for this specific term
    // (Using just studentId if termId is missing/dummy)
    let query = { student: studentId };
    if (termId && termId.match(/^[0-9a-fA-F]{24}$/)) query.term = termId;

    let preference = await SchedulingPreference.findOne(query);

    if (preference) {
      // 2. If it exists, UPDATE it
      preference.preferredDaysOff = preferredDaysOff || [];
      preference.preferredDaysToAttend = preferredDaysToAttend || [];
      preference.avoidedDays = avoidedDays || [];
      preference.preferredTimeSlots = preferredTimeSlots || [];
      preference.avoidedTimeRanges = avoidedTimeRanges || [];
      preference.preferredGroups = preferredGroups || [];
      preference.priorityOrder = priorityOrder || [];
      preference.notes = notes || '';
      preference.status = 'SUBMITTED';
      
      await preference.save();
      return successResponse(res, preference, 'Scheduling preferences updated successfully!');
      
    } else {
      // 3. If it doesn't exist, CREATE a new one
      preference = new SchedulingPreference({
        student: studentId,
        term: termId && termId !== '000000000000000000000000' ? termId : null,
        status: 'SUBMITTED',
        preferredDaysOff: preferredDaysOff || [],
        preferredDaysToAttend: preferredDaysToAttend || [],
        avoidedDays: avoidedDays || [],
        preferredTimeSlots: preferredTimeSlots || [],
        avoidedTimeRanges: avoidedTimeRanges || [],
        preferredGroups: preferredGroups || [],
        priorityOrder: priorityOrder || [],
        notes: notes || ''
      });
      
      await preference.save();
      return successResponse(res, preference, 'Scheduling preferences submitted successfully!', 201);
    }

  } catch (err) {
    next(err); // Pass error to global error handler
  }
};

// ==========================================
// Req 57 - Get My Scheduling Preferences
// ==========================================
exports.getMyPreferences = async (req, res, next) => {
  try {
    const userId = req.user ? (req.user._id || req.user.id) : null;
    if (!userId) {
      return errorResponse(res, 'Unauthorized', 401);
    }
    
    const studentRecord = await Student.findOne({ user: userId });
    if (!studentRecord) {
      return successResponse(res, null, 'Student profile not found');
    }

    // Find the latest preference for this student
    const preference = await SchedulingPreference.findOne({ student: studentRecord._id }).sort({ createdAt: -1 });
    
    return successResponse(res, preference, 'Preferences fetched successfully');
  } catch (err) {
    next(err);
  }
};
