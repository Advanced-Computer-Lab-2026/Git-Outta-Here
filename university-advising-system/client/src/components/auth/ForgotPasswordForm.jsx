import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import Button from '../common/Button/Button';
import ErrorMessage from '../common/ErrorMessage/ErrorMessage';

export default function ForgotPasswordForm() {
  const { forgotPassword } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    // Basic client-side validation
    if (!email) {
      setError('Please provide a valid institutional email');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });

      // The backend should always return 200 for valid-format emails,
      // even if the account doesn't exist, to avoid leaking which
      // emails are registered.
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message || 'Something went wrong. Please try again.');
      }

      setSent(true);
    } catch (err) {
      console.error('[forgot-password] Raw error:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <ErrorMessage message={error} />
      {sent ? (
        <div style={{ color: '#16a34a', padding: '0.75rem', background: '#dcfce7', borderRadius: '6px' }}>
          If an account exists for {email}, password reset instructions have been sent.
        </div>
      ) : (
        <>
          <div>
            <label style={{ display: 'block', marginBottom: '0.25rem' }}>Enter Registered Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
              style={{ width: '100%', padding: '0.6rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
            />
          </div>
          <Button type="submit" disabled={loading}>
            {loading ? 'Sending…' : 'Send Reset Link'}
          </Button>
        </>
      )}
    </form>
  );
}