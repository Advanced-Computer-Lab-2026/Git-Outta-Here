import React from 'react';
import ProfilePage from './ProfilePage';
import AdvisingStudentDashboard from './AdvisingStudentDashboard';
import NormalStudentDashboard from './NormalStudentDashboard';
import { useMyProfile } from '../../components/common/ProfileView/ProfileView';

// Each student type gets a dashboard built around what it can do: advising students around their individual
// schedule, requests and plans; normal students around their group schedule and whole-schedule swaps.
// Everyone can still open My Profile from the account menu; it also covers loading and error states here.
export default function StudentDashboard() {
  const { profile, loading, error } = useMyProfile();

  if (loading || error || !profile) return <ProfilePage />;
  return profile.studentType === 'ADVISING'
    ? <AdvisingStudentDashboard profile={profile} />
    : <NormalStudentDashboard profile={profile} />;
}
