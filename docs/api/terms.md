# Academic Terms API

Creates and maintains the academic terms (Winter, Spring, Summer) with their dates and deadlines. Requirements 16-17 and 129; the deadlines drive advising, swap and slot-change cut-offs elsewhere, and a Summer term's settings drive the [Summer term](summer.md).

## General Information
- **Base URL**: `/api/terms`
- **Auth Header**: Required (JWT).
- **Roles**: `GET` routes are open to any logged-in user; `POST`, `PUT` and `DELETE` are **ADMINISTRATOR only** (`403` otherwise).
- **Controller**: `termController.js`; **Model**: `AcademicTerm.js`.

## Term object
```json
{
  "_id": "665f...",
  "name": "Winter 2026",
  "status": "ACTIVE",
  "termStart": "2026-09-01T00:00:00.000Z",
  "termEnd": "2027-01-15T00:00:00.000Z",
  "teachingStart": "2026-09-14T00:00:00.000Z",
  "teachingEnd": "2026-12-31T00:00:00.000Z",
  "advisingDeadline": "2026-09-30T00:00:00.000Z",
  "scheduleSwapDeadline": "2026-10-15T00:00:00.000Z",
  "examDates": {
    "midtermDraft": "2026-10-12T23:59:59.000Z",
    "midtermFinal": "2026-10-26T23:59:59.000Z",
    "finalsDraft": null,
    "finalsFinal": null
  },
  "probationEvaluatedAt": null,
  "probationEvaluatedCount": 0
}
```

`examDates` (Req. 177) is optional: the dates by which the Coordinator publishes the draft and the final version of the Midterms and of the Finals exam schedule (see [exam_schedules.md](exam_schedules.md)). Each is a date or `null` (no deadline). They must fall inside the term and be in the order midtermDraft, midtermFinal, finalsDraft, finalsFinal (a date sent alone is compared with the ones already saved), otherwise `400`. A request that does not send `examDates` leaves them as they are.
A Summer term (`termType: "SUMMER"`, set from the name) also has:
```json
{
  "maxSummerCreditHours": 9,
  "summer": {
    "votingStart": "2027-05-01T09:00:00.000Z",
    "votingEnd": "2027-05-15T23:59:00.000Z",
    "minVotes": 10,
    "registrationDeadline": "2027-06-10T23:59:00.000Z",
    "seatHoldMinutes": 15,
    "finalizedAt": null
  }
}
```
`summer` also keeps a stamp for every notice that is sent once. The stamps are written only by the system.

`name` must be `Winter`, `Spring` or `Summer` followed by a year of 2020 or later (for example `Winter 2026`); it is stored with a capital first letter and must be unique, ignoring case and extra spaces. `status` is `ACTIVE` or `INACTIVE`.

## Endpoints

### 1. `GET /`
Returns every term (`200`, array of term objects).

### 2. `GET /active`
Returns the term that contains today's date (`termStart` to `termEnd`). If none does, the first term with `status: "ACTIVE"`; if there is none, the first term in the collection.
- **Errors**: `404` (`Academic term not found`) when no term exists.

### 3. `GET /:id`
Returns one term. **Errors**: `404` when the id matches no term.

### 4. `POST /`
Creates a term (Req. 16).
- **Body**: `name`, `termStart`, `termEnd`, `teachingStart`, `teachingEnd`, `advisingDeadline`, `scheduleSwapDeadline` (all required); optional `status`.
- **Logic**:
  1. Rejects a name that already exists (case-insensitive, whitespace-insensitive).
  2. Checks the date order: the term ends after it starts; teaching ends after it starts and lies inside the term; the advising deadline and the swap deadline both lie inside the term.
  3. For a Summer name, requires `maxSummerCreditHours` (positive whole number) and `summer.votingStart`, `summer.votingEnd` and `summer.registrationDeadline`; `summer.minVotes` defaults to 10 and `summer.seatHoldMinutes` to 15. The voting deadline must be after voting starts, and the registration deadline after the voting deadline and not after the term ends (Req. 129).
  4. Creates the term.
- **Returns**: `201` with the term.
- **Errors**: `400` for impossible dates, an invalid name or a missing date (the message names the problem); `409` for a duplicate name; `401`/`403` for authentication or role.

### 5. `PUT /:id`
Updates a term (Req. 17).
- **Body**: any term fields. The merged result (stored term plus the body) is validated with the same date rules as `POST`. Sent Summer settings are merged over the stored ones and checked again; moving a date makes its notices due again. `votingStart` cannot change once students voted; `votingStart`, `votingEnd` and `minVotes` cannot change once a Summer offering is published; nothing but the name and term dates changes after finalization. A Summer term with votes or registrations cannot be renamed to another season.
- **Returns**: `200` with the updated term.
- **Errors**: `400` for invalid dates or name; `404` when the term does not exist; `409` for a duplicate name or a locked Summer setting.

### 6. `DELETE /:id`
Deletes a term and its Summer votes. **Returns**: `200` with `{ "id": "..." }`. **Errors**: `404` when the term does not exist; `409` for a Summer term with registrations or published offerings.
