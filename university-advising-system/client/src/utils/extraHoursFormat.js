// Shared formatting helpers for the extra-hours flow, so every page shows the same reference and date format.

// Mongo ids are shown as REQ-###### (last six characters), matching the references on the Wallet page.
export function requestRef(id) {
  if (!id) return 'REQ-PENDING';
  return `REQ-${String(id).slice(-6).toUpperCase()}`;
}

export function formatDate(value, withTime = false) {
  if (!value) return '—';
  const opts = { month: 'short', day: 'numeric', year: 'numeric' };
  if (withTime) {
    opts.hour = '2-digit';
    opts.minute = '2-digit';
  }
  return new Date(value).toLocaleDateString('en-US', opts);
}

// Per-course line items for Req 88: credit hours, price per hour and subtotal.
/**
 * The display name of a settlement option, the same on every page and in the CSV export. The stored value stays
 * GATEWAY; students and staff see "Card".
 */
const SETTLEMENT_OPTION_NAMES = { WALLET: 'Wallet', GATEWAY: 'Card', INSTALLMENT: 'Installment', PENDING: 'Pending' };
export function settlementOptionName(option) {
  const key = String(option || '').toUpperCase();
  return SETTLEMENT_OPTION_NAMES[key] || option || '';
}

export function courseLines(request) {
  const subtotals = request?.itemizedCost?.subtotals || [];
  return (request?.courses || []).map((c) => {
    const sub = subtotals.find((s) => s.courseCode === c.courseCode);
    const hours = sub?.creditHours ?? c.creditHours ?? 0;
    const rate = sub?.pricePerHour ?? (c.isRepeated ? 1000 : 800);
    return {
      code: c.courseCode,
      name: c.courseName,
      isRepeated: Boolean(c.isRepeated),
      hours,
      rate,
      subtotal: sub?.subtotal ?? hours * rate
    };
  });
}

/**
 * The status of a financial record (Requirement 98): Awaiting Payment Choice, Paid, Deferred to Next Installment,
 * Failed, Cancelled or Refunded. The server stores it in settlementStatus once a settlement exists. A request that
 * never got one reads as:
 *   Pending (or approved, not yet settled)  -> Awaiting Payment Choice
 *   Withdrawn, cancelled or rejected        -> Cancelled (nothing was paid or deferred)
 */
export function financialStatus(record) {
  if (record?.settlementStatus) return record.settlementStatus;
  const status = String(record?.status || '').toUpperCase();
  if (['WITHDRAWN', 'CANCELLED', 'REJECTED'].includes(status)) return 'Cancelled';
  return 'Awaiting Payment Choice';
}
