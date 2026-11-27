// Requirements 57, 62: the student's scheduling preferences, shown on the builder's weekly grids
// Turns the GET /advisors/scheduling-preferences response into what the Slots page needs: whether each
// day and each time slot is preferred or avoided (a green or red line on the grid's axes), whether a
// slot's group is one the student prefers (a star beside the group number), their ideal days off (a
// "Day off" label under the day name), and for the ? popover their priority order, note and the time the
// preferences were last updated (the server returns the latest submitted record). Avoided days are the
// preferred days off and the avoided days; preferred days are the days they prefer to attend.
import { GRID_SLOTS } from '../../schedule/TemplateGrid';
import { formatPreferredSlotLabel } from '../../../utils/formatUtils';

// formatPreferredSlotLabel turns "Slot 1", "1st", "08:15" ... into "First Slot" ... "Fifth Slot".
// Day-specific values ("Wednesday - First Slot") do not map to a whole column and are left out.
const SLOT_LABELS = ['First Slot', 'Second Slot', 'Third Slot', 'Fourth Slot', 'Fifth Slot'];

const list = (values) => (Array.isArray(values) ? values : []);

const slotIndexes = (values) => new Set(
  list(values).map((v) => SLOT_LABELS.indexOf(formatPreferredSlotLabel(v))).filter((i) => i >= 0)
);

const days = (values) => new Set(list(values).map((d) => String(d).trim()).filter(Boolean));

/**
 * @param {object|null} response  unwrapped scheduling-preferences response
 * @returns {null | { day(day), time(startTime), preferredGroup(groupNumber), priorities: string[], daysOff: string[], groups: string[],
 *   note: string, updatedAt: string|null }}
 *   day() and time() return 'preferred', 'avoided' or null.
 */
export default function preferenceMarks(response) {
  const prefs = response?.hasSubmittedPreferences ? response.preferences : null;
  if (!prefs) return null;

  const daysOff = days(prefs.preferredDaysOff);
  const avoidedDays = new Set([...daysOff, ...days(prefs.avoidedDays)]);
  const preferredDays = days(prefs.preferredDaysToAttend);
  const preferredTimes = slotIndexes(prefs.preferredTimeSlots);
  const avoidedTimes = slotIndexes(prefs.avoidedTimeRanges);
  const indexOf = (startTime) => GRID_SLOTS.findIndex((row) => row.start === startTime);

  // Avoided wins when a value is listed as both.
  const day = (d) => {
    if (avoidedDays.has(d)) return 'avoided';
    return preferredDays.has(d) ? 'preferred' : null;
  };
  const time = (startTime) => {
    const i = indexOf(startTime);
    if (avoidedTimes.has(i)) return 'avoided';
    return preferredTimes.has(i) ? 'preferred' : null;
  };

  // Preferred groups are stored as labels ("Group 3") or plain numbers ("3"); a slot matches on the number.
  const groupNumbers = new Set(
    list(prefs.preferredGroups).map((g) => String(g).match(/\d+/)?.[0]).filter(Boolean).map(Number)
  );
  const preferredGroup = (groupNumber) => groupNumbers.has(Number(groupNumber));

  const note = String(prefs.notes || '').trim();
  return {
    day,
    time,
    preferredGroup,
    priorities: list(prefs.priorityOrder).map((p) => String(p).trim()).filter(Boolean),
    daysOff: [...daysOff],
    groups: list(prefs.preferredGroups).map((g) => String(g).trim()).filter(Boolean),
    note: note && note !== 'None' ? note : '',
    updatedAt: response.lastUpdated || null,
  };
}
