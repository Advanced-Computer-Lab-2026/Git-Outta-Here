# Payments & Wallet API

Manages student advising wallet balances, fees, and receipt generation.

## Endpoints
- `GET /api/wallet/balance`: Query current student wallet balance.
- `POST /api/payments/charge`: Process card payment for tuition or advising surcharge.
- `GET /api/payments/receipt/:id`: Download transaction receipt PDF.
