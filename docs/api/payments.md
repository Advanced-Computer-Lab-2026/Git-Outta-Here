# Payments & Financials API

Endpoints for virtual wallet management and extra hours payments.

## Wallet Endpoints

### 1. `GET /api/wallet/balance`
Fetches the current balance of the authenticated student.
- **Response**: `{ "balance": 500.00, "currency": "EGP" }`

### 2. `GET /api/wallet/history/:studentId`
Fetches the transaction history for a specific student.
- **Response**: `200 OK` (List of credits and debits).

---

## Payment Endpoints

### 1. `POST /api/payments/charge`
Processes a payment for a service (e.g., extra hours).
- **Request Body**: `{ "amount": 100, "paymentMethod": "...", "description": "..." }`
- **Response**: `201 Created` (Returns payment confirmation ID).

### 2. `GET /api/payments/verify/:paymentId`
Verifies the status of a specific transaction.
- **Response**: `200 OK` (Status: Completed | Failed | Pending).

### 3. `POST /api/extra-hours`
Submit a request for additional academic hours.
- **Request Body**: `{ "courseCode": "...", "hours": 2, "reason": "..." }`
- **Status**: `201 Created`
