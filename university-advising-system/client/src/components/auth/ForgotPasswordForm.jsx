import React, { useState } from 'react';
import { authService } from '../../services/authService';

export default function ForgotPasswordForm({ styles }) {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [touched, setTouched] = useState(false);

  const isGucEmail = (value) =>
    /^[a-zA-Z0-9._%+-]+@(guc\.edu\.eg|student\.guc\.edu\.eg)$/.test(value.trim());

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const trimmed = email.trim();

    if (!trimmed) {
      setTouched(true);
      return;
    }
    if (!isGucEmail(trimmed)) {
      setError('Please provide a valid GUC email address.');
      return;
    }

    setLoading(true);
    try {
      // Goes through the shared axios client (handles baseURL, headers, etc.)
      await authService.forgotPassword(trimmed);
      setSent(true);
    } catch (err) {
      // The backend deliberately returns 200 even for unknown emails,
      // so this branch is only for network / server errors.
      const message =
        err?.response?.data?.message ||
        err?.message ||
        'Something went wrong. Please try again.';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  if (sent) {
    return (
      <div className={styles.successBox}>
        If an account exists for <strong>{email.trim()}</strong>, a password reset
        code has been sent. Check your inbox (and spam folder).
      </div>
    );
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <div className={styles.inputGroup}>
        <input
          type="email"
          className={`${styles.inputField} ${
            touched && !email.trim() ? styles.inputError : ''
          }`}
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (error) setError('');
          }}
          onBlur={() => setTouched(true)}
          placeholder={
            touched && !email.trim() ? 'Required Field' : 'Enter GUC Email'
          }
          disabled={loading}
          aria-invalid={touched && !email.trim()}
        />
      </div>

      {error && <div className={styles.errorText}>{error}</div>}

      <button
        type="submit"
        className={styles.submitButton}
        disabled={loading}
      >
        {loading ? 'Sending…' : 'Send Reset Code'}
      </button>
    </form>
  );
}