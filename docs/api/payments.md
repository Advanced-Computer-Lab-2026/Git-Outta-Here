# Financials & Wallet API

Handles payments for extra hours and the student's virtual wallet balance.

## General Information
- **Base URL**: `/api/wallet` (for wallet/history) and `/api/payments` / `/api/extra-hours`
- **Auth Header**: Required (JWT)

---

## Wallet Endpoints (`/api/wallet`)

### 1. `GET /history/:studentId`
Fetches the wallet balance and a chronological ledger of all transactions (newest first). Each entry has `amount`, `type` (`payment`, `debit` or `refund`), `createdAt`, `relatedRequest` and `resultingBalance`.
- **Auth**: Required. A student can only request their own student ID (`403` otherwise); a Coordinator or Administrator can look up any student; other roles get `403`.
- **Response**:
  ```json
  {
    "success": true,
    "data": {
      "balance": 150.00,
      "transactions": [
        { "_id": "...", "amount": 50, "type": "refund", "relatedRequest": "...", "resultingBalance": 200, "createdAt": "..." },
        ...
      ]
    },
    "message": "Fetched real wallet history"
  }
  ```

### 2. Generic CRUD
- `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id` (Internal management of wallet accounts).

---

## Payments & Extra Hours Endpoints

### `POST /api/extra-hours`
Creates a request for additional credit hours.
- **Auth**: Required (`ADVISOR`).
- **Response**: `201 Created`. Active coordinators receive an `EXTRA_HOURS / SUBMITTED` notification (Req. 120).

### `PATCH /api/extra-hours/:id/cancel`
Withdraws a `PENDING` request (sets `status` to `WITHDRAWN`) or cancels an `APPROVED` request (sets `status` to `CANCELLED`).
- **Auth**: `ADVISOR` (only the requesting advisor), `STUDENT` (only the request owner), or `COORDINATOR`.
- **Body**: `{ "reason": "optional note" }`
- **Settled requests**: when `settlementStatus` is `Paid` or `Deferred to Next Installment`, the settlement is left intact and every active coordinator receives a `REFUND / REVERSAL_REQUESTED` notification. Nothing is refunded yet — the coordinator completes the reversal through `POST /api/extra-hours/:id/refund`.
- **Errors**: `400` if the request is already closed or reversed; `403` if the caller does not own the request; `404` if it does not exist.
- **Response**: `200 OK` with the updated request.

### `POST /api/extra-hours/:id/refund`
Refunds a paid extra-hours charge to the student wallet or cancels an unpaid deferred charge, then revokes the related courses and records the reversal in `refundHistory`.
- **Auth**: `COORDINATOR` or `ADMINISTRATOR`.
- **Response**: `200 OK` with the updated request.

### `POST /api/payments`
Processes a payment for fees or extra hours.
- **Auth**: Required.
- **Response**: `201 Created`.

### Generic CRUD
- `GET`, `PUT`, `DELETE` endpoints for both `/api/extra-hours` and `/api/payments`.

## Extra-hours rules

- `POST /api/extra-hours`: only the student's assigned advisor (`403`); at most 3 extra hours, or up to 34 total hours (allowance + extra) for semesters 9-10 (`400`).
- `PUT /api/extra-hours/:id` and exit-exam decisions: only `PENDING` requests can be decided (`400`).
- `POST /api/extra-hours/:id/pay`: a declined card answers `402` and sets `settlementStatus` to `Failed` (the student may retry or defer).
- `POST /api/extra-hours/:id/refund`: only for a `CANCELLED` request; revokes the activated hours.
- Graduation: planned terms must be valid, current-or-future Winter/Spring/Summer terms within the allowance + approved extra hours; only the creating advisor can update, delete or submit a draft; submission always checks that every remaining core course is assigned or covered by an approved exit exam; an exit exam is only for a student with exactly one failed course (that course).
