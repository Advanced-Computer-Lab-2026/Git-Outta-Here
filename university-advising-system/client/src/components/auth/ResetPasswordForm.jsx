import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { authService } from '../../services/authService';

// Mirrors server/validators/authValidator.js (resetPasswordSchema) and
// server/utils/emailValidator.js. Keep rules and messages identical so the
// user sees the same text whether the client or the server rejects a value.
const MIN_PASSWORD_LENGTH = 6;
const GUC_EMAIL_PATTERN = /^[a-zA-Z0-9._%+-]+@(guc\.edu\.eg|student\.guc\.edu\.eg)$/;
const OTP_PATTERN = /^\d{6}$/;

const MESSAGES = {
  emailRequired: 'Email is required',
  emailInvalid: 'Email must be a valid GUC email (@guc.edu.eg or @student.guc.edu.eg)',
  otpRequired: 'Reset code is required',
  otpInvalid: 'Reset code must be 6 digits',
  passwordRequired: 'Password is required',
  passwordShort: `Password must be at least ${MIN_PASSWORD_LENGTH} characters`,
  confirmRequired: 'Please confirm your password',
  confirmMismatch: 'Passwords do not match'
};

// Server validation errors use API field names; map them to form fields.
const SERVER_FIELD_MAP = { email: 'email', token: 'otp', newPassword: 'password' };

export default function ResetPasswordForm({ styles }) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');

  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  // Pre-fill email + OTP from the link in the reset email (Option A).
  useEffect(() => {
    const emailParam = searchParams.get('email');
    const tokenParam = searchParams.get('token');
    if (emailParam) setEmail(emailParam);
    if (tokenParam) setOtp(tokenParam);
  }, [searchParams]);

  const validate = () => {
    const errs = {};
    // The server trims and lowercases before checking, so do the same here.
    const normalizedEmail = email.trim().toLowerCase();
    const trimmedOtp = otp.trim();

    if (!normalizedEmail) {
      errs.email = MESSAGES.emailRequired;
    } else if (!GUC_EMAIL_PATTERN.test(normalizedEmail)) {
      errs.email = MESSAGES.emailInvalid;
    }

    if (!trimmedOtp) {
      errs.otp = MESSAGES.otpRequired;
    } else if (!OTP_PATTERN.test(trimmedOtp)) {
      errs.otp = MESSAGES.otpInvalid;
    }

    if (!password) {
      errs.password = MESSAGES.passwordRequired;
    } else if (password.length < MIN_PASSWORD_LENGTH) {
      errs.password = MESSAGES.passwordShort;
    }

    if (!confirm) {
      errs.confirm = MESSAGES.confirmRequired;
    } else if (password !== confirm) {
      errs.confirm = MESSAGES.confirmMismatch;
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  // Editing a field clears its own error (and the general one).
  const handleChange = (field, setter) => (value) => {
    setter(value);
    setError('');
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setFieldErrors({});

    if (!validate()) return;

    setLoading(true);
    try {
      await authService.resetPassword(
        email.trim().toLowerCase(),
        otp.trim(),
        password
      );
      setSuccess(true);
      // Give the user a moment to read the confirmation, then send to login.
      setTimeout(() => navigate('/login', { replace: true }), 1800);
    } catch (err) {
      const status = err?.response?.status;
      const data = err?.response?.data || {};
      const message =
        data.message || err?.message || 'Something went wrong. Please try again.';

      // Validation failure: the server returns { errors: { email, token, newPassword } }.
      const serverErrors = data.errors && typeof data.errors === 'object' ? data.errors : null;
      if (serverErrors) {
        const mapped = {};
        Object.entries(serverErrors).forEach(([key, value]) => {
          const field = SERVER_FIELD_MAP[key];
          if (field && value) mapped[field] = value;
        });
        if (Object.keys(mapped).length > 0) {
          setFieldErrors(mapped);
          return;
        }
      }

      // Wrong (401), invalid or expired (400) reset code belongs under the code field.
      if (status === 400 || status === 401) {
        setFieldErrors({ otp: message });
        return;
      }

      // Network or server failure: not tied to a field.
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className={styles.successBox}>
        Your password has been reset successfully. Redirecting you to sign in…
      </div>
    );
  }

  const renderField = ({ field, value, onChange, ...inputProps }) => {
    const message = fieldErrors[field];
    const errorId = `reset-${field}-error`;
    return (
      <div className={styles.inputGroup}>
        <input
          className={`${styles.inputField} ${message ? styles.inputError : ''}`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={loading}
          aria-invalid={message ? 'true' : 'false'}
          aria-describedby={message ? errorId : undefined}
          {...inputProps}
        />
        {message && (
          <p id={errorId} className={styles.fieldError} role="alert">
            {message}
          </p>
        )}
      </div>
    );
  };

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      {/* Email (pre-filled from the reset link) */}
      {renderField({
        field: 'email',
        type: 'email',
        value: email,
        onChange: handleChange('email', setEmail),
        placeholder: 'Enter GUC Email',
        autoComplete: 'email'
      })}

      {/* OTP (pre-filled from the reset link) */}
      {renderField({
        field: 'otp',
        type: 'text',
        inputMode: 'numeric',
        maxLength: 6,
        value: otp,
        onChange: handleChange('otp', (v) => setOtp(v.replace(/\D/g, '').slice(0, 6))),
        placeholder: 'Enter 6-digit reset code',
        autoComplete: 'one-time-code'
      })}

      {/* New password */}
      {renderField({
        field: 'password',
        type: 'password',
        value: password,
        onChange: handleChange('password', setPassword),
        placeholder: `New password (at least ${MIN_PASSWORD_LENGTH} characters)`,
        autoComplete: 'new-password'
      })}

      {/* Confirm password */}
      {renderField({
        field: 'confirm',
        type: 'password',
        value: confirm,
        onChange: handleChange('confirm', setConfirm),
        placeholder: 'Confirm new password',
        autoComplete: 'new-password'
      })}

      {error && <div className={styles.errorText}>{error}</div>}

      <button
        type="submit"
        className={styles.submitButton}
        disabled={loading}
      >
        {loading ? 'Updating…' : 'Update Password'}
      </button>
    </form>
  );
}
