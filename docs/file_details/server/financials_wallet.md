# Financials & Wallet Management

This section describes the logic for handling credit overload (extra hours) requests, tuition/fee payments, and the student's virtual wallet system.

## Related Files

### 1. Routes
#### `extraHoursRoutes.js`
Handles requests for credit overloads.
- `GET /` $\rightarrow$ `extraHoursController.getAll`
- `GET /:id` $\rightarrow$ `extraHoursController.getById`
- `POST /` $\rightarrow$ `extraHoursController.create`
- `PUT /:id` $\rightarrow$ `extraHoursController.update`
- `DELETE /:id` $\rightarrow$ `extraHoursController.remove`

#### `paymentRoutes.js`
Handles the processing of payments for fees and extra hours.
- `GET /` $\rightarrow$ `paymentController.getAll`
- `GET /:id` $\rightarrow$ `paymentController.getById`
- `POST /` $\rightarrow$ `paymentController.create`
- `PUT /:id` $\rightarrow$ `paymentController.update`
- `DELETE /:id` $\rightarrow$ `paymentController.remove`

#### `walletRoutes.js`
Manages the virtual wallet and transaction ledger.
- `GET /history/:studentId` $\rightarrow$ `walletController.getWalletHistory` (Fetches balance and transaction list).
- `GET /` $\rightarrow$ `walletController.getAll`
- `GET /:id` $\rightarrow$ `walletController.getById`
- `POST /` $\rightarrow$ `walletController.create`
- `PUT /:id` $\rightarrow$ `walletController.update`
- `DELETE /:id` $\rightarrow$ `walletController.remove`

### 2. Controllers
#### `extraHoursController.js`
Provides standard CRUD operations for managing extra hours requests.

#### `paymentController.js`
Provides standard CRUD operations for managing payments.

#### `walletController.js`
Handles the financial state of the student.
- `getWalletHistory(req, res, next)`
  - **Logic**: 
    1. Finds the `Student` record using the `studentId` (string).
    2. Locates the `Wallet` linked to the student's `User` ObjectId.
    3. Fetches all `WalletTransaction` records linked to that wallet, sorted by `createdAt` (newest first).
  - **Returns**: `{ balance, transactions }`.

### 3. Services
#### `extraHoursService.js`
Contains the business rules and criteria evaluation for determining if a student is eligible for credit overloads.
#### `paymentService.js`
Handles the logic for payment processing and interfacing with payment gateways.

### 4. Models
- **`ExtraHoursRequest.js`**: Request for additional credit hours.
- **`Payment.js`**: Record of a completed financial transaction.
- **`Wallet.js`**: Stores the current balance for a student.
- **`WalletTransaction.js`**: The ledger of all credits and debits applied to a wallet.
- **`DeferredCharge.js`**: Records pending charges that have not yet been paid.

## Functionality Summary
The financial system operates as a virtual ledger:
1.  **Wallet-Centric**: Every student has a `Wallet` that tracks their current balance.
2.  **Transaction History**: Every change to the balance is recorded as a `WalletTransaction`, providing a full audit trail.
3.  **Extra Hours Workflow**: Students request extra hours $\rightarrow$ Admin/Advisor approves $\rightarrow$ A charge is created (potentially as a `DeferredCharge`) $\rightarrow$ Payment is made $\rightarrow$ Wallet balance is updated.
4.  **Payment Integration**: The `paymentService` acts as the bridge between the university's internal ledger and external payment processors.
