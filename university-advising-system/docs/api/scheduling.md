# Scheduling API

Endpoints for automated and collaborative timetable creation, validation, and template mapping.

## Endpoints
- `GET /api/schedules/my?termId={termId}`: Get student's current weekly schedule.
- `POST /api/schedules/generate`: Run heuristic schedule generation based on preferences and degree plan.
- `POST /api/schedules/validate`: Validate course slot conflicts and prerequisite dependencies.
