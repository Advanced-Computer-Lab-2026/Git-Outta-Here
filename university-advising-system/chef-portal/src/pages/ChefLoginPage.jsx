import React, { useState } from 'react';
import gucLogo from '../assets/guc.png';
import { chefOrderService, chefTokenStorage } from '../services/chefApi';
import styles from '../styles/AuthPage.module.css';

export default function ChefLoginPage({ onAuthenticated }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await chefOrderService.login({ email: email.trim(), password });
      const jwtToken = res?.data?.token || res?.data?.data?.token || '';
      if (!jwtToken) {
        setError('Sign-in succeeded, but no JWT token was returned.');
        return;
      }
      chefTokenStorage.set(jwtToken);
      onAuthenticated(jwtToken);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not sign in. Check your Chef credentials.');
    } finally {
      setSubmitting(false);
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
          <h1 className={styles.title}>Chef & Cafe Sign In</h1>
          <p className={styles.subtitle}>
            Sign in with your assigned chef account to manage your outlet menu and orders.
          </p>
        </header>

        <form onSubmit={handleLogin} className={styles.form} noValidate>
          {error && (
            <div className={styles.errorText} role="alert">
              {error}
            </div>
          )}

          <div className={styles.inputGroup}>
            <label htmlFor="login-email" className={styles.label}>
              GUC Email
            </label>
            <input
              id="login-email"
              type="email"
              className={styles.inputField}
              placeholder="chef.mulliri@guc.edu.eg"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={submitting}
              required
            />
          </div>

          <div className={styles.inputGroup}>
            <label htmlFor="login-password" className={styles.label}>
              Password
            </label>
            <input
              id="login-password"
              type="password"
              className={styles.inputField}
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={submitting}
              required
            />
          </div>

          <button type="submit" className={styles.submitButton} disabled={submitting}>
            {submitting ? 'Signing in…' : 'Sign In'}
          </button>
        </form>
      </section>
    </main>
  );
}