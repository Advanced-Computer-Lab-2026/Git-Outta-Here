export function formatCurrency(amount, currency = 'USD') {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount);
}

// A GPA is always shown with at least one decimal (4 -> 4.0, 3.7 -> 3.7); a second decimal is kept when there is one (3.85).
// An empty value gives null, and a non-numeric one (such as "N/A") is returned as it is.
export function showGpa(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return value;
  const text = String(Math.round(n * 100) / 100);
  return text.includes('.') ? text : `${text}.0`;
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

const formatTitleWords = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase());

export function formatStudentType(value) {
  if (!value) return '—';
  const normalized = String(value).trim().toUpperCase();
  if (normalized === 'NORMAL') return 'Normal';
  if (normalized === 'ADVISING') return 'Advising';
  return formatTitleWords(normalized);
}

export function formatAcademicStanding(value) {
  if (!value) return '—';
  const normalized = String(value).trim().toUpperCase();
  if (normalized === 'GOOD_ACADEMIC_STANDING') return 'Good Academic Standing';
  if (normalized === 'WARNING') return 'Warning';
  if (normalized === 'PROBATION') return 'Probation';
  return formatTitleWords(normalized);
}

export const GUC_TIME_SLOTS = [
  'First Slot',
  'Second Slot',
  'Third Slot',
  'Fourth Slot',
  'Fifth Slot',
];

/**
 * Converts legacy/numeric slot labels (e.g. "Early Morning", "Afternoon", "Slot 1")
 * into standard GUC terminology ("First Slot" .. "Fifth Slot").
 */
export function formatPreferredSlotLabel(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const normalized = raw.toLowerCase().replace(/\s+/g, ' ');

  if (
    normalized === 'late morning' ||
    normalized === 'second' ||
    normalized === 'second slot' ||
    normalized === '2nd' ||
    normalized === '2nd slot' ||
    normalized === 'slot 2' ||
    normalized === '2' ||
    normalized.startsWith('late morning') ||
    normalized.includes('10:00')
  ) {
    return 'Second Slot';
  }
  if (
    normalized === 'early morning' ||
    normalized === 'morning' ||
    normalized === 'first' ||
    normalized === 'first slot' ||
    normalized === '1st' ||
    normalized === '1st slot' ||
    normalized === 'slot 1' ||
    normalized === '1' ||
    normalized.startsWith('early morning') ||
    normalized.includes('08:15')
  ) {
    return 'First Slot';
  }
  if (
    normalized === 'late afternoon' ||
    normalized === 'fourth' ||
    normalized === 'fourth slot' ||
    normalized === '4th' ||
    normalized === '4th slot' ||
    normalized === 'slot 4' ||
    normalized === '4' ||
    normalized.startsWith('late afternoon') ||
    normalized.includes('13:45')
  ) {
    return 'Fourth Slot';
  }
  if (
    normalized === 'afternoon' ||
    normalized === 'early afternoon' ||
    normalized === 'midday' ||
    normalized === 'third' ||
    normalized === 'third slot' ||
    normalized === '3rd' ||
    normalized === '3rd slot' ||
    normalized === 'slot 3' ||
    normalized === '3' ||
    normalized.startsWith('afternoon') ||
    normalized.startsWith('early afternoon') ||
    normalized.includes('11:45')
  ) {
    return 'Third Slot';
  }
  if (
    normalized === 'evening' ||
    normalized === 'night' ||
    normalized === 'fifth' ||
    normalized === 'fifth slot' ||
    normalized === '5th' ||
    normalized === '5th slot' ||
    normalized === 'slot 5' ||
    normalized === '5' ||
    normalized.startsWith('evening') ||
    normalized.includes('15:45')
  ) {
    return 'Fifth Slot';
  }

  return raw;
}

export function formatPreferredTimeSlots(slots, emptyFallback = 'None') {
  if (!Array.isArray(slots) || slots.length === 0) return emptyFallback;
  const normalized = [...new Set(slots.map(formatPreferredSlotLabel).filter(Boolean))];
  return normalized.length > 0 ? normalized.join(', ') : emptyFallback;
}

// Rooms are stored like "C7.101 LAB" (upper case); users see "C7.101 Lab".
export function formatRoom(room) {
  return String(room ?? '').replace(/\blab\b/gi, 'Lab').replace(/\s+/g, ' ').trim();
}
