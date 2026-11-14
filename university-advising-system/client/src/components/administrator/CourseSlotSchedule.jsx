import React from 'react';

export const DAYS = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];

export const SCHEDULE_SLOTS = [
  { slotNum: 1, label: 'Slot 1', startTime: '08:15', endTime: '09:45', time: '08:15 – 09:45' },
  { slotNum: 2, label: 'Slot 2', startTime: '10:00', endTime: '11:30', time: '10:00 – 11:30' },
  { slotNum: 3, label: 'Slot 3', startTime: '11:45', endTime: '13:15', time: '11:45 – 13:15' },
  { slotNum: 4, label: 'Slot 4', startTime: '13:45', endTime: '15:15', time: '13:45 – 15:15' },
  { slotNum: 5, label: 'Slot 5', startTime: '15:45', endTime: '17:15', time: '15:45 – 17:15' },
];

/**
 * Maps a slot's startTime to one of the 5 standard university timetable slots (1..5).
 */
export function getSlotNumber(slot) {
  if (slot?.slotNumber && Number(slot.slotNumber) >= 1 && Number(slot.slotNumber) <= 5) {
    return Number(slot.slotNumber);
  }
  const startTime = slot?.startTime;
  if (!startTime) return 1;

  const [hours, mins] = String(startTime).split(':').map(Number);
  if (Number.isNaN(hours)) return 1;
  const minutes = hours * 60 + (Number.isNaN(mins) ? 0 : mins);

  // Slot 1: ~08:15 (e.g. before 10:00)
  if (minutes < 10 * 60) return 1;
  // Slot 2: ~10:00 - 11:30 (e.g. before 11:40)
  if (minutes < 11 * 60 + 40) return 2;
  // Slot 3: ~11:45 - 13:15 (e.g. before 13:30)
  if (minutes < 13 * 60 + 30) return 3;
  // Slot 4: ~13:45 - 15:15 (e.g. before 15:30)
  if (minutes < 15 * 60 + 30) return 4;
  // Slot 5: ~15:45 - 17:15 (15:30 onwards)
  return 5;
}

/**
 * Weekly schedule grid displaying course slots:
 * - Days listed vertically (rows: Saturday through Thursday)
 * - 5 Slots listed horizontally (columns: Slot 1 to Slot 5)
 * - Displayed info: Slot Type, Group Number, Location, Capacity
 * - Overlapping slots in the same day and slot are listed under each other
 * - Clicking a slot triggers onSlotClick to edit
 * - Hovering over a slot cell reveals a plus sign (+) to add a slot with default timing
 */
