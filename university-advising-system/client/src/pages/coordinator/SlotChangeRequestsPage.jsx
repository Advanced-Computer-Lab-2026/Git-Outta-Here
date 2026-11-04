import React from 'react';
import CoordinatorLayout from '../../components/coordinator/CoordinatorLayout';
import SlotChangeRequestsPage from '../../components/common/SlotChangeRequests/SlotChangeRequestsPage';
import { coordinatorService } from '../../services/coordinatorService';

/**
 * Req: view / search / filter advising-student slot-change requests.
 * Coordinators see requests from ALL advising students, and get the advisor
 * filter. The advisor dropdown is populated lazily by the page itself.
 */
export default function CoordinatorSlotChangeRequestsPage() {
  return (
    <CoordinatorLayout>
      <SlotChangeRequestsPage
        service={coordinatorService}
        showAdvisorFilter
      />
    </CoordinatorLayout>
  );
}
