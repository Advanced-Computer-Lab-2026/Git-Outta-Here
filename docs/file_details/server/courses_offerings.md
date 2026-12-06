# Academic Catalog & Term Management

This section describes the logic for managing the university's course catalog, the creation of academic terms, and the specific course offerings and time slots available within those terms.

## Related Files

### 1. Routes
#### `courseRoutes.js`
Handles the global course catalog.
- `POST /import-csv` $\rightarrow$ `courseController.importCSV` (Handles bulk upload via Multer)
- `GET /` $\rightarrow$ `courseController.getAll` (Filters by `includeInactive` query)
- `GET /:id` $\rightarrow$ `courseController.getById`
- `POST /` $\rightarrow$ `courseController.create`
- `PUT /:id` $\rightarrow$ `courseController.update`
- `DELETE /:id` $\rightarrow$ `courseController.remove`

#### `offeringRoutes.js`
**Administrator-only endpoints** for managing specific course deliveries in a term.
- `POST /` $\rightarrow$ `offeringController.createOffering`
- `GET /` $\rightarrow$ `offeringController.getOfferings` (Query: `termId`, `status`)
- `GET /:id` $\rightarrow$ `offeringController.getOfferingById`
- `GET /:id/slots` $\rightarrow$ `offeringController.getOfferingSlots`
- `POST /:id/slots` $\rightarrow$ `offeringController.createSlot`
- `DELETE /:id` $\rightarrow$ `offeringController.deleteOffering`
- `DELETE /:id/slots/:slotId` $\rightarrow$ `offeringController.deleteSlot`
- `PATCH /:id/publish` (or `/publication`) $\rightarrow$ `offeringController.togglePublicationStatus`
- `PUT /:id` $\rightarrow$ `offeringController.updateOffering`
- `PUT /:id/slots/:slotId` $\rightarrow$ `offeringController.updateSlot`

### 2. Controllers
#### `courseController.js`
- `importCSV(req, res, next)`
  - **Logic**:
    1. Uses `csv-parser` to stream the uploaded file.
    2. **Strict Validation**: Validates `courseCode`, `courseName`, `creditHours`, `courseType` (core/elective/huma), `recommendedSemesters` (1-10), `offeringSeason` (Winter/Spring/Summer), `faculty`, and `major` (CS/DMET/BOTH).
    3. **Bulk Upsert**: Uses MongoDB `bulkWrite` to either insert new courses or update existing ones based on `courseCode`.
- `getAll`, `getById`, `create`, `update`, `remove`
  - **Standard CRUD**: Manages the `Course` model with checks for unique `courseCode`.

#### `offeringController.js`
- **Helper**: Uses a `handle` wrapper to standardize responses (`{ success: true, data }`) and handle `ServiceError` exceptions.
- **Methods**: Simply delegates request payloads to `offeringService`.

#### `termController.js` (Req. 16, 17, 129)
CRUD of academic terms with date checks and unique names. A Summer name sets `termType` and requires the credit-hour limit and the voting and registration settings (`summerRules.buildSettings`); settings lock after votes or publication, and a Summer term with registrations or published offerings cannot be deleted. See [summer_term.md](summer_term.md).

### 3. Service: `offeringService.js`
The "Brain" of the offering and slotting logic.
- `createOffering(body, userId)`
  - **Logic**: 
    1. **Payload Normalization**: Validates `courseId`, `termId`, instructors, eligible groups, and slot data.
    2. **Validation**: Ensures course and term exist; checks that the course isn't already offered in that term.
    3. **Conflict Detection**: 
       - Checks for room double-booking *inside* the new offering.
       - Checks for room clashes against *all other existing slots* in the same academic term.
    4. **Atomic-like Creation**: Creates `CourseOffering` and `CourseSlot` records. If slot insertion fails, it cleans up the offering.
- `listOfferings({ termId, status })`
  - **Logic**: Fetches offerings for a term, filters by active courses, and calculates a **Capacity Summary** (total capacity, assigned count, remaining seats) for each offering.
- `deleteOffering(id)`
  - **Logic**: Blocks deletion if any slot has `assignedCount > 0`.
- `updatePublicationStatus(id, status, { minEnrollment })`
  - **Logic**: Allows toggling between `draft` and `published`. Blocks "unpublishing" if students are already assigned. Summer offerings follow their own rules (voting-list lock, enough votes, minimum enrolment, no change under registered students): see [summer_term.md](summer_term.md).
- `createSlot` / `updateSlot`
  - **Logic**: Performs strict validation on time formats (`HH:mm`), days, and room availability. Each group gets the number of slots of a type its contact hours need, no more: `slotsPerGroup(course)` gives one slot per 2 contact hours, rounded up (German, 4 tutorial hours, takes 2 tutorials per group; a 2-hour lecture takes 1). A slot past that count, or an edit that moves a slot into a full group, is a `409`. `createOffering` applies the same cap to the submitted slots. Courses with no contact hours use the default credit-hour split; a course with none at all gets one lecture.

### 4. Models
- **`Course.js`**: The master catalog.
  - **Fields**: `courseCode` (unique), `courseName`, `creditHours`, `courseType`, `major`, `recommendedSemester` (array 1-10), `offeringSeason`, `prerequisites`, `lectureHours`, `tutorialHours`, `labHours` (contact hours; their total cannot exceed `creditHours`).
- **`CourseOffering.js`**: A specific instance of a course in a term.
  - **Fields**: `course` (ref), `term` (ref), `instructors` (array), `eligibleGroups` (array of major/semester), `publicationStatus` (`draft` | `published` | `cancelled`, the last set by Summer finalization), `minEnrollment` (Summer).
- **`CourseSlot.js`**: The actual time/room assignment.
  - **Fields**: `offering` (ref), `term` (ref), `type` (`lecture` | `tutorial` | `lab`), `groupNumber`, `day`, `startTime`, `endTime`, `room`, `maxCapacity`, `assignedCount`.
  - **Virtuals**: `remainingCapacity` (max - assigned).
  - **Constraints**: Non-unique index on `{ offering, type, groupNumber }` for lookups. A group may hold several slots of one type; `offeringService` caps the count. `config/db.js` and the seed run `CourseSlot.syncIndexes()` so databases made under the old one-slot-per-group unique index lose it.
- **`AcademicTerm.js`**: Defines the academic window.
  - **Fields**: `name`, `status`, `termStart`, `termEnd`, `teachingStart`, `teachingEnd`, `advisingDeadline`, `scheduleSwapDeadline`, `termType` (`REGULAR` | `SUMMER`), `maxSummerCreditHours`, `summer` (voting and registration settings and notice stamps).

### 5. Utils
- **`utils/slotRequirements.js`**: `slotsForHours` and `requiredSlotCounts`: one slot per 2 contact hours, rounded up. Shared by the offering cap, the advising validation and the group schedules.
- **`utils/slotLinking.js`** (seed only): links schedule and template slot copies to their `CourseSlot` by term, course, type, group, day and start time. It falls back to term, course, type and group only when that group has a single slot of the type.
