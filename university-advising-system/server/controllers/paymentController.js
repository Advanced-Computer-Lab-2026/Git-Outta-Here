// Requirements: 94 — payment receipts

const Payment = require('../models/Payment');
const ExtraHoursRequest = require('../models/ExtraHoursRequest');
const Student = require('../models/Student');
const User = require('../models/User');
const { createReceiptPDF } = require('../utils/receiptPdf');
const { successResponse, errorResponse } = require('../utils/response');

// Controller: Tuition and advising payment processing
exports.getAll = async (req, res, next) => {
  try {
    const payments = await Payment.find().sort({ createdAt: -1 });
    return successResponse(res, payments, 'Fetched successfully');
  } catch (err) {
    next(err);
  }
};

exports.getById = async (req, res, next) => {
  try {
    const payment = await Payment.findById(req.params.id)
      .populate('student')
      .populate('extraHoursRequest');
    if (!payment) return errorResponse(res, 'Payment not found', 404);
    return successResponse(res, payment, 'Fetched record');
  } catch (err) {
    next(err);
  }
};

// Req. 94: Download official payment receipt PDF
exports.downloadReceiptPDF = async (req, res, next) => {
  try {
    const { id } = req.params;
    const payment = await Payment.findOne({
      $or: [{ _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null }, { transactionReference: id }]
    }).populate('student').populate('extraHoursRequest');

    if (!payment) {
      return errorResponse(res, 'Payment record not found', 404);
    }

    // Authorization
    if (req.user.role === 'STUDENT') {
      const studentProfile = await Student.findOne({ user: req.user.id });
      if (!studentProfile || payment.student._id.toString() !== studentProfile._id.toString()) {
        return errorResponse(res, 'Forbidden: You do not own this payment record', 403);
      }
    }

    const student = payment.student;
    const userDoc = await User.findById(student.user).select('fullName email');
    const extraHoursReq = payment.extraHoursRequest || {};

    const pdfData = {
      student: {
        studentName: userDoc ? userDoc.fullName : 'Student',
        studentId: student.studentId || 'N/A',
        email: userDoc ? userDoc.email : '',
        major: student.major || 'Computer Science'
      },
      term: 'Winter 2026',
      requestedCreditHours: extraHoursReq.requestedCreditHours || 4,
      courses: extraHoursReq.courses || [],
      itemizedCost: extraHoursReq.itemizedCost || {
        totalHours: extraHoursReq.requestedCreditHours || 4,
        totalCost: payment.amount
      },
      payment: {
        transactionReference: payment.transactionReference,
        paymentMethod: payment.paymentMethod,
        cardBrand: payment.gatewayMetadata?.cardBrand,
        cardLast4: payment.gatewayMetadata?.cardLast4,
        amount: payment.amount,
        paidAt: payment.paidAt,
        status: payment.status
      }
    };

    const filename = `Payment_Receipt_${payment.transactionReference}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    createReceiptPDF(pdfData, res);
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
