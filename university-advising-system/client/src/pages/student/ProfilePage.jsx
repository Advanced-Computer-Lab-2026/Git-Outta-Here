import React from 'react';
import {
  ProfileView,
  formatProfileDate,
  useMyProfile,
} from '../../components/common/ProfileView/ProfileView';

const MAJOR_LABELS = {
  CS: 'CSEN',
  DMET: 'DMET',
};

function formatStanding(standing) {
  if (standing === 'GOOD_ACADEMIC_STANDING') {
    return { value: 'Good Academic Standing' };
  }
  if (standing === 'PROBATION') {
    return { value: 'Academic Probation', tone: 'danger' };
  }
  return { value: standing || '—' };
}

export default function ProfilePage() {
  const { profile, loading, error } = useMyProfile();

  const isAdvising = profile?.studentType === 'ADVISING';
  const trackLabel = isAdvising ? 'Advising Student' : 'Normal Student';
  const standingField = formatStanding(profile?.academicStanding);

  const header = profile
    ? {
        name: profile.name,
        email: profile.email,
        chips: [
          ...(profile.studentId ? [{ label: `ID · ${profile.studentId}`, tone: 'id' }] : []),
          { label: trackLabel, tone: 'accent' },
        ],
      }
    : null;

  const academicSection = profile
    ? {
        title: 'Academic Information',
        columns: 3,
        fields: [
          { label: 'Major', value: MAJOR_LABELS[profile.major] || profile.major },
          {
            label: 'Current Semester',
            value: profile.currentSemester != null ? `Semester ${profile.currentSemester}` : null,
          },
          {
            label: 'Study Group',
            value: profile.studyGroup != null ? `Group ${profile.studyGroup}` : null,
          },
          { label: 'Academic Standing', ...standingField },
          { label: 'Schedule Status', value: profile.scheduleStatus || 'Not Assigned' },
          { label: 'Student Track', value: isAdvising ? 'Advising' : 'Normal' },
        ],
      }
    : null;

  const advisorSection =
    profile && isAdvising
      ? {
          title: 'Academic Advisor',
          columns: 3,
          fields: [
            {
              label: 'Assigned Advisor',
              value: profile.advisor ? profile.advisor.name : 'Not Assigned',
            },
            {
              label: 'Advisor Email',
              value: profile.advisor?.email || '—',
            },
            {
              label: 'Advisor Since',
              value: profile.advisor ? formatProfileDate(profile.advisorAssignedAt) : '—',
            },
          ],
        }
      : null;

  return (
    <ProfileView
      title="Student Profile & Academic Standing"
      loading={loading}
      error={error}
      header={header}
      sections={
        profile
          ? [academicSection, ...(advisorSection ? [advisorSection] : [])]
          : []
      }
    />
  );
}
