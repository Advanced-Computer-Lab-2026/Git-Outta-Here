// client/src/pages/administrator/ProfilePage.jsx
import React, { useEffect, useState } from 'react';
import { profileService } from '../../../services/profileService';
import { ProfileView } from '../../../components/common/ProfileView/ProfileView';

export default function ProfilePage() {
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    profileService
      .getMyProfile()
      .then((envelope) => setProfile(envelope.data.user))
      .catch((err) =>
        setError(err.response?.data?.message || 'Failed to load profile')
      );
  }, []);

  if (error) return <div style={{ padding: '2rem', color: '#b91c1c' }}>{error}</div>;
  if (!profile) return <div style={{ padding: '2rem' }}>Loading profile…</div>;

  return (
    <ProfileView
      title="Administrator Profile"
      fields={[
        { label: 'Full Name', value: profile.name },
        { label: 'GUC Email', value: profile.email },
        { label: 'Role', value: profile.role },
      ]}
    />
  );
}