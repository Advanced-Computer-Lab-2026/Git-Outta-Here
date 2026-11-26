import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../../../hooks/useAuth';
import extraHoursService from '../../../services/extraHoursService';
import FeeDetailsCard from './FeeDetailsCard';
import { formatDate, hoursLabel, installmentName, isDeferral, isOpenDeferral, money, useWalletData } from './walletData';
import '../../../components/common/ProfileView/AccountProfileView.css';
import './wallet.css';

/**
 * Deferred payment details (Reqs 92, 94), opened from a row of the Deferred tab of Payments.
 * A page, not a dialog, like every other details view: the old receipt-style dialog scrolled both ways.
 * One card, like the request card of Extra Hours Financials (FeeDetailsCard): the tabs Deferral details and Courses,
 * with the Download confirmation icon on the tab line. A cancelled deferral has no confirmation, so it has no icon
 * and its Status reads Cancelled.
 * The formal document (logo, student block, itemised lines) lives in the PDF only.
 */
export default function DeferredDetailsPage() {
  const { id } = useParams();
  const { user, loading: authLoading } = useAuth();
  const { loading, error, requests, settlements, reload } = useWalletData({
    studentId: user?.studentId,
    ready: !authLoading,
    withSettlements: true,
  });
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');

  const record = settlements.find((item) => item._id === id && isDeferral(item));

  if (loading) {
    return <section className="acct-page wallet-page"><p className="wallet-state">Loading the deferral…</p></section>;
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
          <p className="wallet-state">This deferred payment could not be found.</p>
          <Link to="/student/transactions?tab=deferred" className="wallet-btn wallet-btn--outline">Back to deferred payments</Link>
        </article>
      </section>
    );
  }

  const open = isOpenDeferral(record);
  const request = requests.find((item) => item._id === id);
  // A cancelled deferral stays listed, with when it was cancelled (Req. 102).
  const cancellation = (record.refundHistory || []).find((entry) => entry.type === 'DEFERRED_CANCEL');

  const download = async () => {
    setDownloading(true);
    setDownloadError('');
    try {
      await extraHoursService.downloadSettlementDocumentPDF(record._id, `Deferred_Confirmation_${record.reference}.pdf`);
    } catch (err) {
      setDownloadError(err.message || 'The PDF could not be downloaded. Try again.');
    } finally {
      setDownloading(false);
    }
  };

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

      <FeeDetailsCard
        detailsLabel="Deferral details"
        fields={[
          ['Reference', <span className="wallet-ref">{record.reference}</span>],
          // A status inside a card field: coloured text in the field's own size, no dot.
          ['Status', <span className={`acct-status acct-status--${open ? 'pending' : 'muted'}`}>{open ? 'Deferred' : 'Cancelled'}</span>],
          [open ? 'Amount due' : 'Amount', money(record.amount)],
          ['Due with', open ? installmentName(record.termName) : '—'],
          ['Confirmed on', formatDate(record.settledAt)],
          ...(!open && cancellation ? [['Cancelled on', formatDate(cancellation.refundedAt)]] : []),
          ...(!open && record.cancellationReason ? [['Cancellation reason', record.cancellationReason]] : []),
          ['Term', record.termName || '—'],
          ['Extra hours', hoursLabel(record.requestedCreditHours)],
        ]}
        record={record}
        request={request}
        download={open ? {
          onClick: download,
          disabled: downloading,
          title: 'Download confirmation (PDF)',
          label: 'Download the deferred-payment confirmation as PDF',
        } : null}
      />
    </section>
  );
}
