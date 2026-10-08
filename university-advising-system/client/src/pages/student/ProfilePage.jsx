import React, { useEffect, useState } from 'react';
import { profileService } from '../../services/profileService';
import { ProfileView } from '../../components/common/ProfileView/ProfileView';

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

  const fields = [
    { label: 'Full Name', value: profile.name },
    { label: 'GUC Email', value: profile.email },
    { label: 'Role', value: profile.role },
    { label: 'Student ID', value: profile.studentId },
    { label: 'Student Type', value: profile.studentType },
    { label: 'Major', value: profile.major },
    { label: 'Current Semester', value: profile.currentSemester },
    { label: 'Academic Standing', value: profile.academicStanding },

    // Advisor row only makes sense for advising students.
    ...(profile.studentType === 'ADVISING'
      ? [
          {
            label: 'Advisor',
            value: profile.advisor
              ? `${profile.advisor.name} (${profile.advisor.email})`
              : 'Not Assigned',
          },
        ]
      : []),

    { label: 'Schedule Status', value: profile.scheduleStatus },
  ];

  return (
    <ProfileView
      title="Student Profile & Academic Standing"
      fields={fields}
    />
  );
}