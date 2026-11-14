import React from 'react';
import { useParams } from 'react-router-dom';
import CoordinatorLayout from '../../components/coordinator/CoordinatorLayout';
import SlotChangeRequestDetails from '../../components/common/SlotChangeRequests/SlotChangeRequestDetails';
import { coordinatorService } from '../../services/coordinatorService';

/**
 * Req: view the details of one slot change request (current slot vs
 * alternatives, approve/reject with optional note) — rendered as a page.
 * The back control returns to the slot change requests list page.
 */
export default function CoordinatorSlotChangeRequestDetailsPage() {
  const { requestId } = useParams();

  return (
    <CoordinatorLayout>
      <SlotChangeRequestDetails requestId={requestId} service={coordinatorService} />
    </CoordinatorLayout>
  );
}
