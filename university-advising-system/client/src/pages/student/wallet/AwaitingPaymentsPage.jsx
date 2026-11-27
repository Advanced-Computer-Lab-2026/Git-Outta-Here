import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Table from '../../../components/common/Table/Table';
import StatusText from '../../../components/common/StatusText/StatusText';
import PaymentReceipt from '../../../components/extraHours/PaymentReceipt';
import { useAuth } from '../../../hooks/useAuth';
import {
  courseCodes,
  documentFromSettlement,
  failureReason,
  hoursLabel,
  money,
  needsSettlement,
  requestRef,
  useWalletData,
} from './walletData';
import '../../../components/common/ProfileView/AccountProfileView.css';
import './wallet.css';

/**
 * Awaiting Payments (Reqs 90-93): the only place a student pays or defers an extra-hours fee.
 * A list page like the others: the Students-style table, nothing above it. One row per approved request not yet
 * paid or deferred (failed card payments first); Settle, or Retry after a failed payment, opens Pay or Defer.
 * The balance is not shown here: the Pay or Defer page shows it on the wallet option, where it is needed (Req 91).
 * After a successful settlement the student returns here with the receipt or deferral confirmation open (Req 94).
 */
export default function AwaitingPaymentsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, loading: authLoading } = useAuth();
  const { loading, error, requests, settlements, reload } = useWalletData({
    studentId: user?.studentId,
    ready: !authLoading,
    withSettlements: true,
  });
  const [receipt, setReceipt] = useState(null);

  // Coming back from a successful settlement: open its document once the records are loaded.
  const settledId = location.state?.settledId;
  useEffect(() => {
    if (!settledId || loading) return;
    const record = settlements.find((item) => item._id === settledId);
    if (record) setReceipt(documentFromSettlement(record));
    navigate(location.pathname, { replace: true, state: null });
  }, [settledId, loading, settlements, navigate, location.pathname]);

  const awaiting = useMemo(
    () => requests
      .filter(needsSettlement)
      .sort((a, b) => Number(b.settlementStatus === 'Failed') - Number(a.settlementStatus === 'Failed')
        || new Date(b.createdAt || 0) - new Date(a.createdAt || 0)),
    [requests]
  );

  const openPayOrDefer = (request) => navigate(`/student/awaiting-payments/${request._id}`);

  const columns = [
    { key: 'reference', title: 'Reference', nowrap: true, render: (_, req) => requestRef(req._id) },
    {
      key: 'courses',
      title: 'Courses',
      render: (_, req) => (
        <div className="wallet-cell">
          <span>{courseCodes(req) || 'No courses recorded'}</span>
          <span className="wallet-cell__meta">
            {[req.term?.name, hoursLabel(req.requestedCreditHours)].filter(Boolean).join(' · ')}
          </span>
        </div>
      ),
    },
    {
      key: 'status',
      title: 'Status',
      render: (_, req) => {
        const reason = failureReason(req);
        return (
          <div className="wallet-cell">
            {reason
              ? <StatusText tone="danger">Payment failed</StatusText>
              : <StatusText tone="pending">Awaiting payment choice</StatusText>}
            {reason && <span className="wallet-cell__meta">{reason}</span>}
          </div>
        );
      },
    },
    { key: 'total', title: 'Total', nowrap: true, render: (_, req) => money(req.itemizedCost?.totalCost) },
    {
      key: 'actions',
      title: 'Actions',
      nowrap: true,
      render: (_, req) => (
        <button type="button" className="wallet-btn wallet-btn--primary wallet-btn--sm" onClick={() => openPayOrDefer(req)}>
          {req.settlementStatus === 'Failed' ? 'Retry' : 'Settle'}
        </button>
      ),
    },
  ];

  return (
    <section className="acct-page wallet-page wallet-page--awaiting">
      {error && (
        <div className="wallet-error" role="alert">
          <span>{error}</span>
          <button type="button" className="wallet-btn wallet-btn--outline wallet-btn--sm" onClick={reload}>Try again</button>
        </div>
      )}

      <Table
        columns={columns}
        data={loading ? [] : awaiting}
        keyField="_id"
        emptyMessage={<span className="wallet-empty">{loading ? 'Loading…' : 'No extra-hours fees to pay or defer.'}</span>}
        onRowClick={openPayOrDefer}
        rowTitle={(req) => `Pay or defer ${requestRef(req._id)}`}
      />

      {receipt && <PaymentReceipt document={receipt} isModal onClose={() => setReceipt(null)} />}
    </section>
  );
}
