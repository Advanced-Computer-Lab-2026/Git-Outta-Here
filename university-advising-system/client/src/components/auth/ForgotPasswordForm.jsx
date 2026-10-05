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

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');

    if (!email) {
      setError('Please provide a valid institutional email');
      return;
    }

    setLoading(true);
    try {
      const envelope = await forgotPassword(email);
      // envelope = { success, data: {}, message }
      setSent(true);

      // Hand off to the reset page with the email pre-filled.
      navigate(`/reset-password?email=${encodeURIComponent(email)}`);
    } catch (err) {
      // Axios throws on non-2xx. The server's message lives in err.response.data.
      const message =
        err.response?.data?.message ||
        Object.values(err.response?.data?.errors || {}).join(', ') ||
        'Something went wrong. Please try again.';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <ErrorMessage message={error} />
      {sent ? (
        <div style={{ color: '#16a34a', padding: '0.75rem', background: '#dcfce7', borderRadius: '6px' }}>
          Password reset instructions have been dispatched to {email}.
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
              style={{ width: '100%', padding: '0.6rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
            />
          </div>
          <Button type="submit">Send Reset Link</Button>
        </>
      )}
    </form>
  );
}
