# Student & Advisor Coordination
This section covers the relationship between students and their academic advisors.

## Related Files

### 1. Routes: `studentRoutes.js` & `advisorRoutes.js`
- **Student Routes**:
  - `GET /` $\rightarrow$ `studentController.getAll` (Workflow list)
  - `GET /search` $\rightarrow$ `studentController.search`
  - `GET /filter` $\rightarrow$ `studentController.filter`
  - `PATCH /:id/advisor` $\rightarrow$ `studentController.assignAdvisor` (Coordinator only)
- **Advisor Routes**:
  - `GET /advisingstudents` $\rightarrow$ `advisorController.getAllAdvising` (Advisor only)
  - `GET /lookup` $\rightarrow$ `advisorController.lookup`
  - `POST /` $\rightarrow$ `advisorController.create` (Staff invitation)
  - `DELETE /:id` $\rightarrow$ `advisorController.remove` (Soft remove)

### 2. Controller: `studentController.js`
- `getAll(req, res, next)`
  - **Logic**: Uses a complex MongoDB aggregation to join `Student` $\rightarrow$ `User` and `Student` $\rightarrow$ `Advisor` $\rightarrow$ `User` to return a flat list of student workflows.
- `search(req, res, next)`
  - **Input**: `req.query.query`
  - **Logic**: Regex search across Student ID, Full Name, and Email.
- `assignAdvisor(req, res, next)`
  - **Input**: `req.params.id` (Student), `req.body { advisorId }`
  - **Logic**: 
    1. Validates that both student and advisor are `ACTIVE`.
    2. Updates `Student.advisor` and `currentAdvisorAssignedAt`; when reassigning, it closes the previous advisor history entry with assignment and removal timestamps. Current assignments are not listed in history until they end.
    3. Creates a `ScheduleActivity` audit log.
    4. Sends an `ADVISOR_ASSIGNED` email via `emailService`.

### 3. Controller: `advisorController.js`
- `create(req, res, next)`
  - **Input**: `req.body { email }`
  - **Logic**: 
    1. Validates staff email format.
    2. Checks `RegisteredStaff` registry.
    3. Creates a `User` with role `ADVISOR` and status `INACTIVE`.
    4. Generates a `setupToken` and sends an `ADVISOR_INVITATION` email.
- `remove(req, res, next)`
  - **Logic**: 
    1. Sets `Advisor.status = 'REMOVED'` and `User.status = 'INACTIVE'`.
  2. Closes the advisor history entry for each assigned student, clears `currentAdvisorAssignedAt`, and sets `advisor = null`.
    3. Sends `ADVISOR_REMOVED` email.
- `getAllAdvising(req, res, next)`
  - **Logic**: Fetches all `ADVISING` students who are `ACTIVE`, projecting their workflow status and blocking steps (e.g., PROBATION).

### 4. Models
- `Student`: Stores academic standing, major, and linked advisor.
- `Advisor`: Links a `User` to the advisor role.
- `RegisteredStaff`: The university's master list of authorized staff members.

## Functionality
Manages the human element of the system:
- **Student Records**: Managing academic history and personal details.
- **Advisor Assignment**: Linking students to specific advisors.
- **Advisor History**: Records former advisors' name, email, assignment date/time, and removal date/time. The active assignment timestamp is stored separately until the assignment ends.
- **Staff Registry**: maintaining the `RegisteredStaff` list for university personnel.
- **Advisee Lists**: Allowing advisors to view and manage all students assigned to them.
