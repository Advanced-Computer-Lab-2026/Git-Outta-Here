# Calendar Sync Frontend (Req. 116)

This section describes how a student connects their Google Calendar and mirrors their processed schedule as recurring events.

## Related Files

### 1. Page: `pages/student/CalendarSyncPage.jsx`
Rendered by two routes in `AppRoutes.jsx`:
- `/student/calendar` $\rightarrow$ `CalendarSyncPage` (connection status and actions)
- `/student/calendar/callback` $\rightarrow$ the same component, handling the `?code=` / `?error=` query Google appends

Both routes sit inside `ProtectedRoute` + `RoleRoute allowedRoles={['student']}`, so the callback only works for a signed-in student.

### 2. Component responsibilities
The page has no heading of its own (the top bar shows the page name). It reads top to bottom: the two ways to add the schedule, then the schedule that will be added, then the last run. With no processed schedule the page shows one card, "No schedule to add yet", with an *Open weekly schedule* button.
- **Two equal cards** side by side (stacked on a phone), each with one topic and one main action at its bottom right:
  - *Google Calendar*: the status as coloured text (`Connected` green, `Reconnect required` red, `Not connected` or `Not available yet` grey; `StatusText`), one sentence (the university never asks for or stores the calendar password; or that syncing is not available yet because it is not set up), and once connected the account, last synchronization and event count. A failed last run shows a red message with the server's reason. Buttons: *Connect Google Calendar* (olive, Apply Filters style) or *Disconnect* (red outline) and *Synchronize schedule* (olive). The environment variable names are not shown to students; the server setup is in `docs/api/calendar.md`.
  - *Calendar file*: a sentence about the .ics file and *Download .ics* (white with a black stroke).
- **Schedule card**: the schedule that will be added, shown with the shared schedule card and `ScheduleGrid` (title "Group 2 · Winter 2026", status as coloured text, one line with the weekly slots, the teaching period and the timezone, the `reason` when the schedule is not ready). The slots come from `getWeeklySchedule` for the signed-in student.
- **Actions**:
  - *Connect Google Calendar* $\rightarrow$ `GET /calendar/connect/google`, then `window.location.assign(authorizationUrl)`.
  - *Synchronize schedule* $\rightarrow$ `POST /calendar/sync`; disabled until `schedulePreview.readyToSync`.
  - *Disconnect* $\rightarrow$ `POST /calendar/disconnect` after the shared confirmation dialog.
  - *Download .ics* $\rightarrow$ `GET /calendar/export` as a blob, saved through an object URL.
- **Last synchronization**: below the cards, the events created by the most recent sync in the shared table (course code and name, type, day, time, room). The course code has the table's normal first-column weight (600) and the course name is regular (`.calendar-sync__course-name`). Every synced or exported event repeats weekly until the term's last teaching day (`teachingEnd`, 23:59:59 in the university timezone).
- **Messages**: results of the actions (connected, synchronized, disconnected, downloaded, or why not) use the shared success / error messages with a title and a detail; only a failed status load is shown as a banner on the page.

### 3. State management
The page is local-state only; no global context is involved.
- `status` — result of `GET /calendar/status`.
- `lastSync` — the sync response, used for the created-event summary.
- `loading` — initial load spinner.
- `busy` — `'connect' | 'sync' | 'disconnect' | 'export' | null`, disables the action buttons.
- `loadError` — the banner when the status could not be loaded. Action results use `useToast()` messages.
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
