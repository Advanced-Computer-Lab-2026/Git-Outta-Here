import React, { useEffect, useState } from 'react';
import { profileService } from '../../services/profileService';
import './adminProfile.css';

export default function ProfilePage() {
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let isCurrent = true;

    profileService
      .getMyProfile()
      .then((envelope) => {
        if (isCurrent) setProfile(envelope.data.user);
      })
      .catch((err) => {
        if (isCurrent) {
          setError(err.response?.data?.message || 'Failed to load profile.');
        }
      });

    return () => {
      isCurrent = false;
    };
  }, []);

  if (error || !profile) {
    return (
      <div className="admin-profile__state" role={error ? 'alert' : 'status'}>
        {error || 'Loading account details…'}
      </div>
    );
  }

  const name = profile.name || 'Administrator';
  const role = profile.role
    ? `${profile.role.charAt(0).toUpperCase()}${profile.role.slice(1)}`
    : 'Administrator';

  return (
    <div className="admin-profile">
      <section className="admin-profile__hero">
        <div className="admin-profile__identity">
          <div className="admin-profile__avatar" aria-hidden="true">
            {name.trim().charAt(0).toUpperCase()}
          </div>
          <div className="admin-profile__hero-copy">
            <h2>{name}</h2>
            <p className="admin-profile__email">{profile.email || '—'}</p>
          </div>
        </div>
        <div className="admin-profile__badges">
          <span className="admin-profile__badge admin-profile__badge--yellow">
            {role}
          </span>
        </div>
      </section>
    </div>
  );
}
