import React from 'react';
import { Link } from 'react-router-dom';
import ResetPasswordForm from '../../components/auth/ResetPasswordForm';
import styles from './ResetPasswordPage.module.css';

export default function ResetPasswordPage() {
  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <h2 className={styles.title}>Set New Password</h2>
        <p className={styles.subtitle}>
          Enter the code we emailed you, then choose a new password.
        </p>
        <ResetPasswordForm styles={styles} />
        <Link to="/login" className={styles.backLink}>
          Back to sign in
        </Link>
      </section>
    </main>
  );
}