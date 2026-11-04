import SlotChangeRequestsPage from '../../components/common/SlotChangeRequests/SlotChangeRequestsPage';
import { advisorService } from '../../services/advisorService';

/**
 * Req: view / search / filter slot-change requests from the advisor's own
 * assigned advising students. Server-side scoping means no advisor filter
 * here — the backend only returns requests for this advisor's advisees.
 */
export default function AdvisorSlotChangeRequestsPage() {
  return <SlotChangeRequestsPage service={advisorService} />;
}
