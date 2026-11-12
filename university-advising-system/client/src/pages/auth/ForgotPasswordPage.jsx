import React from 'react';
import { Link } from 'react-router-dom';
import gucLogo from '../../assets/images/guc.png';
import ForgotPasswordForm from '../../components/auth/ForgotPasswordForm';
import styles from './AuthPage.module.css';

export default function ForgotPasswordPage() {
  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <header className={styles.header}>
          <img
            className={styles.gucLogo}
            src={gucLogo}
            alt="German University in Cairo"
          />
          <h1 className={styles.title}>Reset Password</h1>
          <p className={styles.subtitle}>
            Enter your registered email and we&apos;ll send you a reset code.
          </p>
        </header>
        <ForgotPasswordForm styles={styles} />
        <div className={styles.footer}>
          <Link to="/login" className={styles.backLink}>
            Back to sign in
          </Link>
        </div>
      </section>
    </main>
  );
}
