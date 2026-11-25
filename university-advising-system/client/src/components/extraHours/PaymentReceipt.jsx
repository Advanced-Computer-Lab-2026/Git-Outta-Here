import React, { useState, useEffect } from 'react';
import { DownloadIcon } from '../common/TransferIcons/TransferIcons';
import extraHoursService from '../../services/extraHoursService';
import { formatDate } from '../../utils/extraHoursFormat';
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
  downloadable = true, // false hides the PDF button
  mode = 'view', // 'view' | 'success'
  closeLabel = 'Close'
}) {
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState(null);
  const [copied, setCopied] = useState(false);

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

  // "Wallet", or "Card ending 4242" (the last four digits when known).
  const cardLabel = document.cardLast4 ? `Card ending ${document.cardLast4}` : 'Card';
  const methodLabel = document.paymentMethod === 'WALLET'
    ? 'Wallet'
    : document.paymentMethod === 'GATEWAY'
    ? cardLabel
    : document.method || (isDeferred ? 'Next University Installment' : cardLabel);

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
        const prefix = isRefunded ? 'Refund_Record' : isDeferred ? 'Deferred_Confirmation' : 'Payment_Receipt';
        // A refunded request has two PDFs: its refund record, and the receipt of the payment before the refund.
        const kind = document.downloadKind || (isRefunded ? 'refund' : undefined);
        await extraHoursService.downloadSettlementDocumentPDF(document.requestId, `${prefix}_${reference}.pdf`, kind);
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
      <div className="extra-hours-stripe" style={{ '--stripe-radius': `${isModal ? 12 : 14}px` }}/>
      <h3 className="payment-receipt__h3-1">
        {title}
      </h3>
      <p className="payment-receipt__p-1">{sentence}</p>

      {/* Required wording for deferrals (Req 94): stated once */}
      {isDeferred && (
        <p className="payment-receipt__p-2">
          <strong>This is not a paid receipt.</strong> Payment is due with your next university installment.
        </p>
      )}

      {/* Label / value list: dividers instead of nested boxes */}
      <div className="payment-receipt__div-1">
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="payment-receipt__div-2"
          >
            <span className="payment-receipt__label">{label}</span>
            <span className="payment-receipt__span-2">
              {value}
              {(label === 'Transaction reference' || label === 'Installment reference') && (
                <button
                  type="button"
                  onClick={handleCopy}
                  className="payment-receipt__button-1"
                >
                  {copied ? 'Copied' : 'Copy'}
                </button>
              )}
            </span>
          </div>
        ))}

        {(!isRefunded || courses.length > 0) && (
          <div className="payment-receipt__div-3">
            <div className="payment-receipt__div-4">
              <span className="payment-receipt__label">Courses and hours</span>
              <span className="payment-receipt__value">{termName} · +{hours} hrs</span>
            </div>
            {courses.length > 0 && (
              <div className="payment-receipt__div-5">
                {courses.map((c, i) => (
                  <div key={i} className="payment-receipt__div-6">
                    <span className="payment-receipt__span-1">{c.courseCode}</span> {c.courseName}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {downloadError && (
        <div className="payment-receipt__div-7">
          {downloadError}
        </div>
      )}

      <div className="payment-receipt__div-8">
        {onClose && (
          <button type="button" onClick={onClose} className={`payment-receipt__button${mode === 'success' && isRefunded ? ' payment-receipt__button--primary' : ''}`}>
            {closeLabel}
          </button>
        )}
        {downloadable && (
          <button type="button" onClick={handleDownload} disabled={downloading} className="payment-receipt__button payment-receipt__button--primary">
            {downloading
              ? 'Generating PDF...'
              : isRefunded ? 'Download refund record (PDF)' : isDeferred ? 'Download confirmation (PDF)' : 'Download receipt (PDF)'}
            <DownloadIcon  className="transfer-icon--inline" />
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
