import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import ErrorMessage from '../../components/common/ErrorMessage/ErrorMessage';
import { authService } from '../../services/authService';

const YELLOW = '#FFCB05';
const BORDER = '#D9D9D9';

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
    <div
      style={{
        minHeight: '100vh',
        padding: 24,
        boxSizing: 'border-box',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: `
          radial-gradient(120% 90% at 0% 100%, ${YELLOW} 0%, rgba(255,203,5,0) 55%),
          radial-gradient(100% 90% at 0% 100%, rgba(255,255,255,0) 20%, #FFFFFF 100%)
        `,
      }}
    >
      <section
        style={{
          width: 560,
          maxWidth: '100%',
          background: '#FFFFFF',
          border: `1px solid ${BORDER}`,
          boxShadow: '0px 4px 4px 4px rgba(0, 0, 0, 0.25)',
          borderRadius: 20,
          padding: '24px 0',
        }}
      >
        <h1
          style={{
            margin: 0,
            padding: '0 24px',
            fontFamily: "'Kantumruy Pro', system-ui, sans-serif",
            fontSize: 32,
            fontWeight: 500,
            letterSpacing: '0.01em',
            textTransform: 'uppercase',
            color: '#000000',
          }}
        >
          Set Up Your Advisor Account
        </h1>
        {success ? (
          <div
            role="status"
            style={{
              margin: '24px 24px 0',
              padding: 20,
              border: `1px solid ${BORDER}`,
              borderRadius: 20,
              fontFamily: "'Kantumruy Pro', system-ui, sans-serif",
              color: '#15803D',
            }}
          >
            Your password is set and your advisor account is active.{' '}
            <Link to="/login" style={{ color: '#15803D' }}>Log in</Link>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 18,
              margin: '24px 24px 0',
              fontFamily: "'Kantumruy Pro', system-ui, sans-serif",
            }}
          >
            <ErrorMessage message={error} />
            <label style={{ display: 'grid', gap: 6, fontWeight: 500 }}>
              New password
              <input
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                style={{ boxSizing: 'border-box', width: '100%', height: 44, padding: '0 14px', border: '1px solid #000000', borderRadius: 20, fontFamily: 'inherit', fontSize: 15 }}
              />
            </label>
            <label style={{ display: 'grid', gap: 6, fontWeight: 500 }}>
              Confirm password
              <input
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                style={{ boxSizing: 'border-box', width: '100%', height: 44, padding: '0 14px', border: '1px solid #000000', borderRadius: 20, fontFamily: 'inherit', fontSize: 15 }}
              />
            </label>
            <button
              type="submit"
              disabled={loading}
              style={{
                alignSelf: 'center',
                minWidth: 150,
                height: 36,
                padding: '0 20px',
                borderRadius: 50,
                border: 'none',
                cursor: loading ? 'not-allowed' : 'pointer',
                background: YELLOW,
                color: '#000000',
                fontFamily: "'Kantumruy Pro', system-ui, sans-serif",
                fontWeight: 500,
                fontSize: 16,
                boxShadow: '0px 5px 2px rgba(0, 0, 0, 0.25)',
                opacity: loading ? 0.6 : 1,
              }}
            >
              {loading ? 'Setting password…' : 'Set Password'}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
