// Requirements: 57 — scheduling preferences

const SchedulingPreference = require('../models/SchedulingPreference');
const Student = require('../models/Student');
const AcademicTerm = require('../models/AcademicTerm');
const { successResponse, errorResponse } = require('../utils/response');

// Req 57 - Submit or Update Scheduling Preferences
exports.submitPreferences = async (req, res, next) => {
  try {
    // Req. 57 — only an advising student submits preferences, for their own profile.
    const studentRecord = await Student.findOne({ user: req.user.id });
    if (!studentRecord) {
      return errorResponse(res, 'Student profile not found', 404);
    }
    if (studentRecord.studentType !== 'ADVISING') {
      return errorResponse(res, 'Only advising students can submit scheduling preferences', 403);
    }
    const studentId = studentRecord._id;

    // Req. 57 — preferences are closed from the advising deadline of the term onwards.
    const { termId: requestedTermId } = req.body;
    let term = null;
    if (requestedTermId && /^[0-9a-fA-F]{24}$/.test(requestedTermId)) {
      term = await AcademicTerm.findById(requestedTermId).lean();
    }
    if (!term) {
      const terms = await AcademicTerm.find().lean();
      const now = new Date();
      term = terms.find((t) => t.termStart && t.termEnd && now >= new Date(t.termStart) && now <= new Date(t.termEnd))
        || terms.find((t) => t.status === 'ACTIVE')
        || null;
    }
    if (term && term.advisingDeadline && new Date() >= new Date(term.advisingDeadline)) {
      return errorResponse(res, 'The advising deadline has passed. Preferences can no longer be changed.', 400);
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

// Req 57 - Get My Scheduling Preferences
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
