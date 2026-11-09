import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import CoordinatorLayout from '../../components/coordinator/CoordinatorLayout';
import SlotChangeRequestDetails from '../../components/common/SlotChangeRequests/SlotChangeRequestDetails';
import { coordinatorService } from '../../services/coordinatorService';

/**
 * Req: view the details of one slot change request (current slot vs
 * alternatives, approve/reject with optional note) — rendered as a page.
 * The back control returns to the slot change requests list page.
 */
export default function CoordinatorSlotChangeRequestDetailsPage() {
  const navigate = useNavigate();
  const { requestId } = useParams();

  return (
    <CoordinatorLayout>
      <div className="slot-requests-details-page">
        <div className="slot-requests-details-page__topbar">
          <div className="slot-requests-details-page__topbar-left">
            <button
              type="button"
              className="slot-requests-details-page__back"
              onClick={() => navigate('/coordinator/requests/slot-changes')}
              aria-label="Back to slot change requests"
            >
              <span aria-hidden="true">←</span>
              <span>Back</span>
            </button>
            <span className="slot-requests-details-page__divider" aria-hidden="true" />
            <h1>Slot Change Request Details</h1>
          </div>
        </div>

        <SlotChangeRequestDetails requestId={requestId} service={coordinatorService} />
      </div>
    </CoordinatorLayout>
  );
}
