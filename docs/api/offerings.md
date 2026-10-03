# Course Offerings API

Endpoints for managing the specific instances of courses offered in a term, including their available slots and publication status.

## Endpoints

### 1. `POST /api/offerings`
Creates a new course offering.
- **Request Body**: Full offering details (Course, Term, Slots, etc.).
- **Response**:
  - **Status**: `201 Created`
  - **Body**: `{ "success": true, "data": { ...offering }, "message": "Created successfully" }`

### 2. `GET /api/offerings`
Lists course offerings.
- **Query Params**:
  - `termId`: Filter offerings by academic term.
  - `status`: Filter by publication status.
- **Response**:
  - **Status**: `200 OK`
  - **Body**: `{ "success": true, "data": [ ...offerings ] }`

### 3. `GET /api/offerings/:id`
Fetches detailed information for a specific offering.
- **Response**:
  - **Status**: `200 OK`
  - **Body**: `{ "success": true, "data": { ...offeringDetails } }`

### 4. `PUT /api/offerings/:id`
Updates offering details.
- **Request Body**: Partial offering object.
- **Response**:
  - **Status**: `200 OK`
  - **Body**: `{ "success": true, "data": { ...updatedOffering } }`

### 5. `PATCH /api/offerings/:id/publish`
Toggles whether an offering is visible to students.
- **Request Body**: `{ "status": "PUBLISHED" | "DRAFT" }`
- **Response**:
  - **Status**: `200 OK`
  - **Body**: `{ "success": true, "data": { ...updatedOffering } }`

### 6. `DELETE /api/offerings/:id`
Removes a course offering.
- **Response**:
  - **Status**: `200 OK`
  - **Body**: `{ "success": true, "data": { ...deletedOffering } }`

### 7. Slot Management
- **`PATCH /api/offerings/:id/slots/:slotId`**: Updates a specific time slot within an offering.
- **`DELETE /api/offerings/:id/slots/:slotId`**: Deletes a specific time slot.
