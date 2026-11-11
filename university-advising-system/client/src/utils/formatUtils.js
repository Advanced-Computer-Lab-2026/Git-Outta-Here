export function formatCurrency(amount, currency = 'USD') {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount);
}

export function formatGPA(gpa) {
  return Number(gpa).toFixed(2);
}

/**
 * Shortens long multi-part user names to the first two name parts for compact sidebar display.
 */
export function formatSidebarName(name, maxLength = 16) {
  const trimmed = String(name || '').trim().replace(/\s+/g, ' ');
  if (!trimmed || trimmed.length <= maxLength) return trimmed;
  const parts = trimmed.split(' ');
  return parts.length > 2 ? parts.slice(0, 2).join(' ') : trimmed;
}
