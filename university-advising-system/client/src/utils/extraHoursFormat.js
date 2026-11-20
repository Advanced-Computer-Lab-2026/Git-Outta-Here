// Shared formatting helpers for the extra-hours flow, so every page shows the same reference and date format.

// Black / red / gold stripe from the student dashboard card (.profile-dossier__stripe).
// Place it as the first child of a card that has position: relative.
export const topStripeStyle = (radius = 14) => ({
  position: 'absolute',
  top: 0,
  left: 0,
  right: 0,
  height: 3,
  borderRadius: `${radius - 1}px ${radius - 1}px 0 0`,
  background: 'linear-gradient(90deg, #171717 0%, #171717 33.33%, #b91c1c 33.33%, #b91c1c 66.66%, #e2be42 66.66%, #e2be42 100%)'
});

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
