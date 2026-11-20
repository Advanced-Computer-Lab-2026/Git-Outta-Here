# Course & Catalog Management

How the course catalog, term offerings and CSV import work in the client. Flows are traced Page → Component → Service → API endpoint. Request and response bodies are in `docs/api/courses.md` and `docs/api/offerings.md`.

## 1. Administrator: course catalog

| Layer | File | What it does |
| :--- | :--- | :--- |
| Routes | `/admin/courses`, `/admin/courses/new`, `/admin/courses/:id/edit` | List, create and edit pages (all `AdminCoursesPage`). |
| Page | `pages/administrator/CoursesPage.jsx` | The list has the shared filter bar (search by code or name, course-type dropdown, Clear Filters) above a shared `Table`. Each row has edit and delete icon buttons; delete asks for confirmation in a dialog. Create and edit use a full-page form. Feedback uses `ToastContainer`. |
| Service | `services/courseService.js` | `getAll(params)` → `GET /courses`; `getById(id)` → `GET /courses/:id`; create → `POST /courses`; update → `PUT /courses/:id`; delete → `DELETE /courses/:id`; `importBatch(formData)` → `POST /courses/import` (the import page does not use it, see section 3). |

## 2. Administrator: term offerings and slots

| Layer | File | What it does |
| :--- | :--- | :--- |
| Routes | `/admin/offerings`, `/admin/offerings/new`, `/admin/offerings/:id`, `/admin/offerings/:id/edit` (and `/offerings/:id`) | Offering list, create, details and edit. |
| Pages | `pages/administrator/OfferingsPage.jsx` | Filter bar with search, academic term dropdown and a publication-status switch (All, Published, Draft); a `Table` of the term's offerings with publish and unpublish actions, a Duplicate Offerings dialog and a Create Offering button. |
| | `pages/administrator/OfferingDetailsPage.jsx` | One offering with its slot schedule. |
| Components | `components/administrator/OfferingFormModal.jsx` | Create / edit form for an offering. |
| | `components/administrator/SlotFormModal.jsx` | Form for one time slot. |
| | `components/administrator/CourseSlotSchedule.jsx` | Weekly grid of an offering's slots; maps a slot's start time to one of the five timetable slots. |
| Service | `services/offeringService.js` | `getByTerm(termId)` → `GET /offerings?termId=:id`; `GET/POST/PUT/DELETE /offerings`; `getSlots` → `GET /offerings/:id/slots`; `POST /offerings/:id/slots`; `PUT` and `DELETE /offerings/:id/slots/:slotId`; `PATCH /offerings/:id/publish` and `/publication`; `POST /offerings/duplicate`. |

## 3. Administrator: CSV import

`pages/administrator/ImportCoursesPage.jsx` (route `/admin/import`) uploads the CSV as `multipart/form-data` through the shared `api` instance (`POST /courses/import-csv`) and shows the server's validation result (strict checks on semester, season and major). Styles: `ImportCoursesPage.module.css`.

## 4. Student: my courses

`pages/student/CoursesPage.jsx` (route `/student/courses`) loads the student's own academic history with the stored token and shows *Completed*, *Current* and *Remaining* tabs with credit hours (Requirements 4 and 5).

## Functionality

- **Admin catalog**: full create, edit and delete of the master course list.
- **Offering control**: assign courses to a term, manage slots, publish or unpublish, duplicate a term's offerings.
- **CSV import**: bulk upload with validation feedback.
- **Student view**: own academic history split into completed, current and remaining courses.

## Unused files in this area

`components/administrator/CourseManagement.jsx`, `CourseOfferingManagement.jsx`, `ImportCourses.jsx`, `TermManagement.jsx`, `UserManagement.jsx`, `components/advisor/CourseSelector.jsx` and `components/student/CourseList.jsx` have no importer; the pages above replaced them.
