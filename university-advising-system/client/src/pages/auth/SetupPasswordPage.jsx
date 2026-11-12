import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import gucLogo from '../../assets/images/guc.png';
import { authService } from '../../services/authService';
import styles from './AuthPage.module.css';

export default function SetupPasswordPage() {
  const [searchParams] = useSearchParams();
  const email = searchParams.get('email') || '';
  const token = searchParams.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

    if (!email || !token) {
      setError('This password setup link is incomplete. Please ask the coordinator to send another invitation.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await authService.setupPassword(email, token, password);
      setSuccess(true);
    } catch (setupError) {
      setError(setupError.response?.data?.message || setupError.message || 'Could not set up your password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <header className={styles.header}>
          <img
            className={styles.gucLogo}
            src={gucLogo}
            alt="German University in Cairo"
          />
          <h1 className={styles.title}>Set Up Your Advisor Account</h1>
          <p className={styles.subtitle}>
            Create a password to activate your advisor account.
          </p>
          {email && <p className={styles.accountTag}>{email}</p>}
        </header>

        {success ? (
          <div className={styles.successCard}>
            <div role="status" className={styles.successBox}>
              Your password is set and your advisor account is active.
            </div>
            <Link to="/login" className={styles.loginButton}>
              Log in
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className={styles.form}>
            {error && (
              <div role="alert" className={styles.errorText}>
                {error}
              </div>
            )}

            <label className={styles.field}>
              <span className={styles.label}>New password</span>
              <input
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                placeholder="At least 6 characters"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (error) setError('');
                }}
                className={styles.inputField}
              />
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Confirm password</span>
              <input
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                placeholder="Re-enter your password"
                value={confirmPassword}
                onChange={(event) => {
                  setConfirmPassword(event.target.value);
                  if (error) setError('');
                }}
                className={styles.inputField}
              />
            </label>

            <button
              type="submit"
              disabled={loading}
              className={styles.submitButton}
            >
              {loading ? 'Setting password…' : 'Set Password'}
            </button>
          </form>
        )}

        {!success && (
          <div className={styles.footer}>
            <Link to="/login" className={styles.backLink}>
              Back to sign in
            </Link>
          </div>
        )}
      </section>
    </main>
  );
}
