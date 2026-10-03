import React, { useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useNavigate } from 'react-router-dom';
import ErrorMessage from '../common/ErrorMessage/ErrorMessage';
import Button from '../common/Button/Button';

export default function LoginForm() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await login(email, password);

      // Redirect to dashboard based on role
      const rolePaths = {
        student: '/student/dashboard',
        advisor: '/advisor/dashboard',
        coordinator: '/coordinator/dashboard',
        administrator: '/admin/dashboard',
      };

      const destination = rolePaths[user.role] || '/login';
      navigate(destination, { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Authentication failed. Please verify credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem', width: '100%' }}>
      <ErrorMessage message={error} />
      <div>
        <label style={{ display: 'block', marginBottom: '0.25rem', fontSize: '0.85rem' }}>University Email</label>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="user@university.edu"
          style={{ width: '100%', padding: '0.6rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
        />
      </div>
      <div>
        <label style={{ display: 'block', marginBottom: '0.25rem', fontSize: '0.85rem' }}>Password</label>
        <input
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          style={{ width: '100%', padding: '0.6rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
        />
      </div>
      <Button type="submit" disabled={loading}>{loading ? 'Signing in...' : 'Sign In'}</Button>
    </form>
  );
}
