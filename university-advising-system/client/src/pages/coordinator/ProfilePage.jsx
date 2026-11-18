import React from 'react';
import { StaffProfileView } from '../../components/common/ProfileView/AccountProfileView';
import RecentActivityCard from '../../components/common/ProfileView/RecentActivityCard';

export default function ProfilePage() {
  return (
    <StaffProfileView roleKey="coordinator">
      <RecentActivityCard basePath="/coordinator" />
    </StaffProfileView>
  );
}
