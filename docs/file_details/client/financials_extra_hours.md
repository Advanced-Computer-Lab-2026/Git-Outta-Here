# Financials & Extra Hours
This section covers the digital wallet, payments for extra services, and requesting additional hours.

## Related Files

### 1. Services: `walletService.js`, `paymentService.js`, `extraHoursService.js`
Backend API wrappers for financial transactions.
- **`walletService`**:
  - `getBalance()` $\rightarrow$ `GET /wallet/balance`
  - `getTransactions()` $\rightarrow$ `GET /wallet/transactions`
- **`paymentService`**:
  - `initiatePayment(data)` $\rightarrow$ `POST /payments/charge` (Starts a payment flow)
  - `verifyPayment(paymentId)` $\rightarrow$ `GET /payments/verify/:id` (Checks transaction status)
- **`extraHoursService`**:
  - `submitRequest(data)` $\rightarrow$ `POST /extra-hours` (Submits a request for more hours)
  - `getMyRequests()` $\rightarrow$ `GET /extra-hours/my` (Fetches history of requests)

### 2. Components & Pages
- **`Wallet.jsx`**: Display of the current virtual balance and a list of recent transactions.
- **`ExtraHoursRequest.jsx`**: Form to justify and request additional academic hours.
- **`Payment.jsx`**: The interface for entering payment details and confirming the charge.
- **`PaymentReceipt.jsx`**: A success view showing the payment ID and amount.

## Functionality
Handles the financial side of advising:
- **Wallet Management**: Viewing the current balance and transaction history.
- **Payment Processing**: Interface for paying for extra hours via the system.
- **Hour Requests**: Form for students to request additional academic support.
- **Receipts**: Visual confirmation of payment success.
