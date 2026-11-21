// Shared formatting for the schedule activity (processing and reopening) pages.

export const EVENT_LABELS = { PROCESSED: 'Processed', REOPENED: 'Reopened' };

export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      });
}

export function formatDay(value) {
  if (!value) return '';
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatRole(role) {
  if (!role) return '';
  return `${role.charAt(0).toUpperCase()}${role.slice(1).toLowerCase()}`;
}
