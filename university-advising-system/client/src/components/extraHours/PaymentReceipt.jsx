import React, { useState, useEffect } from 'react';
import Table from '../common/Table/Table';
import gucLogo from '../../assets/images/guc.png';
import { useAuth } from '../../hooks/useAuth';
import '../common/SlotChangeRequests/slotChangeRequestAccount.css';
import extraHoursService from '../../services/extraHoursService';
import { formatDate, courseLines } from '../../utils/extraHoursFormat';
import './extraHoursShared.css';

import './PaymentReceipt.css';
/**
 * Single receipt / deferred-confirmation component (Req 94), used by the wallet modal,
 * the post-payment success screen and the legacy student extra-hours page.
 *
 * Paid:      shows transaction reference + payment method.
 * Deferred:  shows related installment, amount due and confirmation date, and is never called a receipt.
 * Each fact is stated once: title, one sentence, then a plain label/value list (no boxes inside the card).
 */
export default function PaymentReceipt({
  document,
  onClose,
  isModal = true,
  onDownload,
  mode = 'view', // 'view' | 'success'
  closeLabel = 'Close'
}) {
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState(null);
  const [copied, setCopied] = useState(false);
  const { user } = useAuth() || {};
  const studentName = user?.name || user?.fullName || '';
  const studentId = user?.studentId || '';

  // Esc closes the dialog
  useEffect(() => {
    if (!isModal || !onClose) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isModal, onClose]);

  if (!document) return null;

  const isDeferred = document.type === 'DEFERRED' || document.isDeferred === true;
  const isRefunded = document.type === 'REFUNDED';
  const reference = document.reference || document.transactionReference || document.installmentReference || 'REF-PENDING';
  const amount = Number(document.amount || document.amountDue || document.totalCost || 0);
  const termName = document.term || 'Winter 2026';
  const hours = document.hours || document.requestedCreditHours || 4;
  const courses = document.courses || [];
  const dateValue = document.date || document.confirmedAt || document.paidAt;
  const dateStr = dateValue ? formatDate(dateValue, true) : formatDate(new Date(), true);

  const methodLabel = document.method || document.paymentMethod
    ? (document.paymentMethod === 'WALLET' ? 'Student Digital Wallet' : document.paymentMethod === 'GATEWAY' ? 'Payment Gateway (Sandbox)' : document.method)
    : (isDeferred ? 'Next University Installment' : 'Payment Gateway (Sandbox)');

  const title = isRefunded
    ? 'Refund record'
    : isDeferred
    ? (mode === 'success' ? 'Deferral confirmed' : 'Deferred-payment confirmation')
    : (mode === 'success' ? 'Payment completed' : 'Payment receipt');

  const sentence = isRefunded
    ? 'This amount was returned to your wallet.'
    : mode === 'success'
    ? 'Your extra hours are now active.'
    : isDeferred
    ? 'Confirms the deferral of your extra-hours fee.'
    : 'Confirms settlement of your approved extra credit hours.';

  const rows = isRefunded
    ? [
        ['Reference', reference],
        ['Amount refunded', `EGP ${amount.toLocaleString()}`],
        ['Refunded to', methodLabel],
        ['Date', dateStr]
      ]
    : isDeferred
    ? [
        ['Installment reference', reference],
        ['Amount due', `EGP ${amount.toLocaleString()}`],
        ['Related installment', document.relatedInstallment || methodLabel || 'Next University Installment'],
        ['Confirmation date', dateStr]
      ]
    : [
        ['Transaction reference', reference],
        ['Amount paid', `EGP ${amount.toLocaleString()}`],
        ['Payment method', methodLabel],
        ['Date', dateStr]
      ];

  const lines = courseLines({ courses, itemizedCost: document.itemizedCost });
  const referenceLabel = isRefunded ? 'Reference' : isDeferred ? 'Installment reference' : 'Transaction reference';
  const methodRowLabel = isRefunded ? 'Refunded to' : isDeferred ? 'Settlement' : 'Payment method';
  const methodRowValue = isDeferred ? (document.relatedInstallment || methodLabel || 'Next University Installment') : methodLabel;
  const totalLabel = isRefunded ? 'Amount refunded' : isDeferred ? 'Amount due' : 'Amount paid';

  const handleCopy = () => {
    navigator.clipboard?.writeText(reference);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleDownload = async () => {
    if (onDownload) return onDownload();
    setDownloading(true);
    setDownloadError(null);
    try {
      if (document.requestId) {
        await extraHoursService.downloadSettlementDocumentPDF(
          document.requestId,
          isDeferred ? `Deferred_Confirmation_${reference}.pdf` : `Payment_Receipt_${reference}.pdf`
        );
      } else {
        throw new Error('This document has no saved record to download.');
      }
    } catch (err) {
      setDownloadError(err.message || 'Failed to download the PDF.');
    } finally {
      setDownloading(false);
    }
  };


  const cardContent = (
    <div
      className={`receipt-document-container${isDeferred ? ' is-deferred' : ''}${isModal ? ' is-modal' : ''}`}
    >
      <div className="extra-hours-stripe" style={{ '--stripe-radius': `${isModal ? 12 : 8}px` }}/>

      {/* Title and issuer on the left, the university logo on the right */}
      <header className="payment-receipt__head">
        <div>
          <h3 className="payment-receipt__h3-1">{title}</h3>
          <p className="payment-receipt__issuer">German University in Cairo</p>
        </div>
        <img className="payment-receipt__logo" src={gucLogo} alt="German University in Cairo" />
      </header>

      {/* Who it is for on the left, reference and date on the right */}
      <div className="payment-receipt__meta">
        <div>
          <p className="payment-receipt__meta-label">Student</p>
          <p className="payment-receipt__meta-text">{studentName || '—'}</p>
          {studentId && <p className="payment-receipt__meta-sub">{studentId}</p>}
        </div>
        <dl className="payment-receipt__meta-list">
          <div>
            <dt>{referenceLabel}</dt>
            <dd>
              {reference}
              <button type="button" onClick={handleCopy} className="payment-receipt__button-1">
                {copied ? 'Copied' : 'Copy'}
              </button>
            </dd>
          </div>
          <div>
            <dt>{isDeferred ? 'Confirmation date' : 'Date'}</dt>
            <dd>{dateStr}</dd>
          </div>
        </dl>
      </div>

      {/* The courses the fee covers, like the lines of a receipt */}
      {!isRefunded && (
        <Table
          columns={[
            { key: 'no', title: 'No.', width: '8%', nowrap: true },
            { key: 'description', title: 'Description' },
            { key: 'hours', title: 'Hours', width: '11%', nowrap: true },
            { key: 'rate', title: 'Rate', width: '17%', nowrap: true },
            { key: 'total', title: 'Total', width: '16%', nowrap: true },
          ]}
          data={lines.map((line, index) => ({
            id: `${line.code}-${index}`,
            no: index + 1,
            description: [line.code, line.name].filter(Boolean).join(' · '),
            hours: line.hours,
            rate: `EGP ${Number(line.rate).toLocaleString()}`,
            total: `EGP ${Number(line.subtotal).toLocaleString()}`,
          }))}
          keyField="id"
          emptyMessage={`${termName} · +${hours} hrs`}
        />
      )}

      {/* Note on the left, how it was settled and the total on the right */}
      <div className="payment-receipt__foot">
        <div className="payment-receipt__note">
          <p className="payment-receipt__meta-label">Note</p>
          <p className="payment-receipt__meta-text">{sentence}</p>
          {isDeferred && (
            <p className="payment-receipt__meta-text">
              <strong>This is not a paid receipt.</strong> Payment is due with your next university installment.
            </p>
          )}
        </div>
        <div className="payment-receipt__totals">
          <div className="payment-receipt__totals-row">
            <span>{methodRowLabel}</span>
            <span>{methodRowValue}</span>
          </div>
          {!isRefunded && (
            <div className="payment-receipt__totals-row">
              <span>Term</span>
              <span>{termName}</span>
            </div>
          )}
          <div className="payment-receipt__total">
            <span>{totalLabel}</span>
            <strong>EGP {amount.toLocaleString()}</strong>
          </div>
        </div>
      </div>

      <p className="payment-receipt__thanks">{isDeferred ? 'Thank you for confirming your payment choice.' : 'Thank you for your payment.'}</p>

      {downloadError && (
        <div className="payment-receipt__div-7">
          {downloadError}
        </div>
      )}

      <div className="payment-receipt__div-8">
        {onClose && (
          <button type="button" onClick={onClose} className="slot-request__btn slot-request__btn--outline">
            {closeLabel}
          </button>
        )}
        {!isRefunded && (
          <button type="button" onClick={handleDownload} disabled={downloading} className="slot-request__btn slot-request__btn--primary">
            {downloading ? 'Generating PDF...' : isDeferred ? 'Download confirmation (PDF)' : 'Download receipt (PDF)'}
          </button>
        )}
      </div>
    </div>
  );

  if (!isModal) return cardContent;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="payment-receipt__div-9"
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
    >
      {cardContent}
    </div>
  );
}
