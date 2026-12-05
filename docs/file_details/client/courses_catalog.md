# Course & Catalog Management

What a Summer term adds to the term form and to Course Offerings is described in [summer_term.md](summer_term.md).

How the course catalog, term offerings and CSV import work in the client. Flows are traced Page → Component → Service → API endpoint. Request and response bodies are in `docs/api/courses.md` and `docs/api/offerings.md`.

## 1. Administrator: course catalog

| Layer | File | What it does |
| :--- | :--- | :--- |
| Routes | `/admin/courses`, `/admin/courses/new`, `/admin/courses/:id/edit` | List, create and edit pages (all `AdminCoursesPage`). |
| Page | `pages/administrator/CoursesPage.jsx` | The list has the shared filter bar (search by code or name, course-type dropdown) with two icon buttons at its end for administrators: Create course (file with a plus) and Import courses from CSV (arrow pointing down into a tray; export icons elsewhere point up). Active filters show as dismissible tags under the bar with an olive "Clear All" link. Above it sits a shared `Table`; each row has edit and delete icon buttons, delete asks for confirmation in a dialog, and the row details open a dialog with the Offer Course action. Import opens an "Import Courses" dialog that embeds `ImportCoursesPanel` from `ImportCoursesPage.jsx`. Create and edit use a full-page form restyled by `courseFormTheme.css` (prerequisites as removable bubbles in a scrolling list, offering seasons as a segmented control, semesters in a dropdown that closes on an outside click). Feedback uses `ToastContainer`. |
| Service | `services/courseService.js` | `getAll(params)` → `GET /courses`; `getById(id)` → `GET /courses/:id`; create → `POST /courses`; update → `PUT /courses/:id`; delete → `DELETE /courses/:id`; `importBatch(formData)` → `POST /courses/import` (the import page does not use it, see section 3). |

## 2. Administrator: term offerings and slots

| Layer | File | What it does |
| :--- | :--- | :--- |
| Routes | `/admin/offerings`, `/admin/offerings/new`, `/admin/offerings/:id`, `/admin/offerings/:id/edit` (and `/offerings/:id`) | Offering list, create, details and edit. |
| Pages | `pages/administrator/OfferingsPage.jsx` | Filter bar with search, academic term dropdown and a publication-status switch (All, Published, Draft); a `Table` of the term's offerings with publish and unpublish actions, a Duplicate Offerings dialog (the target is always the term selected in the filter, shown in the dialog title; the admin picks only the source term, and the open list overlaps the dialog edge so the dialog never scrolls; only the results view scrolls; the results list created drafts, skipped courses and schedule warnings, each with its count in the section heading) and a Create Offering button. |
| | `pages/administrator/OfferingDetailsPage.jsx` | One offering with its slot schedule. Each group needs one slot per 2 contact hours of a type (German: 2 tutorials). The card lists what is short, e.g. "Add 1 more tutorial for Groups 1–3", and shows "All required slots are added" only when every group has its full count. Adding a slot shows no success message: the dialog closes and the slot appears in the grid. |
| Components | `components/administrator/OfferingFormModal.jsx` | Create / edit form for an offering. |
| | `components/administrator/SlotFormModal.jsx` | Form for one time slot. Takes `slotsPerGroup`; a group button is disabled once that group has its full count of the selected type, and a type is disabled once every group is full. |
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
