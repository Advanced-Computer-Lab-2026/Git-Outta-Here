# Financials & Extra Hours Frontend

This section describes the frontend implementation of the virtual wallet, payment processing, and extra hours requests.

## Related Files

### 1. Pages
#### Student Views
- **`WalletPage.jsx`**: View for current balance and transaction history.

#### Coordinator Views
- **`FinancialRecordsPage.jsx`**: Global view of payments and wallet balances across the student body.

### 2. Components
#### `components/extraHours/`
- **`Wallet.jsx`**: Component for displaying the current balance.
- **`Payment.jsx`**: Interface for initiating a payment.
- **`PaymentReceipt.jsx`**: Confirmation view after a successful transaction.
- **`ExtraHoursRequest.jsx`**: Form for requesting additional credit hours.
- **`ExtraHoursDetails.jsx`**: Detailed view of an existing request.

### 3. Services
- **`paymentService.js`**: API calls for processing payments.
- **`walletService.js`**: API calls for balance and transaction history.
- **`extraHoursService.js`**: API calls for requesting and managing extra hours.

## Functionality
The frontend implements a "Digital Wallet" experience:
1.  **Balance Tracking**: Real-time display of the student's available funds using `walletService`.
2.  **Transaction Ledger**: Rendering a list of credits and debits with timestamps.
3.  **Payment Workflow**: Providing a seamless flow from requesting extra hours $\rightarrow$ paying the fee $\rightarrow$ receiving a digital receipt.
