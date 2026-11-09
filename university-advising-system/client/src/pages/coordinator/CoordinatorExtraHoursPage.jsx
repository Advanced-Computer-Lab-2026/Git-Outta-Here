import React from 'react';
import CoordinatorLayout from '../../components/coordinator/CoordinatorLayout';
import ExtraHoursRequestsPage from '../../components/common/ExtraHours/ExtraHoursRequestsPage';
import { coordinatorService } from '../../services/coordinatorService';

/**
 * Req 84–87: View, search, filter, and approve/reject extra-hours requests.
 */
export default function CoordinatorExtraHoursPage() {
  return (
    <CoordinatorLayout>
      <ExtraHoursRequestsPage
        service={coordinatorService}
        showAdvisorFilter
      />
    </CoordinatorLayout>
  );
}