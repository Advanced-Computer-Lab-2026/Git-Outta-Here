import React, { useEffect } from 'react';
import ProfilePage from './ProfilePage';
import AdvisingStudentDashboard from './AdvisingStudentDashboard';
import NormalStudentDashboard from './NormalStudentDashboard';
import { useMyProfile } from '../../components/common/ProfileView/ProfileView';
import { useAuth } from '../../hooks/useAuth';

// Each student type gets a dashboard built around what it can do: advising students around their individual
// schedule, requests and plans; normal students around their group schedule and whole-schedule swaps.
//
// Which dashboard to show depends on the profile (the sign-in does not say advising or normal). The profile is
// remembered for this tab, so after the first visit the dashboard opens at once and the fresh profile replaces
// it when it arrives. Nothing is shown while the very first profile loads (showing the Profile page there
// flashed an old-looking page); if it cannot load, the Profile page shows its own error state.
const PROFILE_KEY = 'dashboardProfile';

function readProfile(userId) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(PROFILE_KEY) || 'null');
    return saved && saved.userId === userId ? saved.profile : null;
  } catch {
    return null;
  }
}

function saveProfile(userId, profile) {
  try {
    sessionStorage.setItem(PROFILE_KEY, JSON.stringify({ userId, profile }));
  } catch {
    // storage blocked: the dashboard still works, it just waits for the profile each time
  }
}

export default function StudentDashboard() {
  const { user } = useAuth();
  const userId = user?._id || user?.id || '';
  const { profile: fresh, loading, error } = useMyProfile();
  const profile = fresh || readProfile(userId);

  useEffect(() => {
    if (fresh && userId) saveProfile(userId, fresh);
  }, [fresh, userId]);

  if (!profile) {
    if (loading) return null;
    if (error) return <ProfilePage />;
    return null;
  }
  return profile.studentType === 'ADVISING'
    ? <AdvisingStudentDashboard profile={profile} />
    : <NormalStudentDashboard profile={profile} />;
}
