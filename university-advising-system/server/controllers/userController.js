// Requirements: 10 — activate/deactivate user accounts

const User = require('../models/User');
const Student = require('../models/Student');
const { successResponse, errorResponse } = require('../utils/response');

// Controller: User account CRUD and role updates
exports.getAll = async (req, res, next) => {
  try {
    const users = await User.find().select('fullName email role status');
    return successResponse(res, users, 'Users fetched successfully');
  } catch (err) {
    next(err);
  }
};

// Req. 10
exports.updateStatus = async (req, res, next) => {
  try {
     if (!req.body.id || !req.body.status) {
      return errorResponse(res, 'Missing required fields: id and status', 400);
    }
    if (!['ACTIVE', 'INACTIVE'].includes(req.body.status)) {
      return errorResponse(res, 'Invalid status value. Must be either ACTIVE or INACTIVE', 400);
    }
    
    const updatedUser = await User.findByIdAndUpdate(req.body.id, { status: req.body.status }, { new: true });
    if (!updatedUser) return errorResponse(res, 'User not found', 404);

    // A student's account status is also stored on the Student record (enrollmentStatus),
    // which the details pages display and login checks. Keep the two in sync so that
    // deactivating shows as Inactive everywhere and reactivating restores login.
    if (updatedUser.role === 'STUDENT') {
      await Student.updateOne({ user: updatedUser._id }, { enrollmentStatus: req.body.status });
    }

    return successResponse(res, updatedUser, 'Status updated successfully');
  } catch (err) {
    next(err);
  }
};
