import React from 'react';
import { workflowStatusTone } from '../../components/common/StatusText/StatusText';
import {
  AccountProfileView,
  useActiveTermName,
} from '../../components/common/ProfileView/AccountProfileView';
import ProfileSchedule from '../../components/common/ProfileView/ProfileSchedule';
import { formatProfileDate, useMyProfile } from '../../components/common/ProfileView/ProfileView';

const MAJOR_LABELS = {
  CS: 'CSEN',
  DMET: 'DMET',
};

function formatStanding(standing) {
  if (standing === 'GOOD_ACADEMIC_STANDING') {
    return { value: 'Good Academic Standing', tone: 'active' };
  }
  if (standing === 'PROBATION') {
    return { value: 'Academic Probation', tone: 'danger' };
  }
  return { value: standing || '—' };
}

export default function ProfilePage() {
  const { profile, loading, error } = useMyProfile();
  const termName = useActiveTermName();

  const isAdvising = profile?.studentType === 'ADVISING';
  const roleLabel = isAdvising ? 'Advising Student' : 'Normal Student';
  const standingField = formatStanding(profile?.academicStanding);

  const header = profile
    ? {
        name: profile.name,
        email: profile.email,
      }
    : null;

  // Tab 1: who the account is.
  const accountSection = profile
    ? {
        key: 'account',
        title: 'Account details',
        columns: 3,
        fields: [
          { label: 'Role', value: roleLabel },
          { label: 'Current term', value: termName || null },
          { label: 'Member since', value: formatProfileDate(profile.memberSince) },
        ],
      }
    : null;

  // Tab 2: academic record.
  const academicSection = profile
    ? {
        key: 'academic',
        title: 'Academic details',
        columns: 3,
        fields: [
          { label: 'Student ID', value: profile.studentId },
          { label: 'Major', value: MAJOR_LABELS[profile.major] || profile.major },
          {
            label: 'Current semester',
            value: profile.currentSemester != null ? `Semester ${profile.currentSemester}` : null,
          },
          {
            label: 'Study group',
            value: profile.studyGroup != null ? `Group ${profile.studyGroup}` : null,
          },
          { label: 'Academic standing', ...standingField },
          { label: 'Schedule status', value: profile.scheduleStatus || null, tone: profile.scheduleStatus ? workflowStatusTone(profile.scheduleStatus) : undefined },
        ],
      }
    : null;

  // Tab 3: advisor, advising students only.
  const advisorSection =
    profile && isAdvising
      ? {
          key: 'advisor',
          title: 'Advisor details',
          columns: 3,
          fields: [
            {
              label: 'Assigned advisor',
              value: profile.advisor ? profile.advisor.name : 'Not assigned',
            },
            {
              label: 'Advisor email',
              value: profile.advisor?.email || '—',
            },
            {
              label: 'Advisor since',
              value: profile.advisor ? formatProfileDate(profile.advisorAssignedAt) : '—',
            },
          ],
        }
      : null;

  return (
    <AccountProfileView
      loading={loading}
      error={error}
      header={header}
      sections={
        profile
          ? [accountSection, academicSection, ...(advisorSection ? [advisorSection] : [])]
          : []
      }
    >
      {profile?.studentId && <ProfileSchedule studentId={profile.studentId} />}
    </AccountProfileView>
  );
}
