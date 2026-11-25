import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../../../hooks/useAuth';
import DownloadIconButton from '../../../components/common/DownloadIconButton/DownloadIconButton';
import extraHoursService from '../../../services/extraHoursService';
import FeeCoursesTable from './FeeCoursesTable';
import { formatDate, hoursLabel, money, receiptFromSettlement, useWalletData } from './walletData';
import '../../../components/common/ProfileView/AccountProfileView.css';
import './wallet.css';

// A paid fee has a receipt, and keeps it after a later refund (the refund has its own record).
const hasReceipt = (record) => ['WALLET', 'GATEWAY'].includes(record?.settlementOption)
  && ['Paid', 'Refunded'].includes(record?.settlementStatus);
const hasRefund = (record) => record?.settlementStatus === 'Refunded';

/**
 * Receipt Details (Req 94) and Refund Details (Req 102), opened from a row of the Transactions tab of Payments:
 * a wallet or card payment opens its receipt (/student/transactions/receipts/:id), a refund its refund record
 * (/student/transactions/refunds/:id, with `refund`). A payment also opens its receipt right after it succeeds.
 * Same layout as Deferred Payment Details: one card with the reference and the Download PDF icon, then the facts in
 * the account grid; the courses table under it.
 */
export default function ReceiptDetailsPage({ refund = false }) {
  const { id } = useParams();
  const { user, loading: authLoading } = useAuth();
  const { loading, error, requests, settlements, reload } = useWalletData({
    studentId: user?.studentId,
    ready: !authLoading,
    withSettlements: true,
  });
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');

  const record = settlements.find((item) => item._id === id && (refund ? hasRefund(item) : hasReceipt(item)));
  const noun = refund ? 'refund record' : 'receipt';

  if (loading) {
    return <section className="acct-page wallet-page"><p className="wallet-state">Loading the {noun}…</p></section>;
  }

  if (!record) {
    return (
      <section className="acct-page wallet-page">
        {error && (
          <div className="wallet-error" role="alert">
            <span>{error}</span>
            <button type="button" className="wallet-btn wallet-btn--outline wallet-btn--sm" onClick={reload}>Try again</button>
          </div>
        )}
        <article className="acct-card wallet-state-card">
          <p className="wallet-state">This {noun} could not be found.</p>
          <Link to="/student/transactions?tab=transactions" className="wallet-btn wallet-btn--outline">Back to transactions</Link>
        </article>
      </section>
    );
  }

  const receipt = receiptFromSettlement(record);
  const request = requests.find((item) => item._id === id);
  const refundedAt = hasRefund(record)
    ? (record.refundHistory || [])[record.refundHistory.length - 1]?.refundedAt || record.settledAt
    : null;

  const download = async () => {
    setDownloading(true);
    setDownloadError('');
    try {
      // A refunded request has two PDFs, so name the one wanted (the server's default for it is the refund record).
      const filename = `${refund ? 'Refund_Record' : 'Payment_Receipt'}_${record.reference}.pdf`;
      await extraHoursService.downloadSettlementDocumentPDF(record._id, filename, refund ? 'refund' : receipt.downloadKind);
    } catch (err) {
      setDownloadError(err.message || 'The PDF could not be downloaded. Try again.');
    } finally {
      setDownloading(false);
    }
  };

  // The refund page leads with where the money went and when; the receipt with how and when it was paid.
  const fields = refund
    ? [
      ['Amount refunded', money(record.amount)],
      ['Refunded to', 'Wallet'],
      ['Refunded on', formatDate(refundedAt)],
      ['Term', record.termName || '—'],
      ['Extra hours', hoursLabel(record.requestedCreditHours)],
    ]
    : [
      ['Amount paid', money(record.amount)],
      ['Payment method', receipt.method],
      ['Paid on', formatDate(record.settledAt)],
      ['Term', record.termName || '—'],
      ['Extra hours', hoursLabel(record.requestedCreditHours)],
      ...(refundedAt ? [['Refunded on', formatDate(refundedAt)]] : []),
    ];

  return (
    <section className="acct-page wallet-page">
      {(error || downloadError) && (
        <div className="wallet-error" role="alert">
          <span>{downloadError || error}</span>
          {!downloadError && (
            <button type="button" className="wallet-btn wallet-btn--outline wallet-btn--sm" onClick={reload}>Try again</button>
          )}
        </div>
      )}

      <article className="acct-card">
        <header className="wallet-detail__head">
          <h2 className="acct-identity__name wallet-ref">{record.reference}</h2>
          <DownloadIconButton
            onClick={download}
            disabled={downloading}
            title={refund ? 'Download refund record (PDF)' : 'Download receipt (PDF)'}
            label={refund ? 'Download the refund record as PDF' : 'Download the payment receipt as PDF'}
          />
        </header>

        <dl className="acct-grid wallet-detail__grid">
          {fields.map(([label, value]) => (
            <div key={label} className="acct-field">
              <dt className="acct-label">{label}</dt>
              <dd className="acct-value">{value}</dd>
            </div>
          ))}
        </dl>
      </article>

      <FeeCoursesTable record={record} request={request} />
    </section>
  );
}
