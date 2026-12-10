import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../hooks/useAuth';
import Table from '../../../components/common/Table/Table';
import FilterDrawer, { FilterTrigger } from '../../../components/common/FilterDrawer/FilterDrawer';
import DownloadIconButton from '../../../components/common/DownloadIconButton/DownloadIconButton';
import extraHoursService from '../../../services/extraHoursService';
import ConfirmDialog from '../../../components/common/ConfirmDialog/ConfirmDialog';
import { useToast } from '../../../context/ToastContext';
import { errorMessage, summerService } from '../../../services/summerService';
import { dateTime } from '../../../utils/summerFormat';
import {
  courseCodes,
  documentFromSettlement,
  formatDate,
  hoursLabel,
  isCardPayment,
  isCredit,
  isDeferral,
  isOpenDeferral,
  money,
  needsSettlement,
  receiptFromSettlement,
  relatedRequestId,
  requestRef,
  useWalletData,
} from './walletData';
import '../../../components/common/ProfileView/AccountProfileView.css';
import './wallet.css';

const TABS = [
  { key: 'awaiting', label: 'Awaiting payment' },
  { key: 'transactions', label: 'Transactions' },
  { key: 'deferred', label: 'Deferred' },
];
const TAB_KEYS = TABS.map((item) => item.key);
// Settlement states the server has a PDF for (Req 94; a refunded request has its receipt and its refund record).
const PDF_STATUSES = ['Paid', 'Refunded'];
// Old links to the removed Receipts tab land on Transactions, where receipts now sit on their rows.
const TAB_ALIASES = { receipts: 'transactions' };

const EMPTY_FILTERS = { kind: [], term: [] };

const sameFilters = (a, b) => ['kind', 'term'].every(
  (key) => a[key].length === b[key].length && a[key].every((value) => b[key].includes(value))
);

/**
 * Payments (Reqs 89-94), in the sidebar under Financials & Fees, at /student/transactions. One page, three tabs:
 * - Awaiting payment (default): held Summer seats first (Req. 139: pay from the wallet or by card before the hold
 *   ends), then one row per approved extra-hours request not yet paid or deferred, failed card
 *   payments first. Pay / Defer, or Retry after a failed payment, opens Pay or Defer, the only place a fee is paid or
 *   deferred (Reqs 90-93).
 * - Transactions: money that moved. Every wallet transaction with the balance after it (Req 89), plus card payments,
 *   which never touch the wallet (balance after = the unchanged wallet balance). A payment row opens Receipt Details
 *   (/student/transactions/receipts/:id); a refund row opens Refund Details (/student/transactions/refunds/:id)
 *   (Reqs 94, 102). No row opens a dialog.
 * - Deferred: fees moved to the next installment (Reqs 92, 94). A row opens Deferred Payment Details
 *   (/student/transactions/deferred/:id), a page rather than a dialog, like the other details views.
 * Every tab has its own search and filters (Status or Type, Term) (the drawer applies only when something changed).
 * After a successful settlement Pay or Defer returns here: a payment opens Receipt Details over the Transactions tab;
 * a deferral opens Deferred Payment Details over the Deferred tab.
 */
