// Requirements: 89 — wallet balance and history

const { successResponse, errorResponse } = require('../utils/response');
const Wallet = require('../models/Wallet');
const WalletTransaction = require('../models/WalletTransaction');
const Student = require('../models/Student');

// Controller: Student wallet balance and transaction ledger

// GET WALLET HISTORY (Via Student String ID e.g., '64-10002')
// Req. 89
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
