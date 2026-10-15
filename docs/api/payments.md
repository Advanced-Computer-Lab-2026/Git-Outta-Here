# Financials & Wallet API

Handles payments for extra hours and the student's virtual wallet balance.

## General Information
- **Base URL**: `/api/wallet` (for wallet/history) and `/api/payments` / `/api/extra-hours`
- **Auth Header**: Required (JWT)

---

## Wallet Endpoints (`/api/wallet`)

### 1. `GET /history/:studentId`
Fetches the wallet balance and a chronological ledger of all transactions.
- **Response**:
  ```json
  {
    "success": true,
    "data": {
      "balance": 150.00,
      "transactions": [
        { "_id": "...", "amount": 50, "type": "credit", "createdAt": "..." },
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
- **Auth**: Required.
- **Response**: `201 Created`.

### `POST /api/payments`
Processes a payment for fees or extra hours.
- **Auth**: Required.
- **Response**: `201 Created`.

### Generic CRUD
- `GET`, `PUT`, `DELETE` endpoints for both `/api/extra-hours` and `/api/payments`.
