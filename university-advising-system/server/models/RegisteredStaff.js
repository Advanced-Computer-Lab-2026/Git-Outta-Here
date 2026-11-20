// Requirements: 11 — registered staff registry

const mongoose = require('mongoose');

const RegisteredStaffSchema = new mongoose.Schema({

    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    setupInvitationTokenHash: { type: String, select: false },
    setupInvitationExpiresAt: { type: Date, select: false },

}, { timestamps: true });

module.exports = mongoose.model('RegisteredStaff', RegisteredStaffSchema);