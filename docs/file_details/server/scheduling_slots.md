# Scheduling & Slot Management
This section covers the complex logic of building schedules, handling conflicts, and managing time slots.

## Related Files

### 1. Routes: `scheduleRoutes.js`, `slotChangeRoutes.js`, `swapRoutes.js`
- **Schedule Routes**:
  - `POST /assign-group` $\rightarrow$ `scheduleController.assignGroup` (Coordinator only)
  - `GET /:studentId/weekly` $\rightarrow$ `scheduleController.getWeeklySchedule`
  - `GET /:studentId/courses` $\rightarrow$ `scheduleController.getRegisteredCourses`
  - `GET /:studentId/courses/:courseCode` $\rightarrow$ `scheduleController.getCourseSlots`
  - `GET /:studentId/swap-eligible-groups` $\rightarrow$ `scheduleController.getSwapEligibleGroups`
- **Slot Change & Swap Routes**: Standard CRUD for managing modification requests.

### 2. Controller: `scheduleController.js`
- `assignGroup(req, res, next)`
  - **Input**: `req.body { studentId, studyGroup, term }`
  - **Logic**: 
    1. Verifies student is `NORMAL`.
    2. Finds a `ScheduleTemplate` matching the student's major, semester, group, and term.
    3. Updates `Student.studyGroup` and upserts a `ProcessedSchedule` with the template's slots.
  - **Returns**: Updated student and schedule object.
- `getWeeklySchedule(req, res, next)`
  - **Input**: `req.params.studentId`
  - **Logic**: 
    1. Verifies the requester is the owner or staff.
    2. For `ADVISING` students, checks if status is `Ready for Student Review` or `Processed`.
  - **Returns**: The latest `ProcessedSchedule`.
- `getRegisteredCourses(req, res, next)`
  - **Logic**: Extracts course codes from `ProcessedSchedule`, fetches full course details from the catalog, and calculates `totalCreditHours`.
- `getSwapEligibleGroups(req, res, next)`
  - **Logic**: 
    1. Restricted to `STUDENT` role.
    2. Compares the student's current courses (sorted) against all other `ScheduleTemplates` in the same term.
    3. Returns groups that have the exact same set of courses.

### 3. Service: `scheduleService.js`
- Currently a placeholder for generation algorithms.

### 4. Models
- `ProcessedSchedule`: Stores the final slot assignments and `scheduleStatus` for a student.
- `ScheduleTemplate`: Defines a reusable set of slots for a specific major/semester/group.
- `SlotChangeRequest` & `SwapRequest`: Track modification requests.

## Functionality
The core engine of the system:
- **Schedule Generation**: Creating a conflict-free weekly schedule for students.
- **Validation**: Ensuring no overlapping classes.
- **Slot Modification**: Handling requests to change a course time slot.
- **Student Swaps**: Managing the process where two students exchange slots.
- **Templates**: Creating reusable schedule patterns to speed up the advising process.
