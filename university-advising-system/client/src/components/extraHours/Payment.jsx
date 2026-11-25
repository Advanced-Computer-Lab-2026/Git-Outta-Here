import React, { useState, useEffect } from 'react';
import extraHoursService from '../../services/extraHoursService';
import PaymentReceipt from './PaymentReceipt';
import ConfirmDialog from '../common/ConfirmDialog/ConfirmDialog';
import { requestRef, courseLines } from '../../utils/extraHoursFormat';
import './extraHoursShared.css';

import './Payment.css';
const FONT = 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

// Req. 91: the same expiry and CVV rules the server applies, so the student sees the problem before paying.
// Returns an error message, or null when the value is valid.
function expiryError(value) {
  const match = /^(\d{2})\/(\d{2})$/.exec(value.trim());
  if (!match) return 'Enter the expiry date as MM/YY.';
  const month = Number(match[1]);
  const year = 2000 + Number(match[2]);
  if (month < 1 || month > 12) return 'The month must be between 01 and 12.';
  const now = new Date();
  if (year < now.getFullYear() || (year === now.getFullYear() && month < now.getMonth() + 1)) {
    return 'This card has expired.';
  }
  return null;
}

function cvvError(value) {
  return /^\d{3}$/.test(value.trim()) ? null : 'Enter the 3-digit CVV.';
}

// Keeps digits only and adds the slash after the month as the student types (e.g. "1228" becomes "12/28").
function formatExpiry(raw) {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
}

