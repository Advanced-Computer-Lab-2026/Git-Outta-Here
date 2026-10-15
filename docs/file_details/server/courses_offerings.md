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
- `updatePublicationStatus(id, status)`
  - **Logic**: Allows toggling between `draft` and `published`. Blocks "unpublishing" if students are already assigned.
- `createSlot` / `updateSlot`
  - **Logic**: Performs strict validation on time formats (`HH:mm`), days, and room availability. Ensures `groupNumber` is unique within an offering.

### 4. Models
- **`Course.js`**: The master catalog.
  - **Fields**: `courseCode` (unique), `courseName`, `creditHours`, `courseType`, `major`, `recommendedSemester` (array 1-10), `offeringSeason`, `prerequisites`.
- **`CourseOffering.js`**: A specific instance of a course in a term.
  - **Fields**: `course` (ref), `term` (ref), `instructors` (array), `eligibleGroups` (array of major/semester), `publicationStatus` (`draft` | `published`).
- **`CourseSlot.js`**: The actual time/room assignment.
  - **Fields**: `offering` (ref), `term` (ref), `type` (`lecture` | `tutorial` | `lab`), `groupNumber`, `day`, `startTime`, `endTime`, `room`, `maxCapacity`, `assignedCount`.
  - **Virtuals**: `remainingCapacity` (max - assigned).
  - **Constraints**: Index on `{ offering, type, groupNumber }` ensures no duplicate group types.
- **`AcademicTerm.js`**: Defines the academic window.
  - **Fields**: `name`, `status`, `termStart`, `termEnd`, `teachingStart`, `teachingEnd`, `advisingDeadline`, `scheduleSwapDeadline`.

### 5. Utils
- **`csvParser.js`**: (Used via `csv-parser` in controller) logic for transforming CSV rows to MongoDB documents.
