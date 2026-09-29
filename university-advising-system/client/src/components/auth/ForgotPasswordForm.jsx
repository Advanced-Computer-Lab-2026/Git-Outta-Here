import React, { useState } from 'react';
import Button from '../common/Button/Button';
import ErrorMessage from '../common/ErrorMessage/ErrorMessage';

export default function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!email) {
      setError('Please provide a valid institutional email');
      return;
    }
    setSent(true);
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
