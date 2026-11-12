import React from 'react';
import { Link } from 'react-router-dom';
import gucLogo from '../../assets/images/guc.png';
import ResetPasswordForm from '../../components/auth/ResetPasswordForm';
import styles from './AuthPage.module.css';

export default function ResetPasswordPage() {
  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <header className={styles.header}>
          <img
            className={styles.gucLogo}
            src={gucLogo}
            alt="German University in Cairo"
          />
          <h1 className={styles.title}>Set New Password</h1>
          <p className={styles.subtitle}>
            Enter the code we emailed you, then choose a new password.
          </p>
        </header>
        <ResetPasswordForm styles={styles} />
        <div className={styles.footer}>
          <Link to="/login" className={styles.backLink}>
            Back to sign in
          </Link>
        </div>
      </section>
    </main>
  );
}
