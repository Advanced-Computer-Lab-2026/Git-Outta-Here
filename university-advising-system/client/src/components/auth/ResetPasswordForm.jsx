import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { authService } from '../../services/authService';

const MIN_PASSWORD_LENGTH = 6;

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
    const trimmedEmail = email.trim();
    const trimmedOtp = otp.trim();

    if (!trimmedEmail) {
      errs.email = 'Email is required';
    } else if (
      !/^[a-zA-Z0-9._%+-]+@(guc\.edu\.eg|student\.guc\.edu\.eg)$/.test(trimmedEmail)
    ) {
      errs.email = 'Enter a valid GUC email';
    }

    if (!trimmedOtp) {
      errs.otp = 'Reset code is required';
    } else if (!/^\d{6}$/.test(trimmedOtp)) {
      errs.otp = 'Reset code must be 6 digits';
    }

    if (!password) {
      errs.password = 'Password is required';
    } else if (password.length < MIN_PASSWORD_LENGTH) {
      errs.password = `Password must be at least ${MIN_PASSWORD_LENGTH} characters`;
    }

    if (!confirm) {
      errs.confirm = 'Please confirm your password';
    } else if (password !== confirm) {
      errs.confirm = 'Passwords do not match';
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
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
      const message =
        err?.response?.data?.message ||
        err?.message ||
        'Something went wrong. Please try again.';

      if (status === 401) {
        // Wrong OTP → highlight the OTP field too.
        setFieldErrors((prev) => ({ ...prev, otp: message }));
      }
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

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      {/* Email (pre-filled from the reset link) */}
      <div className={styles.inputGroup}>
        <input
          type="email"
          className={`${styles.inputField} ${
            fieldErrors.email ? styles.inputError : ''
          }`}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Enter GUC Email"
          disabled={loading}
          autoComplete="email"
        />
      </div>

      {/* OTP (pre-filled from the reset link) */}
      <div className={styles.inputGroup}>
        <input
          type="text"
          inputMode="numeric"
          maxLength={6}
          className={`${styles.inputField} ${
            fieldErrors.otp ? styles.inputError : ''
          }`}
          value={otp}
          onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
          placeholder="Enter 6-digit reset code"
          disabled={loading}
          autoComplete="one-time-code"
        />
      </div>

      {/* New password */}
      <div className={styles.inputGroup}>
        <input
          type="password"
          className={`${styles.inputField} ${
            fieldErrors.password ? styles.inputError : ''
          }`}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="New password"
          disabled={loading}
          autoComplete="new-password"
        />
      </div>

      {/* Confirm password */}
      <div className={styles.inputGroup}>
        <input
          type="password"
          className={`${styles.inputField} ${
            fieldErrors.confirm ? styles.inputError : ''
          }`}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          placeholder="Confirm new password"
          disabled={loading}
          autoComplete="new-password"
        />
      </div>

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