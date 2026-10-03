const SchedulingPreference = require('../models/SchedulingPreference');
const { successResponse } = require('../utils/responseUtils');

// ==========================================
// Req 57 - Submit or Update Scheduling Preferences
// ==========================================
exports.submitPreferences = async (req, res, next) => {
  try {
    // In Sprint 1, if auth is not fully hooked up on the frontend, 
    // we allow passing the studentId in the body for testing purposes.
    const studentId = req.user ? req.user._id : req.body.studentId;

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
    let preference = await SchedulingPreference.findOne({ student: studentId, term: termId });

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
