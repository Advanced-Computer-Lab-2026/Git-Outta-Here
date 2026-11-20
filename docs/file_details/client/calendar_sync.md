# Calendar Sync Frontend (Req. 116)

This section describes how a student connects their Google Calendar and mirrors their processed schedule as recurring events.

## Related Files

### 1. Page: `pages/student/CalendarSyncPage.jsx`
Rendered by two routes in `AppRoutes.jsx`:
- `/student/calendar` $\rightarrow$ `CalendarSyncPage` (connection status and actions)
- `/student/calendar/callback` $\rightarrow$ the same component, handling the `?code=` / `?error=` query Google appends

Both routes sit inside `ProtectedRoute` + `RoleRoute allowedRoles={['student']}`, so the callback only works for a signed-in student.

### 2. Component responsibilities
- **Connection card**: provider label, account email, timezone, last synchronization, event count, last result. A badge switches between `Connected`, `Needs reconnect` and `Not connected`.
- **Configuration warning**: when `provider.configured` is `false`, the page explains the missing `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` and shows the exact redirect URI that must be registered, then disables the connect button.
- **Schedule card**: the `schedulePreview` returned by the API — term name, study group, weekly slot count, teaching period, and `reason` when the schedule is not `Processed`.
- **Actions**:
  - *Connect Google Calendar* $\rightarrow$ `GET /calendar/connect/google`, then `window.location.assign(authorizationUrl)`.
  - *Synchronize schedule* $\rightarrow$ `POST /calendar/sync`; disabled until `schedulePreview.readyToSync`.
  - *Disconnect* $\rightarrow$ `POST /calendar/disconnect` after a confirmation prompt.
  - *Download .ics* $\rightarrow$ `GET /calendar/export` as a blob, saved through an object URL.
- **Last run list**: the events created by the most recent sync (course code, component type, day, time).

### 3. State management
The page is local-state only; no global context is involved.
- `status` — result of `GET /calendar/status`.
- `lastSync` — the sync response, used for the created-event summary.
- `loading` — initial load spinner.
- `busy` — `'connect' | 'sync' | 'disconnect' | 'export' | null`, disables the action buttons.
- `error` / `success` — inline feedback boxes.
- `callbackHandled` (`useRef`) — guarantees the single-use authorization code is exchanged exactly once, even under React StrictMode.

### 4. Service: `services/calendarService.js`
| Method | Endpoint |
| :--- | :--- |
| `getStatus()` | `GET /calendar/status` |
| `getConnectUrl(provider)` | `GET /calendar/connect/:provider` |
| `connect({ code, state })` | `POST /calendar/connect` |
| `sync({ termId, calendarId })` | `POST /calendar/sync` |
| `disconnect()` | `POST /calendar/disconnect` |
| `exportIcs(termId)` | `GET /calendar/export` (`responseType: 'blob'`) |

### 5. Navigation
`components/layout/roles/student.js` lists **Calendar Sync** (`/student/calendar`) in the *Overview* group of the student sidebar, right after *Dashboard*. The group is shown for both regular and advising students.

### 6. Styling
`pages/student/CalendarSyncPage.css` styles the page: white cards with a 20px radius, a 1px `#e8e6e0` border and a soft shadow; a yellow primary button (connect, sync), a white outlined secondary button, a red-tinted danger button (disconnect); and uppercase status pills in three tones (`calendar-sync-page__pill--success`, `--warning`, `--neutral`). Dynamic values come from the page data; there are no inline style objects.

## OAuth round trip

1. The student clicks *Connect Google Calendar*; the SPA asks the API for the consent URL.
2. The browser leaves the SPA for `accounts.google.com`, where the student grants `calendar.events`. No password is typed into the university app.
3. Google redirects to `/student/calendar/callback?code=…&state=…`.
4. `AuthContext` restores the session from `localStorage`, `CalendarSyncPage` posts `{ code, state }` to `POST /calendar/connect`, and the URL is cleaned with `navigate('/student/calendar', { replace: true })`.
5. Tokens are stored encrypted server-side; the SPA only ever receives connection metadata.

## Error handling
- `?error=access_denied` (student declined) $\rightarrow$ inline message, no connection state change.
- `409` on sync $\rightarrow$ the message from the API (draft schedule, missing term, no slots) is shown as-is.
- `401 NEEDS_REAUTH` $\rightarrow$ badge changes to *Reconnect required* and the connect button reappears.
- Missing server configuration $\rightarrow$ `503` from the connect endpoint surfaces as a persistent warning plus the `.ics` fallback.
