# Scheduling & Planning Frontend

This section describes the frontend implementation of the scheduling system, including the weekly calendar views, the advisor's schedule builder, and the student's preference submission.

## Related Files

### 1. Pages
#### Student Views
- **`SchedulePage.jsx`**: The main view for students to see their weekly calendar.
- **`PreferencesPage.jsx`**: Interface for students to submit their preferred days off, time slots, and groups.

#### Advisor Views
- **`ScheduleBuilderPage.jsx`**: The core tool for advisors to manually build and validate schedules for advisees.

### 2. Components
#### `components/schedule/`
- **`WeeklySchedule.jsx`**: A calendar-style visualization of courses across the week.
- **`ScheduleGroup.jsx`**: Component for managing or viewing group-based assignments.
- **`ScheduleSwap.jsx`**: UI for requesting a slot swap with another student.
- **`SlotChangeRequest.jsx`**: Form for requesting a change in a course slot.
- **`ScheduleTemplate.jsx`**: View for selecting or editing schedule patterns.

#### `components/advisor/`
- **`ScheduleBuilder.jsx`**: The interactive logic for picking slots and checking conflicts.
- **`ScheduleValidation.jsx`**: Visual feedback for conflict detection (e.g., room or time clashes).
- **`SlotSelector.jsx`**: Tool for picking a specific slot from an offering.

### 3. Services
- **`scheduleService.js`**: API calls for fetching weekly schedules and assigning groups.
- **`slotChangeService.js`**: API calls for managing slot change requests.
- **`swapService.js`**: API calls for managing swap requests.
- **`templateService.js`**: API calls for managing schedule templates.

### 4. Utils
- **`scheduleUtils.js`**: Helper functions for time calculations, overlap detection, and calendar formatting.

## Functionality
The frontend implements a complex scheduling workflow:
1.  **Visualization**: Using `WeeklySchedule` to render slots from `ProcessedSchedule` data.
2.  **Preference Collection**: Using `PreferencesPage` to gather student needs before the advisor builds the schedule.
3.  **Interactive Building**: The `ScheduleBuilder` allows advisors to drag-and-drop or select slots, calling `scheduleValidationService` on the backend to ensure the resulting plan is valid.
4.  **Modification Flow**: Providing students with a way to request swaps or changes, which are then reviewed by the advisor in the `RequestList`.
