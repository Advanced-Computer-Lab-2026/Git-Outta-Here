# Graduation & Academic Progress
This section covers the tracking of a student's progress toward their degree and the final exit requirements.

## Related Files

### 1. Routes: `graduationRoutes.js`, `mandatoryCourseRoutes.js`, `exitExamRoutes.js`
- Standard CRUD routes for managing graduation plans and related requests.

### 2. Controller: `graduationController.js`
- Currently implements standard CRUD stubs (`getAll`, `getById`, `create`, `update`, `remove`).

### 3. Service: `graduationService.js`
- Placeholder for the degree audit and eligibility evaluation logic.

### 4. Models
- `GraduationPlan`: Tracks required courses vs. completed courses for a student.
- `MandatoryCourseRemovalRequest`: Tracks requests for course waivers.
- `ExitExamRequest`: Tracks applications for the final graduation exam.

## Functionality
Ensures students meet all degree requirements:
- **Graduation Planning**: Creating and updating a long-term plan for course completion.
- **Waivers**: Handling requests to remove mandatory courses based on previous experience or credits.
- **Exit Exams**: Managing the application and approval process for final graduation exams.
- **Progress Tracking**: Calculating what percentage of the degree is completed.
