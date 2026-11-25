import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../../../hooks/useAuth';
import StatusText from '../../../components/common/StatusText/StatusText';
import DownloadIconButton from '../../../components/common/DownloadIconButton/DownloadIconButton';
import extraHoursService from '../../../services/extraHoursService';
import FeeCoursesTable from './FeeCoursesTable';
import { formatDate, hoursLabel, installmentName, isDeferral, isOpenDeferral, money, useWalletData } from './walletData';
import '../../../components/common/ProfileView/AccountProfileView.css';
import './wallet.css';

/**
 * Deferred payment details (Reqs 92, 94), opened from a row of the Deferred tab of Payments.
 * A page, not a dialog, like every other details view: the old receipt-style dialog scrolled both ways.
 * Two cards: the deferral (reference with the Download confirmation icon, then the facts the student needs) and its
 * courses. A cancelled deferral shows "Cancelled" where the icon would be, since it has no confirmation.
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

      <article className="acct-card">
        {/* The reference on the left; on the right the confirmation download (the shared card icon, like Download
            as PDF on the weekly schedule), or "Cancelled" when the deferral was cancelled and has no confirmation. */}
        <header className="wallet-detail__head">
          <h2 className="acct-identity__name wallet-ref">{record.reference}</h2>
          {open ? (
            <DownloadIconButton
              onClick={download}
              disabled={downloading}
              title="Download confirmation (PDF)"
              label="Download the deferred-payment confirmation as PDF"
            />
          ) : (
            <StatusText tone="muted">Cancelled</StatusText>
          )}
        </header>

        <dl className="acct-grid wallet-detail__grid">
          <div className="acct-field">
            <dt className="acct-label">{open ? 'Amount due' : 'Amount'}</dt>
            <dd className="acct-value">{money(record.amount)}</dd>
          </div>
          <div className="acct-field">
            <dt className="acct-label">Due with</dt>
            <dd className="acct-value">{open ? installmentName(record.termName) : '—'}</dd>
          </div>
          <div className="acct-field">
            <dt className="acct-label">Confirmed on</dt>
            <dd className="acct-value">{formatDate(record.settledAt)}</dd>
          </div>
          <div className="acct-field">
            <dt className="acct-label">Term</dt>
            <dd className="acct-value">{record.termName || '—'}</dd>
          </div>
          <div className="acct-field">
            <dt className="acct-label">Extra hours</dt>
            <dd className="acct-value">{hoursLabel(record.requestedCreditHours)}</dd>
          </div>
        </dl>
      </article>

      <FeeCoursesTable record={record} request={request} />
    </section>
  );
}
