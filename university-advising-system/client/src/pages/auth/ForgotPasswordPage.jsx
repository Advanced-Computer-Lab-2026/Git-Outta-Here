import React from 'react';
import { Link } from 'react-router-dom';
import ForgotPasswordForm from '../../components/auth/ForgotPasswordForm';
import styles from './ForgotPasswordPage.module.css';

export default function ForgotPasswordPage() {
  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <h2 className={styles.title}>Reset Password</h2>
        <p className={styles.subtitle}>
          Enter your registered email and we&apos;ll send you a reset code.
        </p>
        <ForgotPasswordForm styles={styles} />
        <Link to="/login" className={styles.backLink}>
          Back to sign in
        </Link>
      </section>
    </main>
  );
}