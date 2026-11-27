import React from 'react';
import { useParams } from 'react-router-dom';
import SlotChangeRequestDetails from '../../components/common/SlotChangeRequests/SlotChangeRequestDetails';
import { advisorService } from '../../services/advisorService';

/**
 * Req: view the details of one slot change request (current slot vs alternatives, approve/reject with an
 * optional note), as a page. Same page as the Coordinator's: the shell top bar shows the title and Back.
 */
export default function AdvisorSlotChangeRequestDetailsPage() {
  const { requestId } = useParams();

  return <SlotChangeRequestDetails requestId={requestId} service={advisorService} />;
}
