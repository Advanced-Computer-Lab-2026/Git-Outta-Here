# Graduation plans: submitted list, filters and search (Req 110-112)

## GET /api/graduation/submitted
Roles: ADVISOR, COORDINATOR (ADMINISTRATOR is not allowed).

| Query param | Meaning |
| --- | --- |
| `status` | `SUBMITTED`, `ACCEPTED`, `REJECTED` (comma separated allowed). Coordinators asking for `DRAFT` get an empty list. |
| `advisorId` | Advisor `_id`. Coordinator only; advisors are always limited to themselves. |
| `from`, `to` | `YYYY-MM-DD`, inclusive whole UTC days. Date used is `submittedAt`, falling back to `updatedAt`. |
| `q` | Case-insensitive partial match on student ID, or on the Advisor's full name / GUC email. Student names are not searched. |
| `page`, `limit` | Pagination. |

Filters combine with AND. Results are sorted newest submission first.

Response `data`: `{ items, total, page, limit, totalPages, counts, advisors }`.
`counts` per status ignore the status filter (used for the tab badges); `advisors` feeds the Coordinator's Advisor filter.

## Visibility
- Advisor: only plans they created (all statuses on `GET /api/graduation`, submitted ones on `/submitted`).
- Coordinator: SUBMITTED, ACCEPTED and REJECTED plans of every Advisor. DRAFT plans are never returned.
- `GET /api/graduation/:id`: another person's draft returns 404; another advisor's submitted plan returns 403 to an advisor.

## Tests
`npm run test:req110-112:unit` (no database) and `npm run test:req110-112` (needs MongoDB; creates and deletes its own fixtures).
