const { successResponse, errorResponse } = require('../utils/responseUtils');
const Wallet = require('../models/Wallet');
const WalletTransaction = require('../models/WalletTransaction');
const Student = require('../models/Student');

// Controller: Student wallet balance and transaction ledger

// ==========================================
// CREATE WALLET (For testing or initialization)
// ==========================================
exports.create = async (req, res, next) => {
  try {
    const { student, balance } = req.body;

    if (!student) {
      return errorResponse(res, 'Student User ID is required', 400);
    }

    // Check if wallet already exists
    const existing = await Wallet.findOne({ student });
    if (existing) {
      return errorResponse(res, 'Wallet already exists for this user', 400);
    }

    const wallet = await Wallet.create({
      student,
      balance: balance || 0,
      status: 'ACTIVE'
    });

    return successResponse(res, wallet, 'Wallet created successfully', 201);
  } catch (err) {
    next(err);
  }
};

// ==========================================
// GET WALLET BY USER ID (Directly via User ID)
// ==========================================
exports.getWalletByUserId = async (req, res, next) => {
  try {
    const { userId } = req.params;
    
    const wallet = await Wallet.findOne({ student: userId });
    if (!wallet) {
      return successResponse(res, { balance: 0, transactions: [] }, 'Wallet not created yet');
    }

    const transactions = await WalletTransaction.find({ wallet: wallet._id }).sort({ createdAt: -1 });

    return successResponse(res, { balance: wallet.balance, transactions }, 'Wallet fetched successfully');
  } catch (err) {
    next(err);
  }
};

// ==========================================
// GET WALLET HISTORY (Via Student String ID e.g., '64-10002')
// ==========================================
exports.getWalletHistory = async (req, res, next) => {
  try {
    const studentId = req.params.studentId || 'mock-student-id';

    // A student may only view their own wallet (Req. 89)
    if (req.user.role === 'STUDENT') {
      const own = await Student.findOne({ user: req.user.id });
      if (!own || own.studentId !== studentId) {
        return errorResponse(res, 'Forbidden: You can only view your own wallet', 403);
      }
    }

    // 1. Find the student in the DB by their string ID (e.g., '64-10002')
    const student = await Student.findOne({ studentId: studentId });
    if (!student) {
      return successResponse(res, { balance: 0, transactions: [] }, 'Student not found - returning empty wallet');
    }

    // 2. Find their wallet (linked via the User ObjectId)
    const wallet = await Wallet.findOne({ student: student.user });
    if (!wallet) {
      return successResponse(res, { balance: 0, transactions: [] }, 'Wallet not created yet');
    }

    // 3. Find transactions linked to this wallet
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

// ==========================================
// DUMMY STUBS (Kept to prevent server crashes if other files call them)
// ==========================================
exports.getAll = async (req, res, next) => {
  try {
    const wallets = await Wallet.find().populate('student', 'fullName email');
    return successResponse(res, wallets, 'Fetched all wallets');
  } catch (err) {
    next(err);
  }
};

exports.getById = async (req, res, next) => {
  try {
    const wallet = await Wallet.findById(req.params.id);
    if (!wallet) return errorResponse(res, 'Wallet not found', 404);
    return successResponse(res, wallet, 'Fetched wallet');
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