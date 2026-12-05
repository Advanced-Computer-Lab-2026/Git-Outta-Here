import React, { useState } from 'react';
import { chefOrderService, chefTokenStorage } from '../services/chefApi';

export default function ChefLoginPage({ onAuthenticated }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [tokenInput, setTokenInput] = useState('');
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

  const handleUseToken = (e) => {
    e.preventDefault();
    const cleaned = tokenInput.trim();
    if (!cleaned) return;
    chefTokenStorage.set(cleaned);
    onAuthenticated(cleaned);
  };

  return (
    <main className="chef-login-screen">
      <section className="chef-login-card">
        <div className="chef-login-brand">
          <div className="app-sidebar__logo-badge" aria-hidden="true">GUC</div>
          <div>
            <strong>Mini Talabat</strong>
            <span>Chef & Cafe Portal</span>
          </div>
        </div>

        <h1 className="chef-login-title">Sign in to Kitchen Portal</h1>
        <p className="chef-login-sub">
          Use your assigned <code>CHEF</code> account to manage your campus outlet menu and incoming orders.
        </p>

        {error && (
          <div className="chef-notice chef-notice--error" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="chef-stack">
          <div className="chef-field">
            <label htmlFor="login-email">GUC Email</label>
            <input
              id="login-email"
              type="email"
              placeholder="chef.bistro@guc.edu.eg"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="chef-field">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <button type="submit" className="btn btn--primary" disabled={submitting}>
            {submitting ? 'Signing in…' : 'Sign In'}
          </button>
        </form>

        {/* <div className="chef-login-sep">
          <span>or paste JWT token</span>
        </div> */}

        {/* <form onSubmit={handleUseToken} className="chef-stack">
          <div className="chef-field">
            <label htmlFor="login-jwt">Bearer Token</label>
            <input
              id="login-jwt"
              type="text"
              placeholder="eyJhbGciOiJIUzI1NiIs..."
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
            />
          </div> */}
        {/* </form> */}
      </section>
    </main>
  );
}