# Global Infrastructure & Common UI

This section describes the shared frontend components, global state management, and API infrastructure.

## Related Files

### 1. Global State & Logic
- **`context/NotificationContext.jsx`**: Manages global alert state and unread notification counts.
- **`hooks/useNotifications.js`**: Hook for triggering and reading notifications across the app.
- **`services/api.js`**: Base Axios configuration (interceptors for JWT, base URL).

### 2. Common Components (`components/common/`)
- **Layout**: `Navbar`, `Sidebar`, `Modal`.
- **Feedback**: `Loading`, `ErrorMessage`, `StatusBadge`, `NotificationBell`.
- **Notifications**: `NotificationsView` renders the shared bell/list page for every portal. Clicking an item marks it read and deep-links by role: students use `STUDENT_ROUTES`; advisors use `ADVISOR_ROUTES` for Req. 119 events (`ADVISOR_ASSIGNED` → `/advisor/students`, `SLOT_CHANGE` → `/advisor/requests/slot-changes`) and Req. 121 advising-deadline reminders (`ADVISOR_DEADLINE_REMINDER` → `/advisor/students`, the advising roster for open schedules); coordinators use `COORDINATOR_ROUTES` for Req. 120 action requests and Req. 121 reminders (`ADVISOR_DEADLINE_REMINDER` → `/coordinator/pending-work`).
- **Data Display**: `Table`, `SearchBar`, `Filter`.
- **UI Primitives**: `Button`.
- **Specialized**: `StudentManagement` (Common view for managing student records).

### 3. Utils
- **`dateUtils.js`**: Formatting for academic terms and timestamps.
- **`validation.js`**: Client-side form validation (email, password, etc.).

## Functionality
The infrastructure layer provides a consistent user experience:
1.  **Unified API Layer**: All services use the shared `api.js` to ensure consistent error handling and authentication.
2.  **Global Notifications**: A synchronized notification system that updates the `NotificationBell` in real-time across all pages.
3.  **Consistent UI**: Use of shared `common` components ensures that tables, buttons, and modals look and behave identically in the Student, Advisor, and Admin portals.
