# Course & Catalog Management
This section covers how courses are viewed by students and managed by administrators.

## Related Files

### 1. Services: `courseService.js` & `offeringService.js`
Backend API wrappers for catalog and offering data.
- **`courseService`**:
  - `getAll(params)` $\rightarrow$ `GET /courses` (Supports filtering/search)
  - `getById(id)` $\rightarrow$ `GET /courses/:id`
  - `importBatch(formData)` $\rightarrow$ `POST /courses/import` (Sends `multipart/form-data` for CSV upload)
- **`offeringService`**:
  - `getByTerm(termId)` $\rightarrow$ `GET /offerings?termId=...`
  - `getSlots(offeringId)` $\rightarrow$ `GET /offerings/:id/slots`

### 2. Components & Pages
- **`CourseManagement.jsx`**: The admin interface for editing course properties (credits, type, etc.).
- **`ImportCourses.jsx`**: The file upload handler for batch CSV imports.
- **`CourseList.jsx`**: The student-facing filtered list of courses.
- **`CourseSelector.jsx`**: The dropdown/search tool used by advisors to add courses to a schedule.

## Functionality
Manages the academic data:
- **Admin Catalog**: Full CRUD interface for editing the master course list.
- **Offering Control**: Assigning courses to specific terms.
- **CSV Import**: UI for uploading bulk course data via `importBatch`.
- **Student View**: A searchable list of available courses for the current term.
- **Selection Tool**: Interface used by advisors to pick courses for a student's schedule.
