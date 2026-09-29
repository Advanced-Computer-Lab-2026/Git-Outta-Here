# Courses & Offerings API

Endpoints for managing master courses, prerequisites, and semester course offerings.

## Endpoints
- `GET /api/courses`: Query course master catalog with department/level filters.
- `POST /api/courses/import`: Bulk upload courses via CSV file.
- `GET /api/offerings?termId={termId}`: List active course sections for a given term.
