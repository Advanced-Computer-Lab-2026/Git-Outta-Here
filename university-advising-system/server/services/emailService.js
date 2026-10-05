const { Resend } = require('resend');
const config = require('../config/env');

class EmailService {
  constructor() {
    // Create a transporter using Gmail SMTP with an App Password.
    this.transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 587,              // 587 for STARTTLS, 465 for SSL
      secure: false,          // false for 587, true for 465
      auth: {
        user: config.GMAIL_USER,   // your full Gmail address
        pass: config.GMAIL_APP_PASSWORD, // 16-char App Password, NOT your normal password
      }
    });

    // True when the Resend API key is not configured. In that case, emails
    // are printed to the console instead of being sent — useful in development.
    this.usingConsoleFallback = !config.RESEND_API_KEY;

    // Change this to your verified domain sender once you've set one up in Resend.
    // Until then, 'onboarding@resend.dev' works for testing.
    this.fromAddress = config.EMAIL_FROM || 'University Advising System <onboarding@resend.dev>';

    if (this.usingConsoleFallback) {
      console.warn(
        '[emailService] RESEND_API_KEY is not set. Emails will be logged to the console. ' +
        'Set RESEND_API_KEY in your .env to enable real delivery.'
      );
    }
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
      // Req 2.0 — password reset via OTP
      case 'PASSWORD_RESET_OTP':
        subject = 'Your password reset code';
        body =
          `Hello ${name},\n\n` +
          `Your password reset code is: ${token}\n\n` +
          `This code expires in 10 minutes and can only be used once.\n` +
          `If you did not request a password reset, you can safely ignore this email.\n\n` +
          `— University Advising System`;
        break;
      default:
        subject = 'University Advising System Notification';
        body = `Hello ${name},\n\nYou have a new notification from the system.`;
    }

    // Dev / unconfigured-API-key fallback: print the email instead of sending it.
    if (this.usingConsoleFallback) {
      console.log(
        '\n' +
        '──────────────────────────────────────────────\n' +
        '  [DEV] Email not sent (RESEND_API_KEY not set)\n' +
        `  Template: ${template}\n` +
        `  To:       ${email}\n` +
        `  Subject:  ${subject}\n` +
        '  Body:\n' +
        body
          .split('\n')
          .map((line) => '    ' + line)
          .join('\n') +
        '\n──────────────────────────────────────────────\n'
      );
      return { success: true, messageId: 'console-fallback' };
    }

    try {
      const { data, error } = await this.resend.emails.send({
        from: this.fromAddress,
        to: [email],
        subject: subject,
        text: body,
      });

      if (error) {
        console.error('[emailService] Resend returned an error:', error);
        return { success: false, error: error.message || JSON.stringify(error) };
      }

      return { success: true, messageId: data.id };
    } catch (error) {
      console.error('Email sending failed:', error);
      return { success: false, error: error.message };
    }
  }
}

module.exports = new EmailService();