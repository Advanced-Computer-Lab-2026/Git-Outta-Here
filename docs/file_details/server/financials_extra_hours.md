# Financials & Extra Hours
This section covers the payment system, virtual wallets, and requests for additional academic hours.

## Related Files

### 1. Routes: `extraHoursRoutes.js`, `paymentRoutes.js`, `walletRoutes.js`
- Standard CRUD routes for managing requests, transactions, and wallet balances.

### 2. Controller: `paymentController.js`
- Currently implements standard CRUD stubs.

### 3. Service: `paymentService.js`
- Placeholder for payment gateway integrations and transaction processing.

### 4. Models
- `ExtraHoursRequest`: Details of a student's request for additional tutor/advisor time.
- `Payment`: Records of completed financial transactions.
- `Wallet` & `WalletTransaction`: Tracks the user's balance and the history of credits/debits.
- `DeferredCharge`: Tracks payments that are owed but not yet processed.

## Functionality
Handles the monetary aspect of the system:
- **Extra Hours Requests**: Students requesting more time with advisors or tutors.
- **Wallet System**: Managing a virtual balance for payments.
- **Transaction Processing**: Handling credits, debits, and deferred charges.
- **Receipts**: Using `pdfGenerator` to create official payment confirmations.