export default function Payment({
  request,
  walletBalance = 0,
  persistedCardData,
  onCardDataChange,
  onBack,
  onSettlementComplete,
  // Req 92: when true, "Confirm deferral" first asks in the shared confirmation dialog (used by the Wallet settle page).
  confirmDeferral = false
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
  // Field errors show once the student leaves the field (or presses Pay now), not on every keystroke
  const [touched, setTouched] = useState({ expiry: false, cvv: false });
  const [askDeferral, setAskDeferral] = useState(false);

  const termName = request?.term?.name || 'Winter 2026';

  // Esc cancels (not while a payment is processing or after it succeeded)
  useEffect(() => {
    if (successData || loading || askDeferral) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onBack(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [successData, loading, askDeferral, onBack]);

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
          if (expiryError(expiry) || cvvError(cvv)) {
            setTouched({ expiry: true, cvv: true });
            setLoading(false);
            return;
          }
          payload.testCardNumber = cleanCard;
          payload.expiry = expiry.trim();
          payload.cvv = cvv.trim();
          payload.cardLast4 = cleanCard.slice(-4) || '4242';
          payload.cardBrand = cleanCard.startsWith('4') ? 'Visa (Stripe Test)' : 'Mastercard (Stripe Test)';
        }
        const res = await extraHoursService.payRequest(request._id, payload);
        setSuccessData({
          type: 'PAID',
          reference: res.data?.payment?.transactionReference || 'PAY-CONFIRMED',
          method: selectedMethod === 'WALLET' ? 'Wallet' : `Card ending ${payload.cardLast4}`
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
    (selectedMethod === 'GATEWAY' && (!cardNumber.trim() || !!expiryError(expiry) || !!cvvError(cvv)));
  const confirmDisabled = loading || cannotPay;
  const expiryMessage = touched.expiry ? expiryError(expiry) : null;
  const cvvMessage = touched.cvv ? cvvError(cvv) : null;

          
  const consequence = {
    WALLET: 'The full amount leaves your wallet. Hours activate immediately and you receive a payment receipt.',
    GATEWAY: 'The sandbox gateway charges the full amount. Hours activate immediately and you receive a payment receipt.',
    INSTALLMENT: 'No payment today. Your hours activate immediately.'
  }[selectedMethod];

  return (
    <div
      className="payment__div-1" style={{ '--font-family': FONT }}
    >
      <div className="extra-hours-stripe" style={{ '--stripe-radius': '14px' }}/>
      {/* Header: what is being settled */}
      <h2 className="payment__h2-1">
        Pay or defer overload fee
      </h2>
      <div className="payment__div-2">
        {requestRef(request._id)} · {termName}
      </div>

      {/* Breakdown (Req 88): hours, price per hour, subtotal per course and one total */}
      <div className="payment__div-3">
        {lines.map((l, idx) => (
          <div key={idx} className="payment__div-4">
            <div className="payment__div-5">
              <span className="payment__span-1">{l.code}</span> {l.name}
            </div>
            <div className="payment__div-6">
              <span className="payment__span-2">{l.hours} hrs at EGP {l.rate.toLocaleString()} per hour</span>
              {lines.length > 1 && (
                <span className="payment__span-3">EGP {l.subtotal.toLocaleString()}</span>
              )}
            </div>
          </div>
        ))}
        {lines.length === 0 && (
          <div className="payment__div-7">
            {request.requestedCreditHours} extra credit hours
          </div>
        )}
        <div className="payment__div-8">
          <span className="payment__span-2">Total</span>
          <strong className="payment__strong-1">EGP {totalCost.toLocaleString()}</strong>
        </div>
      </div>

      <p className="payment__p-1">Choose how to settle this fee.</p>

      {/* Failure state (Req 93): nothing was charged, retry or switch */}
      {error && (
        <div role="alert" className="payment__div-9">
          <div className="payment__div-10">Payment didn't go through.</div>
          <div className="payment__div-11">{error} Nothing was charged.</div>
          <div className="payment__div-12">
            <button type="button" onClick={handleConfirm} disabled={loading} className="payment__outline-button">Retry</button>
            <button type="button" onClick={() => handleSelectMethod('INSTALLMENT')} className="payment__outline-button">Use installment instead</button>
          </div>
        </div>
      )}

      {/* Options */}
      <div role="radiogroup" aria-label="Settlement method" className="payment__div-13">
        <div onClick={() => handleSelectMethod('WALLET')} className={`payment__option${selectedMethod === 'WALLET' ? ' is-selected' : ''}`}>
          <label className="payment__label-1">
            <input type="radio" name="settlementMethod" checked={selectedMethod === 'WALLET'} onChange={() => handleSelectMethod('WALLET')} className="payment__input-1"/>
            <div>
              <div className="payment__option-title">Pay from wallet</div>
              <div className="payment__option-hint">Balance: EGP {walletBalance.toLocaleString()}</div>
            </div>
          </label>
          <span className="payment__span-4" style={{ '--color': isWalletSufficient ? '#737373' : '#991B1B' }}>
            {isWalletSufficient ? 'Sufficient balance' : `EGP ${shortfall.toLocaleString()} short`}
          </span>
        </div>

        <div onClick={() => handleSelectMethod('GATEWAY')} className={`payment__option${selectedMethod === 'GATEWAY' ? ' is-selected' : ''}`}>
          <label className="payment__label-1">
            <input type="radio" name="settlementMethod" checked={selectedMethod === 'GATEWAY'} onChange={() => handleSelectMethod('GATEWAY')} className="payment__input-1"/>
            <div>
              <div className="payment__option-title">Pay by card</div>
              <div className="payment__option-hint">Visa or Mastercard (sandbox)</div>
            </div>
          </label>
        </div>

        {selectedMethod === 'GATEWAY' && (
          <div className="payment__div-14">
            <div>
              <label className="payment__field-label" htmlFor="eh-cardholder">Cardholder name</label>
              <input id="eh-cardholder" type="text" value={cardholderName} onChange={(e) => updateCardField('cardholderName', e.target.value)} placeholder="e.g., Lina Hassan" className="payment__field-input"/>
            </div>
            <div>
              <label className="payment__field-label" htmlFor="eh-cardnumber">Card number</label>
              <input id="eh-cardnumber" type="text" inputMode="numeric" value={cardNumber} onChange={(e) => { updateCardField('cardNumber', e.target.value); setError(null); }} placeholder="e.g., 4242 4242 4242 4242" className="payment__field-input" />
            </div>
            <div className="payment__div-15">
              <div>
                <label className="payment__field-label" htmlFor="eh-expiry">Expiry</label>
                <input
                  id="eh-expiry" type="text" inputMode="numeric" autoComplete="cc-exp" value={expiry}
                  onChange={(e) => { updateCardField('expiry', formatExpiry(e.target.value)); setError(null); }}
                  onBlur={() => setTouched((t) => ({ ...t, expiry: true }))}
                  placeholder="e.g., 08/28" maxLength={5}
                  aria-invalid={!!expiryMessage} aria-describedby={expiryMessage ? 'eh-expiry-error' : undefined}
                  className={`payment__field-input${expiryMessage ? ' is-invalid' : ''}`}
                />
                {expiryMessage && <p id="eh-expiry-error" className="payment__field-error">{expiryMessage}</p>}
              </div>
              <div>
                <label className="payment__field-label" htmlFor="eh-cvv">CVV</label>
                <input
                  id="eh-cvv" type="password" inputMode="numeric" autoComplete="cc-csc" value={cvv}
                  onChange={(e) => { updateCardField('cvv', e.target.value.replace(/\D/g, '').slice(0, 3)); setError(null); }}
                  onBlur={() => setTouched((t) => ({ ...t, cvv: true }))}
                  placeholder="e.g., 123" maxLength={3}
                  aria-invalid={!!cvvMessage} aria-describedby={cvvMessage ? 'eh-cvv-error' : undefined}
                  className={`payment__field-input${cvvMessage ? ' is-invalid' : ''}`}
                />
                {cvvMessage && <p id="eh-cvv-error" className="payment__field-error">{cvvMessage}</p>}
              </div>
            </div>
            <div className="payment__span-2">Card numbers and CVVs are never stored.</div>
          </div>
        )}

        <div onClick={() => handleSelectMethod('INSTALLMENT')} className={`payment__option${selectedMethod === 'INSTALLMENT' ? ' is-selected' : ''}`}>
          <label className="payment__label-1">
            <input type="radio" name="settlementMethod" checked={selectedMethod === 'INSTALLMENT'} onChange={() => handleSelectMethod('INSTALLMENT')} className="payment__input-1"/>
            <div>
              <div className="payment__option-title">Add to next installment</div>
              <div className="payment__option-hint">Added to your next university installment bill</div>
            </div>
          </label>
        </div>
      </div>

      {/* What happens next: the amount is not repeated here */}
      <p className="payment__p-2">
        <strong>What happens next: </strong>{consequence}
      </p>

      {selectedMethod === 'WALLET' && !isWalletSufficient && (
        <div role="alert" className="payment__div-16">
          Split payments are not supported. Choose card or installment instead.
        </div>
      )}

      {/* Footer: Cancel (outline) and the single primary action */}
      <div className="payment__div-17">
        {loading && <span className="payment__span-2">Please do not submit again.</span>}
        <button type="button" onClick={onBack} disabled={loading} className="payment__button-2">Cancel</button>
        <button
          type="button"
          onClick={confirmDeferral && selectedMethod === 'INSTALLMENT' ? () => setAskDeferral(true) : handleConfirm}
          disabled={confirmDisabled}
          className="payment__button-1" style={{ '--background': confirmDisabled ? '#efeee9' : '#f4e7a1', '--color': confirmDisabled ? '#9a9a93' : '#171717', '--cursor': confirmDisabled ? 'not-allowed' : 'pointer' }}
          onMouseEnter={(e) => { if (!confirmDisabled) e.currentTarget.style.background = '#e5ce63'; }}
          onMouseLeave={(e) => { if (!confirmDisabled) e.currentTarget.style.background = '#f4e7a1'; }}
        >
          {loading ? 'Processing...' : selectedMethod === 'INSTALLMENT' ? 'Confirm deferral' : 'Pay now'}
        </button>
      </div>

      {askDeferral && (
        <ConfirmDialog
          idPrefix="defer-extra-hours"
          eyebrow="Extra Credit Hours"
          title="Add this fee to your next installment?"
          description={`EGP ${totalCost.toLocaleString()} will be added to your next university installment and your extra hours activate now. Nothing is charged to your wallet or card, and this is not a payment receipt.`}
          confirmLabel="Confirm deferral"
          tone="primary"
          busy={loading}
          onCancel={() => setAskDeferral(false)}
          onConfirm={async () => {
            await handleConfirm();
            setAskDeferral(false);
          }}
        />
      )}
    </div>
  );
}
