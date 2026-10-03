# Course & Offering Management
This section covers how academic courses are defined, offered per term, and imported.

## Related Files

### 1. Routes: `courseRoutes.js` & `offeringRoutes.js`
- **Course Routes**: Standard CRUD for the master catalog.
  - `GET /` $\rightarrow$ `courseController.getAll`
  - `GET /:id` $\rightarrow$ `courseController.getById`
  - `POST /` $\rightarrow$ `courseController.create`
  - `PUT /:id` $\rightarrow$ `courseController.update`
  - `DELETE /:id` $\rightarrow$ `courseController.remove`
- **Offering Routes** (Admin Only):
  - `POST /` $\rightarrow$ `offeringController.createOffering`
  - `GET /` $\rightarrow$ `offeringController.getOfferings`
  - `GET /:id` $\rightarrow$ `offeringController.getOfferingById`
  - `DELETE /:id` $\rightarrow$ `offeringController.deleteOffering`
  - `DELETE /:id/slots/:slotId` $\rightarrow$ `offeringController.deleteSlot`
  - `PATCH /:id/publish` $\rightarrow$ `offeringController.togglePublicationStatus`
  - `PUT /:id` $\rightarrow$ `offeringController.updateOffering`
  - `PUT /:id/slots/:slotId` $\rightarrow$ `offeringController.updateSlot`

### 2. Controller: `courseController.js`
- `getAll(req, res, next)`
  - **Action**: Finds all courses where `status === 'ACTIVE'`.
  - **Returns**: `200 OK` with list of active courses.
- `create(req, res, next)`
  - **Input**: `req.body { courseCode, courseName, creditHours, courseType }`
  - **Logic**: Checks for existing `courseCode` to prevent duplicates.
  - **Returns**: `201 Created` with the new course object.

### 3. Controller: `offeringController.js`
Uses a `handle` wrapper to process service calls.
- `createOffering` $\rightarrow$ Calls `offeringService.createOffering`
- `getOfferings` $\rightarrow$ Calls `offeringService.listOfferings`
- `togglePublicationStatus` $\rightarrow$ Calls `offeringService.updatePublicationStatus`
- `updateSlot` $\rightarrow$ Calls `offeringService.updateSlot` (Handles room and group conflicts).

### 4. Service: `offeringService.js`
Core business logic for course offerings.
- `async createOffering(body, userId)`
  - **Input**: `(Object, ObjectId)`
  - **Logic**:
    1. `normalizePayload(body)`: Validates types, time formats (HH:mm), and required fields.
    2. **Room Clash Check**: Verifies that the requested room isn't double-booked within the same offering or against other offerings in the same term.
    3. **Atomicity**: Creates the `CourseOffering` and `CourseSlot` records; deletes both if one fails.
  - **Returns**: Full offering details including slot summary.
- `async listOfferings({ termId, status })`
  - **Logic**: Fetches offerings for a term, calculates capacity summaries (assigned vs remaining) for each.
  - **Returns**: List of offerings sorted by course code.
- `async deleteOffering(id)`
  - **Logic**: Blocks deletion if any slot has `assignedCount > 0`.
- `async updateSlot(offeringId, slotId, updateData)`
  - **Logic**: Performs capacity checks (cannot reduce below current assignment) and room overlap checks.

### 5. Models: `Course.js` & `CourseOffering.js`
- **Course**: `courseCode` (Unique), `courseName`, `creditHours`, `courseType` (core, elective, huma), `recommendedSemesters` (1-10).
- **CourseOffering**: `course` (Ref), `term` (Ref), `instructors` (Array), `eligibleGroups` (Major + Semester), `publicationStatus` (draft, published).
- **Constraint**: Unique index on `{ course: 1, term: 1 }` (A course is offered at most once per term).

## Functionality
Manages the academic catalog:
- **Course Catalog**: Creating and maintaining the master list of all courses.
- **Term Offerings**: Mapping which courses are available in a specific `AcademicTerm`.
- **Bulk Import**: Using the `csvParser` to upload large sets of course data from external files.
- **Availability**: Tracking how many slots are available for a specific course offering.
