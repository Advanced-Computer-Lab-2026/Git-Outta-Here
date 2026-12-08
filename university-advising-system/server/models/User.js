// Requirements: 1, 2, 10 — user accounts

const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({

    // Basic identity

    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, select: false },

    // Determines what the user is allowed to do

    role: { type: String, enum: ['STUDENT', 'ADVISOR', 'COORDINATOR', 'ADMINISTRATOR', 'CHEF'], required: true },

    // Account Setup
    setupToken: { type: String, select: false },
    setupTokenExpires: { type: Date, select: false },

    // Whether the account can currently be used

    status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' },

    // Link to the university staff registry

    registeredStaff: { type: mongoose.Schema.Types.ObjectId, ref: 'RegisteredStaff', required: false },

    // Password reset (Req 2.0) — OTP is stored hashed; never fetched by default.
    passwordResetToken: { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },

    // Suggested By AI But I Don't Think We Need It For Now, But We Can Keep It In Case We Want To Add It Later - Salma

    /*

    // Optional account information

    phone: { type: String, trim: true },

    // Useful for account-verification functionality

    isEmailVerified: { type: Boolean, default: false },

    */

  },

  { timestamps: true }

);

module.exports = mongoose.model('User', UserSchema);