// Shared data and formatting for the student Wallet pages (Req 89-94).
import { useCallback, useEffect, useState } from 'react';
import api from '../../../services/api';
import extraHoursService from '../../../services/extraHoursService';
import { formatDate, requestRef } from '../../../utils/extraHoursFormat';

const PAID = 'Paid';
const DEFERRED = 'Deferred to Next Installment';
const REFUNDED = 'Refunded';

// Req 90: an approved request waits for the student until it is paid or deferred. A failed card payment
// (Req 93) still waits, so it stays in the list with a Retry action.
export function needsSettlement(request) {
  return request?.status === 'APPROVED' && ![PAID, DEFERRED, REFUNDED, 'Cancelled'].includes(request.settlementStatus);
}

// The gateway's reason for the latest failed payment, from the request's decision history.
export function failureReason(request) {
  if (request?.settlementStatus !== 'Failed') return null;
  const entry = [...(request.decisionHistory || [])].reverse().find((item) => item.action === 'PAYMENT_FAILED');
  return entry?.note || 'The last card payment did not go through.';
}

// Wallet refunds store the request id; wallet payments store "Extra Hours Payment: Request #<id>".
export function relatedRequestId(transaction) {
  const match = String(transaction?.relatedRequest || '').match(/[0-9a-f]{24}/i);
  return match ? match[0] : null;
}

export function isCredit(transaction) {
  return transaction?.type === 'refund';
}

export function money(value) {
  return `EGP ${Number(value || 0).toLocaleString()}`;
}

export function courseCodes(request) {
  return (request?.courses || []).map((course) => course.courseCode).filter(Boolean).join(', ');
}

export function hoursLabel(hours) {
  const value = Number(hours) || 0;
  return `${value} ${value === 1 ? 'hour' : 'hours'}`;
}

/** Which document a settled record has (Req 94). A deferral is never called a receipt. */
export function documentLabel(status) {
  if (status === PAID) return 'Payment receipt';
  if (status === DEFERRED) return 'Deferred-payment confirmation';
  if (status === REFUNDED) return 'Refund record';
  return null;
}

export function canDownload(status) {
  return status === PAID || status === DEFERRED || status === REFUNDED;
}

const METHOD_LABELS = {
  WALLET: 'Wallet',
  GATEWAY: 'Card',
  INSTALLMENT: 'Next University Installment',
};

// How the pages name the payment method: "Wallet" or "Card". The card's last four digits appear only on the receipt PDF.
function methodLabel(record) {
  return METHOD_LABELS[record.settlementOption] || record.settlementOptionLabel;
}

/**
 * The document the receipt dialog shows, built from a settlement record of GET /extra-hours/my/settlements.
 * A refund record is dated on the refund and names the wallet it went back to.
 */
export function documentFromSettlement(record) {
  if (!record) return null;
  const status = record.settlementStatus;
  const refund = (record.refundHistory || [])[record.refundHistory?.length - 1];
  const type = status === PAID ? 'PAID' : status === DEFERRED ? 'DEFERRED' : 'REFUNDED';
  return {
    type,
    reference: record.reference,
    amount: record.amount,
    term: record.termName,
    hours: record.requestedCreditHours,
    courses: record.courses || [],
    requestId: record._id,
    method: type === 'REFUNDED' ? 'Wallet' : methodLabel(record),
    date: type === 'REFUNDED' ? refund?.refundedAt || record.settledAt : record.settledAt,
  };
}

export function isDocumentRecord(record) {
  return Boolean(documentLabel(record?.settlementStatus));
}

/** Paid by card (Req 93). A card payment never touches the wallet, so it has no wallet transaction. */
export function isCardPayment(record) {
  return record?.settlementOption === 'GATEWAY' && [PAID, REFUNDED].includes(record.settlementStatus);
}

/** Deferred to the next installment (Req 92), still owed or later cancelled. */
export function isDeferral(record) {
  return record?.settlementOption === 'INSTALLMENT' || record?.settlementStatus === DEFERRED;
}

/**
 * The installment a deferred fee is added to, named after the next regular term: Winter 2026 -> "Spring 2027
 * installment", Spring 2026 or Summer 2026 -> "Winter 2026 installment". Summer is skipped because it is not a
 * regular tuition term. Assumes Winter is the first term of the academic year (Winter 2026 starts in autumn 2026).
 * An unrecognised term name falls back to "Next university installment".
 */
export function installmentName(termName) {
  const match = String(termName || '').match(/^(Winter|Spring|Summer)\s+(\d{4})$/i);
  if (!match) return 'Next university installment';
  const season = match[1].toLowerCase();
  const year = Number(match[2]);
  return season === 'winter' ? `Spring ${year + 1} installment` : `Winter ${year} installment`;
}

export function isOpenDeferral(record) {
  return record?.settlementStatus === DEFERRED;
}

/**
 * The payment receipt of a paid request. A request refunded later keeps its receipt for the payment row, dated on
 * the payment; its PDF is asked for with document=receipt, since the server's default for it is the refund record.
 */
export function receiptFromSettlement(record) {
  if (!record) return null;
  return {
    ...documentFromSettlement(record),
    type: 'PAID',
    method: methodLabel(record),
    date: record.settledAt,
    downloadKind: record.settlementStatus === REFUNDED ? 'receipt' : undefined,
  };
}

/** One-line description of a wallet transaction: the request reference, its courses and term. */
export function transactionDescription(transaction, request) {
  if (!request) {
    const id = relatedRequestId(transaction);
    return id ? requestRef(id) : String(transaction?.relatedRequest || 'Wallet transaction');
  }
  return [requestRef(request._id), courseCodes(request), request.term?.name].filter(Boolean).join(' · ');
}

export { formatDate, requestRef };

/**
 * Loads the wallet (balance and transactions), the student's extra-hours requests and, when asked, the
 * settlement records. A source that fails is reported in `error`; the others still show.
 */
export function useWalletData({ studentId, ready, withSettlements = false }) {
  const [state, setState] = useState({
    loading: true,
    error: '',
    wallet: null,
    requests: [],
    settlements: [],
  });

  const load = useCallback(async () => {
    if (!ready) return;
    setState((prev) => ({ ...prev, error: '' }));
    const [walletRes, requestsRes, settlementsRes] = await Promise.allSettled([
      studentId ? api.get(`/wallet/history/${studentId}`) : Promise.reject(new Error('No student id')),
      extraHoursService.getMyRequests(),
      withSettlements ? extraHoursService.getMySettlements() : Promise.resolve(null),
    ]);
    const failed = [walletRes, requestsRes, settlementsRes].some((res) => res.status === 'rejected');
    setState((prev) => ({
      loading: false,
      error: failed ? "Some of your wallet records couldn't be loaded. Check your connection and try again." : '',
      wallet: walletRes.status === 'fulfilled' ? walletRes.value.data?.data || null : prev.wallet,
      requests: requestsRes.status === 'fulfilled' ? requestsRes.value?.data?.requests || [] : prev.requests,
      settlements: settlementsRes.status === 'fulfilled' && settlementsRes.value
        ? settlementsRes.value.data || []
        : prev.settlements,
    }));
  }, [ready, studentId, withSettlements]);

  useEffect(() => {
    load();
  }, [load]);

  return { ...state, reload: load };
}
