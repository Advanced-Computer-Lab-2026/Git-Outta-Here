import React, { useState } from 'react';
import Button from '../common/Button/Button';
import ErrorMessage from '../common/ErrorMessage/ErrorMessage';

export default function ResetPasswordForm() {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleReset = async (e) => {
    e.preventDefault();
    setError('');

    if (password !== confirm) {
      setError('Passwords do not match');
      return;
    }
    setSuccess(true);
  };

  return (
    <form onSubmit={handleReset} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <ErrorMessage message={error} />
      {success ? (
        <div style={{ color: '#16a34a' }}>Your password has been successfully updated.</div>
      ) : (
        <>
          <div>
            <label style={{ display: 'block', marginBottom: '0.25rem' }}>New Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{ width: '100%', padding: '0.6rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
            />
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: '0.25rem' }}>Confirm New Password</label>
            <input
              type="password"
              required
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              style={{ width: '100%', padding: '0.6rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
            />
          </div>
          <Button type="submit" disabled={loading}>
            {loading ? 'Updating…' : 'Update Password'}
          </Button>
        </>
      )}
    </form>
  );
}