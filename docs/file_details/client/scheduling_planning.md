# Scheduling & Academic Planning
This section covers the most complex part of the client: building schedules, visualizing the weekly plan, and requesting changes.

## Related Files

### 1. Services: `scheduleService.js`, `slotChangeService.js`, `swapService.js`
Abstraction over the backend scheduling API.
- **`scheduleService`**:
  - `getMySchedule(termId)` $\rightarrow$ `GET /schedules/my?termId=...`
  - `generateSchedule(data)` $\rightarrow$ `POST /schedules/generate`
- **`slotChangeService`**:
  - `requestChange(data)` $\rightarrow$ `POST /slot-changes`
  - `getAll()` $\rightarrow$ `GET /slot-changes`
- **`swapService`**:
  - `createSwapRequest(data)` $\rightarrow$ `POST /swaps`
  - `getPendingSwaps()` $\rightarrow$ `GET /swaps/pending`

### 2. Utility: `scheduleUtils.js`
Provides pure logic for client-side validation.
- `checkScheduleConflict(slotA, slotB)`: Returns `true` if two slots are on the same day and their time ranges overlap.

### 3. Components & Pages
- **`ScheduleBuilder.jsx`**: The interactive advisor tool for constructing a student's weekly plan.
- **`WeeklySchedule.jsx`**: A grid-based visualization of the timetable.
- **`SlotChangeRequest.jsx`**: The form used by students to propose a new time slot.
- **`ScheduleSwap.jsx`**: The interface for initiating and accepting slot swaps with other students.

## Functionality
Provides the visual tools for time management:
- **Interactive Builder**: Allowing advisors to drag/drop or select slots for students.
- **Calendar Visualization**: Rendering the weekly academic grid for students.
- **Conflict UI**: Highlighting overlapping courses during the building process using `checkScheduleConflict`.
- **Change Requests**: Forms for students to request a slot change or a swap with a peer.
- **Templates**: Selecting pre-defined schedule patterns to populate a student's plan.
