const nodemailer = require('nodemailer');
const config = require('../config/env');

class EmailService {
  constructor() {
    // Create a transporter using SMTP settings from environment variables
    this.transporter = nodemailer.createTransport({
      host: process.env.EMAIL_HOST,
      port: process.env.EMAIL_PORT,
      secure: process.env.EMAIL_SECURE === 'true', // true for 465, false for other ports
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });
  }

  async execute(params) {
    const { template, email, name, token } = params;

    let subject = '';
    let body = '';

    switch (template) {
      case 'ADVISOR_INVITATION':
        subject = 'Welcome to the University Advising System';
        body = `Hello ${name},\n\nYou have been added as an Advisor to the university advising system. Please set up your password to get started.\n\nYour activation token is: ${token}\n\nYou can set your password at: ${config.CLIENT_URL}/setup-password`;
        break;
      case 'ADVISOR_REACTIVATED':
        subject = 'Your Advisor Account has been Reactivated';
        body = `Hello ${name},\n\nYour account as an Advisor has been reactivated. You can now log in using your existing credentials.`;
        break;
      case 'ADVISOR_REMOVED':
        subject = 'Advisor Access Removed';
        body = `Hello ${name},\n\nYou are no longer listed as an active Advisor in the advising system.`;
        break;
      case 'ADVISOR_ASSIGNED':
        subject = 'Advisor Assignment';
        body = `Hello ${name},\n\nYou have been assigned to a student.`;
        break;
      default:
        subject = 'University Advising System Notification';
        body = `Hello ${name},\n\nYou have a new notification from the system.`;
    }

    try {
      const info = await this.transporter.sendMail({
        from: `"University Advising System" <${process.env.EMAIL_USER}>`,
        to: email,
        subject: subject,
        text: body,
      });
      return { success: true, messageId: info.messageId };
    } catch (error) {
      console.error('Email sending failed:', error);
      return { success: false, error: error.message };
    }
  }
}

module.exports = new EmailService();
