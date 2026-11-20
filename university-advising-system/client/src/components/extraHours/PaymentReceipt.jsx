import React, { useState, useEffect } from 'react';
import extraHoursService from '../../services/extraHoursService';
import { formatDate, topStripeStyle } from '../../utils/extraHoursFormat';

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
        window.print();
      }
    } catch (err) {
      setDownloadError(err.message || 'Failed to download the PDF.');
    } finally {
      setDownloading(false);
    }
  };

  const labelStyle = { fontSize: '13px', fontWeight: 600, color: '#737373', textTransform: 'uppercase', letterSpacing: '0.04em' };
  const valueStyle = { fontSize: '14px', fontWeight: 600, color: '#171717', fontVariantNumeric: 'tabular-nums' };
  const outlineButton = {
    background: '#FFFFFF',
    border: '1px solid #e8e6e0',
    borderRadius: 8,
    padding: '8px 14px',
    fontSize: '14px',
    fontWeight: 600,
    color: '#171717',
    cursor: 'pointer',
    minWidth: 120
  };
  const primaryButton = {
    ...outlineButton,
    background: '#f4e7a1',
    fontWeight: 650,
    minWidth: 200,
    cursor: downloading ? 'not-allowed' : 'pointer',
    opacity: downloading ? 0.7 : 1
  };

  const cardContent = (
    <div
      className="receipt-document-container"
      style={{
        position: 'relative',
        background: '#FFFFFF',
        border: isDeferred ? '1px dashed #d4d1c8' : '1px solid #e8e6e0',
        borderRadius: isModal ? 12 : 14,
        padding: '24px 28px',
        maxWidth: isModal ? 640 : '100%',
        width: '100%',
        boxSizing: 'border-box',
        boxShadow: isModal ? '0 16px 36px rgba(15, 23, 42, 0.16)' : '0 4px 16px rgba(0, 0, 0, 0.03)',
        fontFamily: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
      }}
    >
      <div style={topStripeStyle(isModal ? 12 : 14)} />
      <h3 style={{ fontSize: '1.35rem', fontWeight: 650, color: '#171717', margin: '0 0 4px 0', letterSpacing: '-0.03em' }}>
        {title}
      </h3>
      <p style={{ color: '#737373', fontSize: '14px', margin: '0 0 16px 0', lineHeight: 1.5 }}>{sentence}</p>

      {/* Required wording for deferrals (Req 94): stated once */}
      {isDeferred && (
        <p style={{ fontSize: '14px', color: '#171717', margin: '0 0 16px 0', lineHeight: 1.5 }}>
          <strong>This is not a paid receipt.</strong> Payment is due with your next university installment.
        </p>
      )}

      {/* Label / value list: dividers instead of nested boxes */}
      <div style={{ borderTop: '1px solid #f0efeb' }}>
        {rows.map(([label, value]) => (
          <div
            key={label}
            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 16, padding: '12px 0', borderBottom: '1px solid #f0efeb', flexWrap: 'wrap' }}
          >
            <span style={labelStyle}>{label}</span>
            <span style={{ ...valueStyle, textAlign: 'right', overflowWrap: 'anywhere' }}>
              {value}
              {(label === 'Transaction reference' || label === 'Installment reference') && (
                <button
                  type="button"
                  onClick={handleCopy}
                  style={{ marginLeft: 12, background: 'transparent', border: 'none', color: '#737373', fontSize: '13px', fontWeight: 600, cursor: 'pointer', textDecoration: 'underline', padding: 0 }}
                >
                  {copied ? 'Copied' : 'Copy'}
                </button>
              )}
            </span>
          </div>
        ))}

        {!isRefunded && (
          <div style={{ padding: '12px 0', borderBottom: '1px solid #f0efeb' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 16, flexWrap: 'wrap' }}>
              <span style={labelStyle}>Courses and hours</span>
              <span style={valueStyle}>{termName} · +{hours} hrs</span>
            </div>
            {courses.length > 0 && (
              <div style={{ marginTop: 8, display: 'grid', gap: 4 }}>
                {courses.map((c, i) => (
                  <div key={i} style={{ fontSize: '14px', color: '#171717' }}>
                    <span style={{ fontWeight: 650 }}>{c.courseCode}</span> {c.courseName}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {downloadError && (
        <div style={{ marginTop: 16, padding: '8px 12px', background: '#FEF2F2', border: '1px solid #FECACA', color: '#991B1B', borderRadius: 6, fontSize: '14px' }}>
          {downloadError}
        </div>
      )}

      <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', alignItems: 'center', marginTop: 20, flexWrap: 'wrap' }}>
        {onClose && (
          <button type="button" onClick={onClose} style={mode === 'success' && isRefunded ? primaryButton : outlineButton}>
            {closeLabel}
          </button>
        )}
        {!isRefunded && (
          <button type="button" onClick={handleDownload} disabled={downloading} style={primaryButton}>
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
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        zIndex: 9999
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
    >
      {cardContent}
    </div>
  );
}