export default function TransactionsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const tabKey = TAB_ALIASES[tabParam] || tabParam;
  const tab = TAB_KEYS.includes(tabKey) ? tabKey : 'awaiting';
  const { user, loading: authLoading } = useAuth();
  const { loading, error, wallet, requests, settlements, reload } = useWalletData({
    studentId: user?.studentId,
    ready: !authLoading,
    withSettlements: true,
  });

  const [search, setSearch] = useState({ awaiting: '', transactions: '', deferred: '' });
  const [applied, setApplied] = useState({ awaiting: EMPTY_FILTERS, transactions: EMPTY_FILTERS, deferred: EMPTY_FILTERS });
  const [draft, setDraft] = useState(EMPTY_FILTERS);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const stripeSession = searchParams.get('stripe_session');
  const [confirmingStripe, setConfirmingStripe] = useState(Boolean(stripeSession));
  const [stripeError, setStripeError] = useState('');
  const { showSuccess, showError } = useToast();

  // Req. 139: held Summer seats waiting for payment, and Summer card payments.
  const [summer, setSummer] = useState({ pending: [], cardPayments: [] });
  const [summerError, setSummerError] = useState('');
  const [walletPayment, setWalletPayment] = useState(null);
  const [payingId, setPayingId] = useState('');
  const [payError, setPayError] = useState('');
  const summerSession = searchParams.get('summer_session');
  const summerCancelled = searchParams.get('summer_cancelled');

  const loadSummer = useCallback(async () => {
    try {
      setSummer(await summerService.getPayments());
      setSummerError('');
    } catch (err) {
      // Students who are not advising students have no Summer payments (403).
      if (err.response?.status !== 403) setSummerError(errorMessage(err, 'Summer payments could not be loaded.'));
    }
  }, []);

  useEffect(() => { loadSummer(); }, [loadSummer]);

  // Back from Stripe for a Summer course (Req. 139).
  useEffect(() => {
    if (authLoading || (!summerSession && !summerCancelled)) return;
    if (summerCancelled) {
      showError('No charge was made. Your seat stays held until its payment time ends.', 'Card payment cancelled');
      navigate(`${location.pathname}?tab=awaiting`, { replace: true, state: null });
      return;
    }
    (async () => {
      try {
        const result = await summerService.confirmCheckout(summerSession);
        if (result.creditedToWallet) {
          showError('The seat was no longer held when the payment arrived, so the amount was added to your wallet.', 'Seat released');
        } else {
          showSuccess('Your Summer course is paid and your seat is confirmed.', 'Payment received');
        }
      } catch (err) {
        showError(errorMessage(err, 'Could not confirm the card payment with Stripe.'));
      } finally {
        await Promise.all([reload(), loadSummer()]);
        navigate(`${location.pathname}?tab=transactions`, { replace: true, state: null });
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summerSession, summerCancelled, authLoading]);

  const payFromWallet = async () => {
    setPayingId(walletPayment.id);
    setPayError('');
    try {
      await summerService.payWithWallet(walletPayment.id);
      showSuccess(`${walletPayment.course.courseCode} is paid from your wallet and your seat is confirmed.`, 'Payment received');
      setWalletPayment(null);
      await Promise.all([reload(), loadSummer()]);
    } catch (err) {
      setPayError(errorMessage(err, 'The payment could not be completed.'));
      await loadSummer();
    } finally {
      setPayingId('');
    }
  };

  const payByCard = async (item) => {
    setPayingId(item.id);
    try {
      const { url } = await summerService.createCheckout(item.id);
      window.location.assign(url);
    } catch (err) {
      showError(errorMessage(err, 'The card payment could not be started.'));
      setPayingId('');
      await loadSummer();
    }
  };

  // Back from Stripe after a successful card payment (Req. 91): confirm with Stripe, reload data, then open Receipt Details.
  useEffect(() => {
    if (authLoading || !stripeSession) return;
    let cancelled = false;
    setConfirmingStripe(true);
    setStripeError('');
    (async () => {
      try {
        const res = await extraHoursService.confirmCheckout(stripeSession);
        if (cancelled) return;
        const settledReqId = res.data?.request?._id;
        await reload();
        if (cancelled) return;
        navigate(`${location.pathname}?tab=transactions`, { replace: true, state: null });
        if (settledReqId) navigate(`/student/transactions/receipts/${settledReqId}`);
      } catch (err) {
        if (!cancelled) {
          setStripeError(err.response?.data?.message || 'Could not confirm the card payment with Stripe.');
          navigate(`${location.pathname}?tab=awaiting`, { replace: true, state: null });
        }
      } finally {
        if (!cancelled) setConfirmingStripe(false);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stripeSession, authLoading]);

  // Coming back from a successful settlement: once the records are loaded, switch to the tab that holds the new
  // document (Deferred for a deferral, Transactions for a payment) and open it.
  const settledId = location.state?.settledId;
  useEffect(() => {
    if (!settledId || loading) return;
    const record = settlements.find((item) => item._id === settledId);
    // A deferral opens its details page on top of the Deferred tab, so Back lands on that tab.
    if (record && isOpenDeferral(record)) {
      navigate(`${location.pathname}?tab=deferred`, { replace: true, state: null });
      navigate(`/student/transactions/deferred/${record._id}`);
      return;
    }
    navigate(`${location.pathname}?tab=transactions`, { replace: true, state: null });
    // A payment opens its receipt details page on top of the Transactions tab, so Back lands on that tab.
    if (record && record.settlementStatus === 'Paid') navigate(`/student/transactions/receipts/${record._id}`);
  }, [settledId, loading, settlements, navigate, location.pathname]);

  const awaiting = useMemo(
    () => requests
      .filter(needsSettlement)
      .sort((a, b) => Number(b.settlementStatus === 'Failed') - Number(a.settlementStatus === 'Failed')
        || new Date(b.createdAt || 0) - new Date(a.createdAt || 0)),
    [requests]
  );

  const openPayOrDefer = (request) => navigate(`/student/awaiting-payments/${request._id}`);

  const requestById = useMemo(() => new Map(requests.map((req) => [req._id, req])), [requests]);
  const settlementById = useMemo(() => new Map(settlements.map((rec) => [rec._id, rec])), [settlements]);

  // Wallet transactions (Req 89) and card payments in one list, newest first. A wallet or card payment views its
  // receipt; a refund views its refund record (from the university back to the wallet).
  const transactionRows = useMemo(() => {
    const walletRows = (wallet?.transactions || []).map((tx) => {
      const id = relatedRequestId(tx);
      const request = requestById.get(id);
      const record = settlementById.get(id);
      const credit = isCredit(tx);
      let document = null;
      if (record) document = credit ? { ...documentFromSettlement(record), type: 'REFUNDED', method: 'Wallet' } : receiptFromSettlement(record);
      return {
        _id: tx._id,
        date: tx.createdAt,
        description: id ? requestRef(id) : String(tx.relatedRequest || 'Wallet transaction'),
        kind: credit ? 'Refund' : 'Wallet payment',
        credit,
        amount: Math.abs(tx.amount),
        balanceAfter: tx.resultingBalance,
        term: request?.term?.name || record?.termName || '',
        document,
        // The details page the row opens: Receipt Details for a payment, Refund Details for a refund.
        detailPath: record ? `/student/transactions/${credit ? 'refunds' : 'receipts'}/${record._id}` : null,
        // Every payment and refund has a PDF: the server serves a refunded request's receipt and its refund record.
        downloadRecord: record && (credit ? record.settlementStatus === 'Refunded' : PDF_STATUSES.includes(record.settlementStatus)) ? record : null,
      };
    });
    // A card payment leaves the wallet as it was, so its balance after is the balance at that moment: the balance
    // after the last wallet transaction before it, or the starting balance (before the first transaction).
    const ledger = [...(wallet?.transactions || [])].sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
    const startingBalance = ledger.length
      ? ledger[0].resultingBalance - (isCredit(ledger[0]) ? 1 : -1) * Math.abs(ledger[0].amount)
      : Number(wallet?.balance || 0);
    const balanceAt = (date) => {
      const before = ledger.filter((tx) => new Date(tx.createdAt || 0) <= new Date(date || 0));
      return before.length ? before[before.length - 1].resultingBalance : startingBalance;
    };
    const cardRows = settlements.filter(isCardPayment).map((record) => ({
      _id: `card-${record._id}`,
      date: record.settledAt,
      description: requestRef(record._id),
      kind: 'Card payment',
      credit: false,
      amount: record.amount,
      balanceAfter: balanceAt(record.settledAt),
      term: record.termName || '',
      document: receiptFromSettlement(record),
      detailPath: `/student/transactions/receipts/${record._id}`,
      downloadRecord: PDF_STATUSES.includes(record.settlementStatus) ? record : null,
    }));
    const summerCardRows = (summer.cardPayments || []).map((payment) => ({
      _id: `summer-card-${payment.id}`,
      date: payment.date,
      description: `Summer Tuition Payment: ${payment.courseCode} (${payment.term})`,
      kind: 'Card payment',
      credit: false,
      amount: payment.amount,
      balanceAfter: balanceAt(payment.date),
      term: payment.term || '',
      document: null,
      detailPath: null,
      downloadRecord: null,
    }));
    return [...walletRows, ...cardRows, ...summerCardRows].sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
  }, [wallet, settlements, requestById, settlementById, summer]);

  // Deferrals (Req 92): still owed, or cancelled later. Only an open deferral has a valid confirmation.
  const deferredRows = useMemo(() => settlements.filter(isDeferral).map((record) => {
    const open = isOpenDeferral(record);
    return {
      _id: record._id,
      reference: record.reference,
      courseList: courseCodes(record),
      hours: record.requestedCreditHours,
      term: record.termName || '',
      amount: record.amount,
      date: record.settledAt,
      kind: open ? 'Deferred' : 'Cancelled',
      open,
      document: open ? documentFromSettlement(record) : null,
      downloadRecord: open ? record : null,
    };
  }).sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0)), [settlements]);

  // Awaiting payment rows carry the same search and filter fields as the other tabs (Status, Term).
  const awaitingRows = useMemo(() => [
    ...(summer.pending || []).map((item) => ({
      _id: `summer-${item.id}`,
      summer: item,
      reference: `${item.course.courseCode} Summer course`,
      courseList: item.course.courseCode,
      term: item.term || '',
      kind: 'Summer seat held',
    })),
    ...awaiting.map((req) => ({
      ...req,
      reference: requestRef(req._id),
      courseList: courseCodes(req),
      term: req.term?.name || '',
      kind: req.settlementStatus === 'Failed' ? 'Payment failed' : 'Awaiting payment choice',
    })),
  ], [awaiting, summer]);

  // Every tab has its own search and filters, kept apart so switching tabs does not carry them over.
  const listTab = tab;
  const rows = tab === 'transactions' ? transactionRows : tab === 'deferred' ? deferredRows : awaitingRows;
  const filters = applied[listTab];
  const query = search[listTab].trim().toLowerCase();

  const visibleRows = rows.filter((row) => {
    if (filters.kind.length && !filters.kind.includes(row.kind)) return false;
    if (filters.term.length && !filters.term.includes(row.term)) return false;
    if (!query) return true;
    const haystack = tab === 'transactions'
      ? `${row.description} ${row.kind}`
      : `${row.reference} ${row.kind} ${row.courseList} ${row.term}`;
    return haystack.toLowerCase().includes(query);
  });

  const optionsOf = (key) => [...new Set(rows.map((row) => row[key]).filter(Boolean))]
    .sort()
    .map((value) => ({ label: value, value }));
  const filterGroups = [
    { key: 'kind', label: tab === 'transactions' ? 'Type' : 'Status', options: optionsOf('kind') },
    { key: 'term', label: 'Term', options: optionsOf('term') },
  ];

  const switchTab = (key) => {
    setSearchParams(key === 'awaiting' ? {} : { tab: key }, { replace: true });
    setDrawerOpen(false);
  };

  const openDrawer = () => {
    setDraft(filters);
    setDrawerOpen(true);
  };
  const toggleDraft = (key, value) => setDraft((prev) => ({
    ...prev,
    [key]: prev[key].includes(value) ? prev[key].filter((item) => item !== value) : [...prev[key], value],
  }));
  const applyDraft = () => {
    setApplied((prev) => ({ ...prev, [listTab]: draft }));
    setDrawerOpen(false);
  };
  const removeFilter = (key, value) => setApplied((prev) => ({
    ...prev,
    [listTab]: { ...prev[listTab], [key]: prev[listTab][key].filter((item) => item !== value) },
  }));
  const clearAll = () => {
    setApplied((prev) => ({ ...prev, [listTab]: EMPTY_FILTERS }));
    setSearch((prev) => ({ ...prev, [listTab]: '' }));
  };

  const activeCount = filters.kind.length + filters.term.length;
  const hasFilters = activeCount > 0 || Boolean(query);

  // A payment row opens Receipt Details, a refund row Refund Details. A wallet transaction with no matching record
  // has nothing to open.
  const openDocument = (row) => {
    if (row.detailPath) navigate(row.detailPath);
  };

  // A Deferred row (open or cancelled) opens its details page, like the details views elsewhere in the app.
  const openDeferral = (row) => navigate(`/student/transactions/deferred/${row._id}`);

  // The row's document as a PDF. A refunded request has two: its refund record, and the receipt of the payment.
  const download = async (row) => {
    const record = row.downloadRecord;
    const type = row.document?.type;
    setDownloadError('');
    try {
      const prefix = type === 'REFUNDED' ? 'Refund_Record' : type === 'DEFERRED' ? 'Deferred_Confirmation' : 'Payment_Receipt';
      const kind = record.settlementStatus === 'Refunded' ? (type === 'REFUNDED' ? 'refund' : 'receipt') : undefined;
      await extraHoursService.downloadSettlementDocumentPDF(record._id, `${prefix}_${record.reference}.pdf`, kind);
    } catch (err) {
      setDownloadError(err.message || 'The PDF could not be downloaded. Try again.');
    }
  };

  // Set widths, as on the Deferred tab, so spare width is shared instead of all going to one column.
  // No Status column: a failed payment shows only as Retry in Actions (its gateway reason is not shown here).
  const awaitingColumns = [
    {
      key: 'reference',
      title: 'Reference',
      // Removed width: '30%'
      render: (value, req) => (req.summer
        ? (
          <>
            {value}
            {/* <span className="wallet-cell__meta wallet-cell__meta--block">Pay before {dateTime(req.summer.paymentDeadline)}</span> */}
          </>
        )
        : value),
    },
    // { key: 'hours', title: 'Hours', nowrap: true, render: (_, req) => hoursLabel(req.summer ? req.summer.creditHours : req.requestedCreditHours) },
        { key: 'hours', title: 'Credit Hours', nowrap: true, render: (_, req) => hoursLabel(req.summer ? req.summer.creditHours : req.requestedCreditHours) },
    { key: 'total', title: 'Total', nowrap: true, render: (_, req) => money(req.summer ? req.summer.amount : req.itemizedCost?.totalCost) },
    // {
    //   key: 'actions',
    //   title: 'Actions',
    //   nowrap: true,
    //   // Removed width: '36%'
    //   render: (_, req) => (req.summer
    //     ? (
    //       // Changed to 'center' to align with the header
    //       <div className="wallet-row-actions" style={{ display: 'flex', justifyContent: 'center', width: '100%' }}>
    //         <button
    //           type="button"
    //           className="wallet-btn wallet-btn--row"
    //           disabled={Boolean(payingId)}
    //           onClick={() => { setPayError(''); setWalletPayment(req.summer); }}
    //         >
    //           Pay
    //         </button>
    //       </div>
    //     )
    //     : (
    //       <div style={{ display: 'flex', justifyContent: 'center', width: '100%' }}>
    //         <button type="button" className="wallet-btn wallet-btn--row" onClick={() => openPayOrDefer(req)}>
    //           {req.settlementStatus === 'Failed' ? 'Retry' : 'Pay / Defer'}
    //         </button>
    //       </div>
    //     )),
    // },
           {
      key: 'actions',
      title: 'Actions',
      nowrap: true,
      render: (_, req) => (req.summer
        ? (
          <button
            type="button"
            className="wallet-btn wallet-btn--row"
            disabled={Boolean(payingId)}
            onClick={() => { setPayError(''); setWalletPayment(req.summer); }}
          >
            Pay
          </button>
        )
        : (
          <button type="button" className="wallet-btn wallet-btn--row" onClick={() => openPayOrDefer(req)}>
            {req.settlementStatus === 'Failed' ? 'Retry' : 'Pay / Defer'}
          </button>
        )),
    },
  ];

  const docName = (row) => {
    const type = row.document?.type;
    if (type === 'REFUNDED') return 'refund record';
    return type === 'DEFERRED' ? 'deferred-payment confirmation' : 'payment receipt';
  };

  // The row opens its document, like every other clickable table. Actions holds only Download PDF, always
  // visible (the shared icon-btn, like Edit on Academic Terms). A cancelled deferral has no document.
  const renderActions = (row) => {
    if (!row.document) return <span className="wallet-cell__meta">No document</span>;
    if (!row.downloadRecord) return <span className="wallet-cell__meta">No PDF</span>;
    return (
      <DownloadIconButton
        onClick={(event) => {
          event.stopPropagation();
          download(row);
        }}
        title="Download PDF"
        label={`Download ${docName(row)} as PDF`}
      />
    );
  };

  const transactionColumns = [
    { key: 'date', title: 'Date', nowrap: true, render: (value) => formatDate(value) },
    { key: 'description', title: 'Related request' },
    { key: 'kind', title: 'Type', nowrap: true },
    {
      key: 'amount',
      title: 'Amount',
      nowrap: true,
      render: (value, row) => (
        <span className="wallet-amount">
          {row.credit ? '+' : '−'} {money(value)}
        </span>
      ),
    },
    { key: 'balanceAfter', title: 'Balance after', nowrap: true, render: (value) => money(value) },
    { key: 'actions', title: 'Actions', nowrap: true, render: (_, row) => renderActions(row) },
  ];

  // Set widths so spare width is shared across the columns (left to the browser, it all went to Reference and
  // opened a wide gap before Amount). A long reference wraps inside its cell instead of widening the table.
  const deferredColumns = [
    { key: 'reference', title: 'Reference', width: '40%', render: (value) => <span className="wallet-ref">{value}</span> },
    { key: 'amount', title: 'Amount', nowrap: true, width: '20%', render: (value) => money(value) },
    { key: 'date', title: 'Date', nowrap: true, width: '24%', render: (value) => formatDate(value) },
    { key: 'actions', title: 'Actions', nowrap: true, width: '16%', render: (_, row) => renderActions(row) },
  ];

  const emptyMessage = confirmingStripe
    ? 'Confirming your Stripe payment…'
    : loading
      ? 'Loading…'
      : hasFilters
        ? 'No records match the current filters.'
        : tab === 'awaiting'
          ? 'No extra-hours fees to pay or defer, and no Summer seats waiting for payment.'
          : tab === 'transactions'
            ? 'No payments or refunds yet. Wallet payments, card payments and refunds appear here.'
            : 'No deferred fees. A fee you defer to your next installment appears here with its confirmation.';

  const searchPlaceholder = {
    awaiting: 'Search by request ID, e.g. REQ-000313',
    transactions: 'Search by request ID, e.g. REQ-000313',
    deferred: 'Search by reference, e.g. DEF-INST',
  }[tab];

  return (
    <section className="acct-page wallet-page">
      {(error || downloadError || stripeError || summerError) && (
        <div className="wallet-error" role="alert">
          <span>{error || downloadError || stripeError || summerError}</span>
          {error && (
            <button type="button" className="wallet-btn wallet-btn--outline wallet-btn--sm" onClick={reload}>Try again</button>
          )}
        </div>
      )}

      {/* Toolbar like Swap Requests: tab chips on the left, the wallet balance on the right (Req 89), shown on every tab. */}
      <div className="wallet-toolbar">
      <div className="wallet-tabs" role="tablist" aria-label="Payments sections">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            id={`wallet-tab-${item.key}`}
            aria-selected={tab === item.key}
            aria-controls="wallet-tabpanel"
            className={`chip${tab === item.key ? ' is-active' : ''}`}
            onClick={() => switchTab(item.key)}
          >
            {item.key === 'awaiting' && !loading && awaitingRows.length > 0
              ? `${item.label} (${awaitingRows.length})`
              : item.label}
          </button>
        ))}
      </div>
        <p className="wallet-history__balance">
          Your balance <strong>{wallet ? money(wallet.balance) : '—'}</strong>
        </p>
      </div>

      <div
        id="wallet-tabpanel"
        role="tabpanel"
        aria-labelledby={`wallet-tab-${tab}`}
        className={`wallet-panel wallet-panel--${tab}`}
      >
        <section className="filter-bar" aria-label={`${TABS.find((item) => item.key === tab).label} filters`}>
          <div className="filter-bar__field filter-bar__field--grow">
            <label htmlFor="wallet-history-search">Search</label>
            <input
              id="wallet-history-search"
              type="search"
              value={search[listTab]}
              onChange={(event) => setSearch((prev) => ({ ...prev, [listTab]: event.target.value }))}
              placeholder={searchPlaceholder}
            />
          </div>
          <div className="filter-bar__actions">
            <FilterTrigger count={activeCount} onClick={openDrawer} />
          </div>
        </section>

        {hasFilters && (
          <div className="active-filters" aria-label="Active filters">
            {query && (
              <span className="active-filters__chip">
                Search: {search[listTab].trim()}
                <button type="button" aria-label="Remove search filter" onClick={() => setSearch((prev) => ({ ...prev, [listTab]: '' }))}>×</button>
              </span>
            )}
            {filterGroups.flatMap((group) => filters[group.key].map((value) => (
              <span key={`${group.key}-${value}`} className="active-filters__chip">
                {group.label}: {value}
                <button type="button" aria-label={`Remove ${group.label} filter ${value}`} onClick={() => removeFilter(group.key, value)}>×</button>
              </span>
            )))}
            <button type="button" className="active-filters__clear" onClick={clearAll}>Clear All</button>
          </div>
        )}

        {tab === 'awaiting' && (
          <Table
            columns={awaitingColumns}
            data={loading ? [] : visibleRows}
            keyField="_id"
            emptyMessage={emptyMessage}
            onRowClick={openPayOrDefer}
            isRowClickable={(req) => !req.summer}
            rowTitle={(req) => (req.summer ? undefined : `Pay or defer ${requestRef(req._id)}`)}
          />
        )}

        {tab === 'transactions' && (
          <Table
            columns={transactionColumns}
            data={loading ? [] : visibleRows}
            keyField="_id"
            emptyMessage={emptyMessage}
            onRowClick={openDocument}
            rowTitle={(row) => (row.detailPath ? `View the ${docName(row)}` : undefined)}
          />
        )}

        {tab === 'deferred' && (
          <Table
            columns={deferredColumns}
            data={loading ? [] : visibleRows}
            keyField="_id"
            emptyMessage={emptyMessage}
            onRowClick={openDeferral}
            rowTitle={(row) => `View deferral ${row.reference}`}
          />
        )}
      </div>

            {walletPayment && (
        <ConfirmDialog
          idPrefix="summer-pay"
          title={`Pay ${money(walletPayment.amount)}`}
          description={`${walletPayment.course.courseCode} (${walletPayment.term}). Choose how you want to pay.`}
          confirmLabel="" 
          cancelLabel="Cancel"
          busy={payingId === walletPayment.id}
          
          // THIS IS THE FIX: Check balance and show error if insufficient
          error={
            payError || 
            (Number(wallet?.balance || 0) < walletPayment.amount 
              ? `Insufficient wallet balance. You need ${money(walletPayment.amount)} but your wallet has ${money(wallet?.balance || 0)}.`
              : '')
          }
          
          onCancel={() => setWalletPayment(null)}
          onConfirm={() => {}} 
        >
          <div style={{ 
            display: 'flex', 
            flexDirection: 'row', // Puts them side by side
            gap: '12px', 
            marginTop: '16px', 
            marginBottom: '16px',
            justifyContent: 'center' 
          }}>
            <button 
              type="button"
              className="wallet-btn wallet-btn--row" 
              onClick={payFromWallet}
              disabled={payingId === walletPayment.id || Number(wallet?.balance || 0) < walletPayment.amount}
              style={{ flex: 1 }} // Makes them equal width
            >
              Pay from Wallet
            </button>
            <button 
              type="button"
              className="wallet-btn wallet-btn--row" 
              onClick={() => payByCard(walletPayment)}
              disabled={payingId === walletPayment.id}
              style={{ flex: 1 }} // Makes them equal width
            >
              Pay by Card
            </button>
          </div>
        </ConfirmDialog>
      )}

      <FilterDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        groups={filterGroups}
        selected={draft}
        onToggle={toggleDraft}
        onApply={applyDraft}
        onClear={() => setDraft(EMPTY_FILTERS)}
        canApply={!sameFilters(draft, filters)}
      />
    </section>
  );
}
