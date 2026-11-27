import React, { useState, useEffect } from 'react';
import extraHoursService from '../../services/extraHoursService';
import PaymentReceipt from './PaymentReceipt';
import ConfirmDialog from '../common/ConfirmDialog/ConfirmDialog';
import Message from '../common/Message/Message';
import { requestRef, courseLines } from '../../utils/extraHoursFormat';
import '../common/SlotChangeRequests/slotChangeRequestAccount.css';
import './extraHoursShared.css';

import './Payment.css';
const FONT = 'Inter Tight, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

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
  stripeCancelled = false,
}) {
  const totalCost = request?.itemizedCost?.totalCost || 0;
  const isWalletSufficient = walletBalance >= totalCost;
  const shortfall = totalCost - walletBalance;
  const lines = courseLines(request);

  // Nothing is chosen when the page opens (unless returning from a cancelled Stripe Checkout).
  // settleChoice is 'INSTALLMENT' or 'NOW'; selectedMethod is 'INSTALLMENT', 'WALLET' or 'GATEWAY'.
  const [settleChoice, setSettleChoice] = useState(
    stripeCancelled ? 'NOW' : (persistedCardData?.settleChoice || null)
  );
  const [selectedMethod, setSelectedMethod] = useState(
    stripeCancelled ? 'GATEWAY' : (persistedCardData?.selectedMethod || null)
  );
  const [localStep, setLocalStep] = useState('settle');
  // The payment screen needs "Pay now" chosen first, so a reload or a direct link lands on the first screen.
  const step = (stepProp || localStep) === 'pay' && settleChoice === 'NOW' ? 'pay' : 'settle';
  const goToStep = (next) => {
    if (onStepChange) onStepChange(next);
    else setLocalStep(next);
  };
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(
    stripeCancelled ? 'You cancelled the card payment on Stripe.' : null
  );
  const [successData, setSuccessData] = useState(null);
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
      } else if (selectedMethod === 'GATEWAY') {
        // Req. 91 / 93: card payments happen on Stripe's hosted Checkout page (test mode); Stripe redirects back.
        const res = await extraHoursService.createCheckout(request._id);
        const url = res.data?.url;
        if (!url) throw new Error('Could not open the Stripe payment page.');
        window.location.assign(url);
        return;
      } else {
        const res = await extraHoursService.payRequest(request._id, { paymentMethod: selectedMethod });
        setSuccessData({
          type: 'PAID',
          reference: res.data?.payment?.transactionReference || 'PAY-CONFIRMED',
          // The last four digits appear only on the receipt PDF.
          method: 'Wallet'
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
    (selectedMethod === 'WALLET' && !isWalletSufficient);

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

  // Failure state (Req 93): nothing was charged. The shared error message, with no buttons: the footer's Pay
  // (or Continue) retries, and the top bar's Back returns to the first screen to choose the installment.
  const errorBox = error && (
    <Message variant="error" title={step === 'pay' ? 'Payment did not go through' : 'The deferral did not go through'} className="payment__message">
      {/Nothing was charged/i.test(error) ? error : `${error} Nothing was charged.`}
    </Message>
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
        {loading ? 'Processing...' : selectedMethod === 'GATEWAY' ? 'Continue to Stripe' : 'Pay'}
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
                <p className="payment__gateway-note">
                  Card numbers and CVCs are entered on Stripe, never on this site, and are never stored.
                </p>
              )}
            </div>

            {selectedMethod === 'WALLET' && !isWalletSufficient && (
              <Message variant="error" title="Not enough in your wallet" className="payment__message">
                Split payments are not supported. Pay by card, or go back and add the fee to your next installment.
              </Message>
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
