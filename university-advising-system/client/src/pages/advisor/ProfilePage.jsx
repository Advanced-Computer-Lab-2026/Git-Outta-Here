import React from 'react';
import { StaffProfileView } from '../../components/common/ProfileView/AccountProfileView';
import AdvisorStudentsCard from '../../components/advisor/AdvisorStudentsCard';

export default function ProfilePage() {
  return (
    <StaffProfileView roleKey="advisor">
      <AdvisorStudentsCard />
    </StaffProfileView>
  );
}
