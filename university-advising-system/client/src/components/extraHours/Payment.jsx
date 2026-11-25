import React, { useState, useEffect } from 'react';
import extraHoursService from '../../services/extraHoursService';
import PaymentReceipt from './PaymentReceipt';
import ConfirmDialog from '../common/ConfirmDialog/ConfirmDialog';
import { requestRef, courseLines } from '../../utils/extraHoursFormat';
import '../common/SlotChangeRequests/slotChangeRequestAccount.css';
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
  // Req 92: when true, Continue on the installment first asks in the shared confirmation dialog (used by the Wallet settle page).
  confirmDeferral = false,
  // Two screens: 'settle' (defer or pay now) and 'pay' (wallet or card). The parent keeps the step in the URL;
  // without a parent handler the step is kept here.
  step: stepProp,
  onStepChange,
}) {
  const totalCost = request?.itemizedCost?.totalCost || 0;
  const isWalletSufficient = walletBalance >= totalCost;
  const shortfall = totalCost - walletBalance;
  const lines = courseLines(request);

  // Nothing is chosen when the page opens. settleChoice is 'INSTALLMENT' or 'NOW'; selectedMethod is the method
  // sent to the server ('INSTALLMENT', 'WALLET' or 'GATEWAY'), picked on the second screen for a payment.
  const [settleChoice, setSettleChoice] = useState(persistedCardData?.settleChoice || null);
  const [selectedMethod, setSelectedMethod] = useState(persistedCardData?.selectedMethod || null);
  const [localStep, setLocalStep] = useState('settle');
  // The payment screen needs "Pay now" chosen first, so a reload or a direct link lands on the first screen.
  const step = (stepProp || localStep) === 'pay' && settleChoice === 'NOW' ? 'pay' : 'settle';
  const goToStep = (next) => {
    if (onStepChange) onStepChange(next);
    else setLocalStep(next);
  };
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

  // Esc goes back a screen, or cancels on the first one (not while processing or after success)
  useEffect(() => {
    if (successData || loading || askDeferral) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (step === 'pay') goToStep('settle');
      else onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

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
    setError(null);
    if (onCardDataChange) {
      onCardDataChange((prev) => ({ ...prev, selectedMethod: method }));
    }
  };

  // First screen: defer (the method is the installment) or pay now (the method is picked on the next screen).
  const handleSettleChoice = (choice) => {
    const method = choice === 'INSTALLMENT' ? 'INSTALLMENT' : (selectedMethod === 'INSTALLMENT' ? null : selectedMethod);
    setSettleChoice(choice);
    setSelectedMethod(method);
    setError(null);
    if (onCardDataChange) {
      onCardDataChange((prev) => ({ ...prev, settleChoice: choice, selectedMethod: method }));
    }
  };

  // After a failed card payment: switch to the installment on the first screen.
  const switchToInstallment = () => {
    handleSettleChoice('INSTALLMENT');
    goToStep('settle');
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
          // The last four digits appear only on the receipt PDF.
          method: selectedMethod === 'WALLET' ? 'Wallet' : 'Card'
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
          itemizedCost: request.itemizedCost,
          requestId: request._id,
          method: successData.method,
          date: new Date().toISOString()
        }}
      />
    );
  }

  const cannotPay =
    !selectedMethod ||
    (selectedMethod === 'WALLET' && !isWalletSufficient) ||
    (selectedMethod === 'GATEWAY' && (!cardNumber.trim() || !!expiryError(expiry) || !!cvvError(cvv)));
  const expiryMessage = touched.expiry ? expiryError(expiry) : null;
  const cvvMessage = touched.cvv ? cvvError(cvv) : null;

  const radioOption = ({ name, checked, onSelect, title, hint, side }) => (
    <div onClick={onSelect} className={`payment__option${checked ? ' is-selected' : ''}`}>
      <label className="payment__label-1">
        <input type="radio" name={name} checked={checked} onChange={onSelect} className="payment__input-1"/>
        <div>
          <div className="payment__option-title">{title}</div>
          {hint && <div className="payment__option-hint">{hint}</div>}
        </div>
      </label>
      {side}
    </div>
  );

  // Failure state (Req 93): nothing was charged; retry, or (after a failed payment) switch to the installment.
  const errorBox = error && (
    <div role="alert" className="payment__div-9">
      <div className="payment__div-10">{step === 'pay' ? 'Payment did not go through.' : 'The deferral did not go through.'}</div>
      <div className="payment__div-11">{error} Nothing was charged.</div>
      <div className="payment__div-12">
        <button type="button" onClick={handleConfirm} disabled={loading} className="slot-request__btn slot-request__btn--outline">Retry</button>
        {step === 'pay' && (
          <button type="button" onClick={switchToInstallment} className="slot-request__btn slot-request__btn--outline">Use installment instead</button>
        )}
      </div>
    </div>
  );

  // Footer: its own row under both columns, with a full-width line above Cancel / Continue (or Back / Pay now).
  const footer = step === 'settle' ? (
    <div className="payment__div-17 payment__footer">
      {loading && <span className="payment__span-2">Please do not submit again.</span>}
      <button type="button" onClick={onBack} disabled={loading} className="slot-request__btn slot-request__btn--outline">Cancel</button>
      {/* One label for both choices. For the installment, Continue opens the deferral confirmation
          (or confirms directly without confirmDeferral); for Pay now, it opens the payment screen. */}
      <button
        type="button"
        onClick={() => {
          if (settleChoice === 'NOW') goToStep('pay');
          else if (confirmDeferral) setAskDeferral(true);
          else handleConfirm();
        }}
        disabled={!settleChoice || loading}
        className="slot-request__btn slot-request__btn--primary">
        {loading ? 'Processing...' : 'Continue'}
      </button>
    </div>
  ) : (
    <div className="payment__div-17 payment__footer">
      {loading && <span className="payment__span-2">Please do not submit again.</span>}
      {/* No Back button here: the top bar's Back (and the browser's) returns to the first screen. */}
      <button
        type="button"
        onClick={handleConfirm}
        disabled={loading || cannotPay}
        className="slot-request__btn slot-request__btn--primary">
        {loading ? 'Processing...' : 'Pay'}
      </button>
    </div>
  );

  return (
    <div
      className="payment__div-1 payment__layout" style={{ '--font-family': FONT }}
    >
      <div className="payment__main">
        {step === 'settle' ? (
          <>
            <h3 className="payment__step-title">How do you want to settle this fee?</h3>
            {errorBox}
            <div role="radiogroup" aria-label="Settlement option" className="payment__div-13">
              {radioOption({
                name: 'settlementChoice',
                checked: settleChoice === 'INSTALLMENT',
                onSelect: () => handleSettleChoice('INSTALLMENT'),
                title: 'Add to next installment',
                hint: 'Added to your next university installment bill',
              })}
              {radioOption({
                name: 'settlementChoice',
                checked: settleChoice === 'NOW',
                onSelect: () => handleSettleChoice('NOW'),
                title: 'Pay now',
                hint: 'From your wallet or by card',
              })}
            </div>
          </>
        ) : (
          <>
            <h3 className="payment__step-title">Choose a payment method</h3>
            {errorBox}
            <div role="radiogroup" aria-label="Payment method" className="payment__div-13">
              {radioOption({
                name: 'paymentMethod',
                checked: selectedMethod === 'WALLET',
                onSelect: () => handleSelectMethod('WALLET'),
                title: 'Pay from wallet',
                hint: `Balance: EGP ${walletBalance.toLocaleString()}`,
                side: (
                  <span className="payment__span-4" style={{ '--color': isWalletSufficient ? '#7c7767' : '#93000a' }}>
                    {isWalletSufficient ? 'Sufficient balance' : `EGP ${shortfall.toLocaleString()} short`}
                  </span>
                ),
              })}
              {radioOption({
                name: 'paymentMethod',
                checked: selectedMethod === 'GATEWAY',
                onSelect: () => handleSelectMethod('GATEWAY'),
                title: 'Pay by card',
                hint: 'Visa or Mastercard',
              })}

              {selectedMethod === 'GATEWAY' && (
                <div className="payment__div-14">
                  {/* Two rows of two: name and number, then expiry and CVV (one column on a phone). */}
                  <div className="payment__div-15">
                  <div>
                    <label className="payment__field-label" htmlFor="eh-cardholder">Cardholder name</label>
                    <input id="eh-cardholder" type="text" autoComplete="off" value={cardholderName} onChange={(e) => updateCardField('cardholderName', e.target.value)} placeholder="e.g., Lina Hassan" className="payment__field-input"/>
                  </div>
                  <div>
                    <label className="payment__field-label" htmlFor="eh-cardnumber">Card number</label>
                    <input id="eh-cardnumber" type="text" inputMode="numeric" autoComplete="off" value={cardNumber} onChange={(e) => { updateCardField('cardNumber', e.target.value); setError(null); }} placeholder="e.g., 4242 4242 4242 4242" className="payment__field-input" />
                  </div>
                  </div>
                  <div className="payment__div-15">
                    <div>
                      <label className="payment__field-label" htmlFor="eh-expiry">Expiry</label>
                      <input
                        id="eh-expiry" type="text" inputMode="numeric" autoComplete="off" value={expiry}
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
                        id="eh-cvv" type="password" inputMode="numeric" autoComplete="off" value={cvv}
                        onChange={(e) => { updateCardField('cvv', e.target.value.replace(/\D/g, '').slice(0, 3)); setError(null); }}
                        onBlur={() => setTouched((t) => ({ ...t, cvv: true }))}
                        placeholder="e.g., 123" maxLength={3}
                        aria-invalid={!!cvvMessage} aria-describedby={cvvMessage ? 'eh-cvv-error' : undefined}
                        className={`payment__field-input${cvvMessage ? ' is-invalid' : ''}`}
                      />
                      {cvvMessage && <p id="eh-cvv-error" className="payment__field-error">{cvvMessage}</p>}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {selectedMethod === 'WALLET' && !isWalletSufficient && (
              <div role="alert" className="payment__div-16">
                Split payments are not supported. Pay by card, or go back and add the fee to your next installment.
              </div>
            )}
          </>
        )}
      </div>

      {/* Fee summary (Req 88): a subtotal per course and one total, on the left of both screens. */}
      <aside className="payment__summary" aria-label="Fee summary">
        <div className="payment__summary-head">
          <h3 className="payment__step-title">Fee summary</h3>
          <span className="payment__summary-ref">{requestRef(request._id)}</span>
        </div>
        {/* Every line is two columns, the text and its amount, so all amounts (and the total) share one right edge. */}
        <div className="payment__lines">
          {lines.map((l, idx) => (
            <div key={idx} className="payment__line">
              <div className="payment__line-course">
                {/* The course code only; the name is not shown in the summary. */}
                <span className="payment__span-1">{l.code}</span>
              </div>
              <span className="payment__line-amount">EGP {l.subtotal.toLocaleString()}</span>
            </div>
          ))}
          {lines.length === 0 && (
            <div className="payment__line">
              <div className="payment__line-course">{request.requestedCreditHours} extra credit hours</div>
              <span className="payment__line-amount" />
            </div>
          )}
          <div className="payment__line payment__line--total">
            <div className="payment__line-text">Total</div>
            <strong className="payment__line-amount">EGP {totalCost.toLocaleString()}</strong>
          </div>
        </div>
      </aside>

      {footer}

      {askDeferral && (
        <ConfirmDialog
          idPrefix="defer-extra-hours"
          eyebrow="Extra Credit Hours"
          title="Add this fee to your next installment?"
          description={`EGP ${totalCost.toLocaleString()} will be added to your next university installment and your extra hours activate now.`}
          confirmLabel="Confirm"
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
