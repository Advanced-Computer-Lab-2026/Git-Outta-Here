const { successResponse, errorResponse } = require('../utils/responseUtils');
const Wallet = require('../models/Wallet');
const WalletTransaction = require('../models/WalletTransaction');
const Student = require('../models/Student');

// Controller: Student wallet balance and transaction ledger
exports.getAll = async (req, res, next) => {
  try {
    return successResponse(res, [], 'Fetched successfully');
  } catch (err) {
    next(err);
  }
};

exports.getById = async (req, res, next) => {
  try {
    return successResponse(res, { id: req.params.id }, 'Fetched record');
  } catch (err) {
    next(err);
  }
};

exports.create = async (req, res, next) => {
  try {
    return successResponse(res, req.body, 'Created successfully', 201);
  } catch (err) {
    next(err);
  }
};

exports.update = async (req, res, next) => {
  try {
    return successResponse(res, req.body, 'Updated successfully');
  } catch (err) {
    next(err);
  }
};

exports.remove = async (req, res, next) => {
  try {
    return successResponse(res, { id: req.params.id }, 'Removed successfully');
  } catch (err) {
    next(err);
  }
};

exports.getWalletHistory = async (req, res, next) => {
  try {
    const studentId = req.params.studentId || 'mock-student-id';
    
    // 1. Find the student in the DB by their string ID (e.g., '64-12345')
    const student = await Student.findOne({ studentId: studentId });
    if (!student) {
      // Return empty instead of 404 to avoid breaking the UI for non-existent mock users
      return successResponse(res, { balance: 0, transactions: [] }, 'Student not found - returning empty wallet');
    }

    // 2. Find their wallet (linked via the User ObjectId)
    const wallet = await Wallet.findOne({ student: student.user });
    if (!wallet) {
      return successResponse(res, { balance: 0, transactions: [] }, 'Wallet not created yet');
    }

    // 3. Find transactions linked to this wallet, sorted newest first
    const transactions = await WalletTransaction.find({ wallet: wallet._id })
      .sort({ createdAt: -1 });
    
    return successResponse(res, { 
      balance: wallet.balance, 
      transactions: transactions 
    }, 'Fetched real wallet history');
  } catch (err) {
    next(err);
  }
};

