import React from 'react';
import LoginForm from '../../components/auth/LoginForm';
import styles from './LoginPage.module.css';
import gucLogo from '../../assets/images/guc.png';

export default function LoginPage() {
  return (
    <main className={styles.loginContainer}>

      <section className={styles.hero}>
        <div className={styles.gucBanner}>
          <div className={styles.gucStripes}>
            <span className={styles.stripeBlack}></span>
            <span className={styles.stripeRed}></span>
            <span className={styles.stripeYellow}></span>
          </div>
          <div className={styles.gucTitle}>
            <span className={styles.gucText}>GUC</span>
            <span className={styles.portalText}>
              German University in Cairo <br />
              Scheduling Portal
            </span>
          </div>
        </div>
      </section>

      <section className={styles.loginPanel}>
        <div className={styles.loginContent}>
          <img
            className={styles.gucLogo}
            src={gucLogo}
            alt="German University in Cairo"
          />

          <div className={styles.welcome}>
            <h1>Welcome</h1>
            <p>Please enter your details</p>
          </div>

          <LoginForm />
        </div>
      </section>
    </main>
  );
}
