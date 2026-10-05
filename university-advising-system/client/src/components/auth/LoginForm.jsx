import React, { useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useNavigate } from 'react-router-dom';
import styles from '../../pages/auth/LoginPage.module.css';

export default function LoginForm() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [touched, setTouched] = useState({ email: false, password: false });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const validateEmail = (email) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  };

  const handleBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  const handleEmailChange = (e) => {
    setEmail(e.target.value);
    if (error) setError('');
  };

  const handlePasswordChange = (e) => {
    setPassword(e.target.value);
    if (error) setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const missingEmail = !email.trim();
    const missingPassword = !password;

    if (missingEmail || missingPassword) {
      setTouched({
        email: missingEmail,
        password: missingPassword,
      });
      return;
    }

    if (!validateEmail(email)) {
      setError('Invalid email format');
      return;
    }

    setLoading(true);
    try {
      const user = await login(email, password);
      const rolePaths = {
        administrator: '/admin/dashboard',
        coordinator: '/coordinator/dashboard',
        advisor: '/advisor/dashboard',
        student: '/student/dashboard',
        advising_student: '/student/dashboard',
      };
      const normalizedRole = user.role ? user.role.toLowerCase() : '';
      const destination = rolePaths[normalizedRole] || '/login';
      navigate(destination, { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Authentication failed. Please verify credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className={styles.loginForm} noValidate>
      <div className={styles.inputGroup}>
        <div className={styles.inputWrapper}>
          <input
            type="email"
            className={`${styles.inputField} ${touched.email && !email ? styles.inputError : ''}`}
            value={email}
            onChange={handleEmailChange}
            onBlur={() => handleBlur('email')}
            placeholder={touched.email && !email ? 'Required Field' : 'Enter GUC Email'}
            aria-invalid={touched.email && !email}
          />
        </div>
      </div>

      <div className={styles.inputGroup}>
        <div className={styles.inputWrapper}>
          <input
            type="password"
            className={`${styles.inputField} ${touched.password && !password ? styles.inputError : ''}`}
            value={password}
            onChange={handlePasswordChange}
            onBlur={() => handleBlur('password')}
            placeholder={touched.password && !password ? 'Required Field' : 'Enter Password'}
            aria-invalid={touched.password && !password}
          />
        </div>
      </div>

      <div className={styles.formFooter}>
        <a href="/forgot-password" className={styles.forgotPassword}>
          Forgot Password?
        </a>
        {error && <div className={styles.errorText}>{error}</div>}
      </div>

      <button type="submit" className={styles.signInButton} disabled={loading}>
        {loading ? 'Signing in...' : 'Sign in'}
      </button>
    </form>
  );
}
