import React, { useState, useEffect } from 'react';
import extraHoursService from '../../services/extraHoursService';
import PaymentReceipt from './PaymentReceipt';
import { requestRef, courseLines, topStripeStyle } from '../../utils/extraHoursFormat';

const FONT = 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

export default function Payment({
  request,
  walletBalance = 0,
  persistedCardData,
  onCardDataChange,
  onBack,
  onSettlementComplete
}) {
  const totalCost = request?.itemizedCost?.totalCost || 0;
  const isWalletSufficient = walletBalance >= totalCost;
  const shortfall = totalCost - walletBalance;
  const lines = courseLines(request);

  // Smart default: wallet if sufficient, otherwise card
  const [selectedMethod, setSelectedMethod] = useState(
    persistedCardData?.selectedMethod || (isWalletSufficient ? 'WALLET' : 'GATEWAY')
  );
  const [cardholderName, setCardholderName] = useState(persistedCardData?.cardholderName || '');
  const [cardNumber, setCardNumber] = useState(persistedCardData?.cardNumber || '');
  const [expiry, setExpiry] = useState(persistedCardData?.expiry || '');
  const [cvv, setCvv] = useState(persistedCardData?.cvv || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [successData, setSuccessData] = useState(null);

  const termName = request?.term?.name || 'Winter 2026';

  // Esc cancels (not while a payment is processing or after it succeeded)
  useEffect(() => {
    if (successData || loading) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onBack(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [successData, loading, onBack]);

  const updateCardField = (field, val) => {
    if (field === 'cardNumber') setCardNumber(val);
    if (field === 'cardholderName') setCardholderName(val);
    if (field === 'expiry') setExpiry(val);
    if (field === 'cvv') setCvv(val);
    if (onCardDataChange) {
      onCardDataChange((prev) => ({ ...prev, [field]: val }));
    }
  };

  const handleSelectMethod = (method) => {
    setSelectedMethod(method);
    if (onCardDataChange) {
      onCardDataChange((prev) => ({ ...prev, selectedMethod: method }));
    }
  };

  const handleConfirm = async () => {
    setLoading(true);
    setError(null);

    try {
      if (selectedMethod === 'INSTALLMENT') {
        const res = await extraHoursService.chooseSettlement(request._id, 'INSTALLMENT');
        setSuccessData({
          type: 'DEFERRED',
          reference: res.data?.deferredCharge?.installmentReference || 'DEF-INST-CONFIRMED',
          method: 'Next University Installment'
        });
        if (onSettlementComplete) onSettlementComplete(res.data);
      } else {
        const payload = { paymentMethod: selectedMethod };
        if (selectedMethod === 'GATEWAY') {
          const cleanCard = cardNumber.replace(/\s+/g, '');
          if (!cleanCard) {
            setError('Please enter a card number to proceed with payment.');
            setLoading(false);
            return;
          }
          payload.testCardNumber = cleanCard;
          payload.cardLast4 = cleanCard.slice(-4) || '4242';
          payload.cardBrand = cleanCard.startsWith('4') ? 'Visa (Stripe Test)' : 'Mastercard (Stripe Test)';
        }
        const res = await extraHoursService.payRequest(request._id, payload);
        setSuccessData({
          type: 'PAID',
          reference: res.data?.payment?.transactionReference || 'PAY-CONFIRMED',
          method: selectedMethod === 'WALLET' ? 'Student Digital Wallet' : 'Payment Gateway (Sandbox)'
        });
        if (onSettlementComplete) onSettlementComplete(res.data);
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Payment processing failed');
    } finally {
      setLoading(false);
    }
  };

  // Success: the shared receipt component (Req 94), shown inline in place of the form
  if (successData) {
    return (
      <PaymentReceipt
        isModal={false}
        mode="success"
        closeLabel="Done"
        onClose={onBack}
        document={{
          type: successData.type,
          reference: successData.reference,
          amount: totalCost,
          term: termName,
          hours: request.requestedCreditHours,
          courses: request.courses || [],
          requestId: request._id,
          method: successData.method,
          date: new Date().toISOString()
        }}
      />
    );
  }

  const cannotPay =
    (selectedMethod === 'WALLET' && !isWalletSufficient) ||
    (selectedMethod === 'GATEWAY' && !cardNumber.trim());
  const confirmDisabled = loading || cannotPay;

  const optionStyle = (method) => ({
    border: selectedMethod === method ? '2px solid #171717' : '1px solid #e8e6e0',
    borderRadius: 8,
    padding: selectedMethod === method ? '13px 17px' : '14px 18px',
    cursor: 'pointer',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    background: selectedMethod === method ? '#faf9f5' : '#FFFFFF'
  });
  const optionTitle = { fontWeight: 600, fontSize: '15px', color: '#171717' };
  const optionHint = { fontSize: '14px', color: '#737373', marginTop: 2 };
  const fieldLabel = { display: 'block', fontSize: '13px', fontWeight: 600, color: '#737373', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.04em' };
  const fieldInput = { width: '100%', height: 40, padding: '0 12px', borderRadius: 6, border: '1px solid #d4d1c8', fontSize: '14px', background: '#FFFFFF', boxSizing: 'border-box', fontFamily: FONT };
  const outlineButton = { background: '#FFFFFF', border: '1px solid #e8e6e0', borderRadius: 8, padding: '8px 16px', fontSize: '14px', fontWeight: 600, color: '#171717', cursor: 'pointer' };

  const consequence = {
    WALLET: 'The full amount leaves your wallet. Hours activate immediately and you receive a payment receipt.',
    GATEWAY: 'The sandbox gateway charges the full amount. Hours activate immediately and you receive a payment receipt.',
    INSTALLMENT: 'No payment today. Your hours activate immediately.'
  }[selectedMethod];

  return (
    <div
      style={{
        position: 'relative',
        background: '#FFFFFF',
        border: '1px solid #e8e6e0',
        borderRadius: 14,
        padding: '24px 28px',
        width: '100%',
        boxSizing: 'border-box',
        boxShadow: '0 4px 16px rgba(0, 0, 0, 0.03)',
        fontFamily: FONT
      }}
    >
      <div style={topStripeStyle(14)} />
      {/* Header: what is being settled */}
      <h2 style={{ fontSize: '1.35rem', fontWeight: 650, color: '#171717', margin: '0 0 4px 0', letterSpacing: '-0.03em' }}>
        Pay or defer overload fee
      </h2>
      <div style={{ fontSize: '14px', color: '#737373', marginBottom: 16 }}>
        {requestRef(request._id)} · {termName}
      </div>

      {/* Breakdown (Req 88): hours, price per hour, subtotal per course and one total */}
      <div style={{ borderTop: '1px solid #f0efeb', marginBottom: 20 }}>
        {lines.map((l, idx) => (
          <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, padding: '10px 0', borderBottom: '1px solid #f0efeb', flexWrap: 'wrap' }}>
            <div style={{ fontSize: '14px', color: '#171717' }}>
              <span style={{ fontWeight: 650 }}>{l.code}</span> {l.name}
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 16 }}>
              <span style={{ fontSize: '14px', color: '#737373' }}>{l.hours} hrs at EGP {l.rate.toLocaleString()} per hour</span>
              {lines.length > 1 && (
                <span style={{ fontSize: '14px', fontWeight: 650, color: '#171717', minWidth: 88, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>EGP {l.subtotal.toLocaleString()}</span>
              )}
            </div>
          </div>
        ))}
        {lines.length === 0 && (
          <div style={{ padding: '10px 0', fontSize: '14px', color: '#737373', borderBottom: '1px solid #f0efeb' }}>
            {request.requestedCreditHours} extra credit hours
          </div>
        )}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '12px 0' }}>
          <span style={{ fontSize: '14px', color: '#737373' }}>Total</span>
          <strong style={{ fontSize: '1.25rem', color: '#171717', fontWeight: 650, fontVariantNumeric: 'tabular-nums' }}>EGP {totalCost.toLocaleString()}</strong>
        </div>
      </div>

      <p style={{ color: '#171717', fontSize: '15px', fontWeight: 600, margin: '0 0 12px 0' }}>Choose how to settle this fee.</p>

      {/* Failure state (Req 93): nothing was charged, retry or switch */}
      {error && (
        <div role="alert" style={{ background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 8, padding: '12px 16px', marginBottom: 16 }}>
          <div style={{ color: '#991B1B', fontWeight: 600, fontSize: '14px', marginBottom: 4 }}>Payment didn't go through.</div>
          <div style={{ color: '#991B1B', fontSize: '14px', marginBottom: 12 }}>{error} Nothing was charged.</div>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <button type="button" onClick={handleConfirm} disabled={loading} style={outlineButton}>Retry</button>
            <button type="button" onClick={() => handleSelectMethod('INSTALLMENT')} style={outlineButton}>Use installment instead</button>
          </div>
        </div>
      )}

      {/* Options */}
      <div role="radiogroup" aria-label="Settlement method" style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 16 }}>
        <div onClick={() => handleSelectMethod('WALLET')} style={optionStyle('WALLET')}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer', flex: 1 }}>
            <input type="radio" name="settlementMethod" checked={selectedMethod === 'WALLET'} onChange={() => handleSelectMethod('WALLET')} style={{ accentColor: '#171717', cursor: 'pointer' }} />
            <div>
              <div style={optionTitle}>Pay from wallet</div>
              <div style={optionHint}>Balance: EGP {walletBalance.toLocaleString()}</div>
            </div>
          </label>
          <span style={{ fontSize: '14px', fontWeight: 600, color: isWalletSufficient ? '#737373' : '#991B1B', whiteSpace: 'nowrap' }}>
            {isWalletSufficient ? 'Sufficient balance' : `EGP ${shortfall.toLocaleString()} short`}
          </span>
        </div>

        <div onClick={() => handleSelectMethod('GATEWAY')} style={optionStyle('GATEWAY')}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer', flex: 1 }}>
            <input type="radio" name="settlementMethod" checked={selectedMethod === 'GATEWAY'} onChange={() => handleSelectMethod('GATEWAY')} style={{ accentColor: '#171717', cursor: 'pointer' }} />
            <div>
              <div style={optionTitle}>Pay by card</div>
              <div style={optionHint}>Visa or Mastercard (sandbox)</div>
            </div>
          </label>
        </div>

        {selectedMethod === 'GATEWAY' && (
          <div style={{ display: 'grid', gap: 12, padding: '4px 4px 8px' }}>
            <div>
              <label style={fieldLabel} htmlFor="eh-cardholder">Cardholder name</label>
              <input id="eh-cardholder" type="text" value={cardholderName} onChange={(e) => updateCardField('cardholderName', e.target.value)} placeholder="e.g., Lina Hassan" style={fieldInput} />
            </div>
            <div>
              <label style={fieldLabel} htmlFor="eh-cardnumber">Card number</label>
              <input id="eh-cardnumber" type="text" inputMode="numeric" value={cardNumber} onChange={(e) => { updateCardField('cardNumber', e.target.value); setError(null); }} placeholder="e.g., 4242 4242 4242 4242" style={fieldInput} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label style={fieldLabel} htmlFor="eh-expiry">Expiry</label>
                <input id="eh-expiry" type="text" value={expiry} onChange={(e) => updateCardField('expiry', e.target.value)} placeholder="MM/YY" style={fieldInput} />
              </div>
              <div>
                <label style={fieldLabel} htmlFor="eh-cvv">CVV</label>
                <input id="eh-cvv" type="password" value={cvv} onChange={(e) => updateCardField('cvv', e.target.value)} placeholder="e.g., 123" maxLength={4} style={fieldInput} />
              </div>
            </div>
            <div style={{ fontSize: '14px', color: '#737373' }}>Card numbers and CVVs are never stored.</div>
          </div>
        )}

        <div onClick={() => handleSelectMethod('INSTALLMENT')} style={optionStyle('INSTALLMENT')}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer', flex: 1 }}>
            <input type="radio" name="settlementMethod" checked={selectedMethod === 'INSTALLMENT'} onChange={() => handleSelectMethod('INSTALLMENT')} style={{ accentColor: '#171717', cursor: 'pointer' }} />
            <div>
              <div style={optionTitle}>Add to next installment</div>
              <div style={optionHint}>Added to your next university installment bill</div>
            </div>
          </label>
        </div>
      </div>

      {/* What happens next: the amount is not repeated here */}
      <p style={{ fontSize: '14px', color: '#171717', margin: '0 0 16px 0', lineHeight: 1.5 }}>
        <strong>What happens next: </strong>{consequence}
      </p>

      {selectedMethod === 'WALLET' && !isWalletSufficient && (
        <div role="alert" style={{ fontSize: '14px', color: '#991B1B', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 8, padding: '10px 14px', marginBottom: 16 }}>
          Split payments are not supported. Choose card or installment instead.
        </div>
      )}

      {/* Footer: Cancel (outline) and the single primary action */}
      <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', alignItems: 'center', borderTop: '1px solid #f0efeb', paddingTop: 16, flexWrap: 'wrap' }}>
        {loading && <span style={{ fontSize: '14px', color: '#737373' }}>Please do not submit again.</span>}
        <button type="button" onClick={onBack} disabled={loading} style={{ ...outlineButton, minWidth: 120 }}>Cancel</button>
        <button
          type="button"
          onClick={handleConfirm}
          disabled={confirmDisabled}
          style={{
            background: confirmDisabled ? '#efeee9' : '#f4e7a1',
            color: confirmDisabled ? '#9a9a93' : '#171717',
            border: '1px solid #e8e6e0',
            borderRadius: 8,
            padding: '8px 20px',
            minWidth: 200,
            fontSize: '14px',
            fontWeight: 650,
            cursor: confirmDisabled ? 'not-allowed' : 'pointer'
          }}
          onMouseEnter={(e) => { if (!confirmDisabled) e.currentTarget.style.background = '#e5ce63'; }}
          onMouseLeave={(e) => { if (!confirmDisabled) e.currentTarget.style.background = '#f4e7a1'; }}
        >
          {loading ? 'Processing...' : selectedMethod === 'INSTALLMENT' ? 'Confirm deferral' : 'Pay now'}
        </button>
      </div>
    </div>
  );
}
