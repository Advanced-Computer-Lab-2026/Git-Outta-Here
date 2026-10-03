# Global UI & Infrastructure
This section covers the shared elements, notifications, and utility layers that support the entire frontend.

## Related Files

### 1. API Core: `api.js`
The centralized Axios instance used by all services.
- **Base URL**: Configured via `VITE_API_URL` or defaults to `http://localhost:5000/api`.
- **Request Interceptor**: Automatically attaches the JWT token from `localStorage` to the `Authorization` header as a `Bearer` token for every outgoing request.

### 2. State Management: `NotificationContext.jsx`
Provides real-time notification state to the whole app.
- **`notifications` State**: List of all system alerts.
- **`unreadCount`**: A computed value filtering notifications where `isRead === false`.
- **`useEffect`**: Automatically fetches all notifications on mount using `notificationService.getAll()`.

### 3. Service: `notificationService.js`
- `getAll()` $\rightarrow$ `GET /notifications`
- `markAsRead(id)` $\rightarrow$ `PATCH /notifications/:id/read`

### 4. Shared Components & Utils
- **Navigation**: `Navbar.jsx` and `Sidebar.jsx` provide role-based navigation links.
- **Generic UI**: `Table.jsx`, `Modal.jsx`, and `Loading.jsx` ensure a consistent design language.
- **Formatters**: `dateUtils.js` and `formatUtils.js` provide standardized string representations for dates and currency.

## Functionality
The supporting layer for the UI:
- **Navigation**: Top navbar and side menu that change based on the user's role.
- **Notifications**: Real-time alert system via the `NotificationBell` and `NotificationContext`.
- **Generic UI**: Reusable tables, modals, and loading spinners to maintain consistency.
- **API Base**: Centralized Axios configuration in `api.js` for all backend calls.
- **Formatters**: Shared logic for date and currency formatting.
