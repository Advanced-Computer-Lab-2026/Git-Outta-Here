// Requirements: 2, 13, 118, 121, 145–148, 150–152 — transactional email

const nodemailer = require('nodemailer');
const config = require('../config/env');

const ORDINALS = Object.freeze([
  '', 'first', 'second', 'third', 'fourth', 'fifth',
  'sixth', 'seventh', 'eighth', 'ninth', 'tenth',
]);
const ordinalWord = (n) => ORDINALS[n] || `${n}th`;

class EmailService {
  constructor() {

    // True when Gmail credentials are not configured. In that case, emails
    // are printed to the console instead of being sent — useful in development.
    this.usingConsoleFallback = !(
      config.GMAIL_USER &&
      config.GMAIL_APP_PASSWORD
    );

    this.transporter = this.usingConsoleFallback
      ? null
      : nodemailer.createTransport({
          service: 'gmail',
          auth: {
            user: config.GMAIL_USER,
            pass: config.GMAIL_APP_PASSWORD,
          },
        });

    // The "from" address shown to recipients.
    this.fromAddress = config.EMAIL_FROM ||
      `"University Advising System" <${config.GMAIL_USER}>`;

    if (this.usingConsoleFallback) {
      console.warn(
        '[emailService] Gmail credentials are not configured. Emails will be logged to the console. ' +
        'Set GMAIL_USER and GMAIL_APP_PASSWORD in your .env to enable real delivery.'
      );
    } else {
      // Verify the connection at startup so failures are obvious, not silent.
      this.transporter.verify((err) => {
        if (err) {
          console.error('[emailService] Gmail SMTP verification failed:', err.message);
        } else {
          console.log('[emailService] Gmail SMTP transporter is ready.');
        }
      });
    }
  }

  /**
   * Pure text composition — no IO. Kept separate from `execute` so the exact
   * subject/body of every template (notably Req. 118's warning and Req. 121's
   * advising-deadline reminder) can be unit-tested without sending mail.
   */
  render(params = {}) {
    const { template, email, name, token } = params;
    // Optional template-specific payload (e.g. Req. 118 term/GPA/advisor details).
    const extra = params.extra || {};

    let subject = '';
    let body = '';

    switch (template) {
      case 'ADVISOR_INVITATION':
        subject = 'Welcome to the University Advising System';
        body = `Hello ${name},\n\nYou have been added as a pending Advisor in the university advising system. Set up your password using the link below within 24 hours to activate your account:\n\n${config.CLIENT_URL}/setup-password?email=${encodeURIComponent(email)}&token=${encodeURIComponent(token)}\n\nIf you did not expect this invitation, you can ignore this email.`;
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
      case 'PASSWORD_RESET_OTP': {
        subject = 'Your password reset code';

        const resetBase = (config.CLIENT_URL || '').replace(/\/$/, '');
        const resetLink =
          `${resetBase}/reset-password` +
          `?email=${encodeURIComponent(email)}` +
          `&token=${encodeURIComponent(token)}`;

        body =
          `Hello ${name},\n\n` +
          `We received a request to reset your password for the University Advising System.\n\n` +
          `Your password reset code is: ${token}\n\n` +
          `Click the link below to reset your password. The email and code will be ` +
          `pre-filled for you:\n\n` +
          `${resetLink}\n\n` +
          `This code expires in 10 minutes and can only be used once.\n` +
          `If you did not request a password reset, you can safely ignore this email.\n\n` +
          `— University Advising System`;
        break;
      }
      // Reqs. 145–148 — Summer notices carry the same title and text as the in-app notification.
      case 'SUMMER_NOTICE':
      // Reqs. 150–152 — meeting changes and reminders.
      case 'MEETING_NOTICE':
        subject = extra.subject || (template === 'SUMMER_NOTICE' ? 'Summer term update' : 'Meeting update');
        body = `Hello ${name},

${extra.message || ''}

— University Advising System`;
        break;
      // Req. 118 — warning for the 2nd and every subsequent consecutive
      // probation term until the student returns to good standing.
      case 'PROBATION_WARNING': {
        const term = extra.term || 'the current semester';
        const nextTerm = extra.nextTerm || 'the following semester';
        const streak = Number.isFinite(Number(extra.streak)) ? Number(extra.streak) : 2;

        const gpaValue = Number(extra.gpa);
        const hasGpa =
          extra.gpa !== null &&
          extra.gpa !== undefined &&
          extra.gpa !== '' &&
          Number.isFinite(gpaValue);
        const gpaLine = hasGpa
          ? `Your recorded GPA for ${term} is ${gpaValue.toFixed(2)}.`
          : '';

        subject = `Academic probation warning — ${term}`;
        body =
          `Hello ${name},\n\n` +
          `Our records show that you remained on academic probation during ${term}, ` +
          `your ${ordinalWord(streak)} consecutive semester on probation.\n\n` +
          `${gpaLine ? `${gpaLine}\n\n` : ''}` +
          `If you do not leave probation and return to good academic standing during ${nextTerm}, ` +
          `you may be exposed to termination from the university.\n\n` +
          `This is a formal warning, not a termination notice. Please contact your advisor` +
          `${extra.advisorName ? ` ${extra.advisorName}` : ''} as soon as possible to agree on a recovery plan.\n\n` +
          `— University Advising System`;
        break;
      }
      // Req. 121 — advising deadline reminder for an assigned schedule that is
      // still open before the term's advising deadline.
      case 'ADVISOR_DEADLINE_REMINDER': {
        const term = extra.term || 'the current term';
        const daysBefore = Number.isFinite(Number(extra.daysBefore)) ? Number(extra.daysBefore) : null;

        subject = `Advising deadline reminder — ${term}`;
        body =
          `Hello ${name},\n\n` +
          `This is a reminder from the University Advising System.\n\n` +
          `The advising schedule for student ${extra.studentId || 'the assigned student'} in ${term} is still open and has not been finalized before the advising deadline.\n\n` +
          `The advising deadline is ${extra.advisingDeadline ? new Date(extra.advisingDeadline).toISOString() : 'the upcoming deadline'}` +
          `${daysBefore ? ` (${daysBefore} day(s) remaining)` : ''}. Please review and finalize the schedule before the deadline so the advising workflow can proceed.\n\n` +
          `— University Advising System`;
        break;
      }
      default:
        subject = 'University Advising System Notification';
        body = `Hello ${name},\n\nYou have a new notification from the system.`;
    }

    return { subject, body };
  }

  async execute(params) {
    const { template, email } = params;
    const { subject, body } = this.render(params);

    // Dev / unconfigured-credentials fallback: print the email instead of sending it.
    if (this.usingConsoleFallback) {
      console.log(
        '\n' +
        '──────────────────────────────────────────────\n' +
        '  [DEV] Email not sent (Gmail not configured)\n' +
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
      const info = await this.transporter.sendMail({
        from: this.fromAddress,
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