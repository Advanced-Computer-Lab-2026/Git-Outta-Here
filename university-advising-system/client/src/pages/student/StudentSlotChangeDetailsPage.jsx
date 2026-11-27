import React, { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { scheduleService } from '../../services/scheduleService';
import SlotChangeRequestDetails from '../../components/common/SlotChangeRequests/SlotChangeRequestDetails';
import ConfirmDialog from '../../components/common/ConfirmDialog/ConfirmDialog';
import { useToast } from '../../context/ToastContext';

// Reqs 41, 42: one of the student's own slot-change requests, in the same view the advisor and the coordinator have: the
// request in an account card and the weekly timetable with the slots in question (the current slot, the other groups,
// and the previous and approved slots once answered). It is read-only; a pending request can be withdrawn.
export default function StudentSlotChangeDetailsPage() {
  const { requestId } = useParams();
  const { showSuccess, showError } = useToast();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  // Bumped after a withdrawal so the details load again.
  const [reloadKey, setReloadKey] = useState(0);

  const service = useMemo(() => ({ getSlotChangeRequestDetails: scheduleService.getMySlotRequestDetails }), []);

  const withdraw = async () => {
    setBusy(true);
    try {
      await scheduleService.withdrawSlotRequest(requestId);
      setConfirming(false);
      showSuccess('The request was withdrawn and your slot stays as it is. You can request a change again.', 'Request withdrawn');
      setReloadKey((key) => key + 1);
    } catch (err) {
      setConfirming(false);
      showError(err.response?.data?.message || 'The request could not be withdrawn. Try again in a moment.', 'Withdraw failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SlotChangeRequestDetails
        key={reloadKey}
        requestId={requestId}
        service={service}
        readOnly
        studentActions={(
          <button type="button" className="slot-request__btn slot-request__btn--withdraw" disabled={busy} onClick={() => setConfirming(true)}>
            Withdraw Request
          </button>
        )}
      />
      {confirming && (
        <ConfirmDialog
          idPrefix="withdraw-slot-request"
          eyebrow="Slot Change Request"
          title="Withdraw this request?"
          description="Your request will be withdrawn and your slot stays as it is. You can request a change again."
          tone="danger"
          confirmLabel={busy ? 'Withdrawing…' : 'Withdraw'}
          busy={busy}
          onCancel={() => setConfirming(false)}
          onConfirm={withdraw}
        />
      )}
    </>
  );
}