export default function CourseSlotSchedule({
  slots = [],
  onSlotClick,
  onAddSlot,
  onSlotDelete,
}) {
  const safeSlots = Array.isArray(slots) ? slots : [];

  // Group slots by Day and Slot Number
  const slotMap = {};
  safeSlots.forEach((slot) => {
    if (!slot) return;
    const rawDay = slot.day || '';
    const day = rawDay ? rawDay.charAt(0).toUpperCase() + rawDay.slice(1).toLowerCase() : 'Sunday';
    const slotNum = getSlotNumber(slot);
    const key = `${day}-${slotNum}`;
    if (!slotMap[key]) {
      slotMap[key] = [];
    }
    slotMap[key].push(slot);
  });

  return (
    <div className="admin-slot-schedule">
      <div className="admin-slot-schedule__scroll">
        <table className="admin-slot-schedule__table" role="grid" aria-label="Course Slots Schedule">
          <thead>
            <tr>
              <th scope="col" className="admin-slot-schedule__corner-header">
                Day \ Slot
              </th>
              {SCHEDULE_SLOTS.map((s) => (
                <th key={s.slotNum} scope="col" className="admin-slot-schedule__col-header">
                  <div className="admin-slot-schedule__slot-title">{s.label}</div>
                  <div className="admin-slot-schedule__slot-timing">{s.time}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DAYS.map((day) => (
              <tr key={day} className="admin-slot-schedule__row">
                <th scope="row" className="admin-slot-schedule__row-header">
                  {day}
                </th>
                {SCHEDULE_SLOTS.map((s) => {
                  const key = `${day}-${s.slotNum}`;
                  const cellSlots = slotMap[key] || [];

                  return (
                    <td
                      key={key}
                      className={`admin-slot-schedule__cell ${cellSlots.length > 0 ? 'is-occupied' : 'is-empty'}`}
                    >
                      {cellSlots.length === 0 ? (
                        <div
                          className="admin-slot-schedule__empty-cell"
                          onClick={() => onAddSlot && onAddSlot(day, s)}
                          role={onAddSlot ? 'button' : undefined}
                          tabIndex={onAddSlot ? 0 : undefined}
                          title={onAddSlot ? `Hover & click + to add slot on ${day} (${s.time})` : undefined}
                          onKeyDown={(e) => {
                            if ((e.key === 'Enter' || e.key === ' ') && onAddSlot) {
                              e.preventDefault();
                              onAddSlot(day, s);
                            }
                          }}
                        >
                          <span className="admin-slot-schedule__dash" aria-hidden="true">—</span>
                          {onAddSlot && (
                            <button
                              type="button"
                              className="admin-slot-schedule__add-btn admin-slot-schedule__add-btn--empty"
                              aria-label={`Add slot on ${day} ${s.label}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onAddSlot(day, s);
                              }}
                            >
                              <span className="admin-slot-schedule__plus-icon" aria-hidden="true">+</span>
                              <span>Add Slot</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="admin-slot-schedule__stack">
                          {cellSlots.map((slot, index) => {
                            const slotId = slot._id || slot.id || `slot-${day}-${s.slotNum}-${index}`;
                            const type = String(slot.type || 'lecture').toLowerCase();
                            const groupNum = slot.groupNumber !== undefined ? slot.groupNumber : (slot.group || 1);
                            const capacity = slot.maxCapacity !== undefined ? slot.maxCapacity : (slot.capacity || 0);
                            const assigned = slot.assignedCount || 0;

                            const extraState = [
                              slot.isCurrent ? 'is-current-slot' : '',
                              slot.isSelected ? 'is-selected-slot' : '',
                              slot.isBlocked ? 'is-blocked-slot' : '',
                              slot.isSelectable ? 'is-selectable-slot' : '',
                            ].filter(Boolean).join(' ');

                            return (
                              <div
                                key={slotId}
                                className={`admin-slot-schedule__card is-${type}${extraState ? ` ${extraState}` : ''}`}
                                onClick={() => onSlotClick && onSlotClick(slot)}
                                onKeyDown={(e) => {
                                  if ((e.key === 'Enter' || e.key === ' ') && onSlotClick) {
                                    e.preventDefault();
                                    onSlotClick(slot);
                                  }
                                }}
                                role="button"
                                tabIndex={0}
                                title={
                                  slot.isCurrent
                                    ? 'Currently assigned slot'
                                    : slot.isBlocked
                                      ? (slot.hasClash ? `Clashes with ${slot.clashWith}` : 'Full — no seats left')
                                      : slot.isSelectable
                                        ? `Click to select group ${groupNum} as the replacement slot`
                                        : 'Click to edit this slot'
                                }
                              >
                                <div className="admin-slot-schedule__card-header">
                                  <span className={`admin-slot-schedule__type-badge is-${type}`}>
                                    {type.charAt(0).toUpperCase() + type.slice(1)}
                                  </span>
                                  <span className="admin-slot-schedule__group-badge">
                                    Group {groupNum}
                                  </span>
                                  {slot.historyLabel && (
                                    <span className="slot-details__history-badge">
                                      {slot.historyLabel}
                                    </span>
                                  )}
                                  {onSlotDelete && (
                                    <button
                                      type="button"
                                      className="admin-slot-schedule__card-delete"
                                      title="Delete slot"
                                      aria-label={`Delete ${type} group ${groupNum}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onSlotDelete(slotId);
                                      }}
                                    >
                                      ×
                                    </button>
                                  )}
                                </div>

                                <div className="admin-slot-schedule__card-row admin-slot-schedule__card-row--location">
                                  <span className="admin-slot-schedule__label">Location:</span>
                                  <span className="admin-slot-schedule__value">{slot.room || 'TBD'}</span>
                                </div>

                                <div className="admin-slot-schedule__card-row admin-slot-schedule__card-row--capacity">
                                  <span className="admin-slot-schedule__label">Capacity:</span>
                                  <span className="admin-slot-schedule__value">
                                    {assigned > 0 ? `${assigned} / ${capacity}` : capacity}
                                  </span>
                                </div>
                              </div>
                            );
                          })}

                          {onAddSlot && (
                            <button
                              type="button"
                              className="admin-slot-schedule__add-btn admin-slot-schedule__add-btn--occupied"
                              aria-label={`Add another slot on ${day} ${s.label}`}
                              title={`Add another slot on ${day} (${s.time})`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onAddSlot(day, s);
                              }}
                            >
                              <span className="admin-slot-schedule__plus-icon" aria-hidden="true">+</span>
                              <span>Add Slot</span>
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
