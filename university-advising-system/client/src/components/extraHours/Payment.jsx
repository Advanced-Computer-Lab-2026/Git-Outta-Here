import React, { useState } from 'react';
import extraHoursService from '../../services/extraHoursService';

export default function Payment({
  request,
  walletBalance = 0,
  persistedCardData,
  onCardDataChange,
  onBack,
  onSettlementComplete,
  onViewDocument
}) {
  const totalCost = request?.itemizedCost?.totalCost || 0;
  const isWalletSufficient = walletBalance >= totalCost;
  const shortfall = totalCost - walletBalance;

  // Smart default: wallet if sufficient, otherwise card
  const [selectedMethod, setSelectedMethod] = useState(
    persistedCardData?.selectedMethod || (isWalletSufficient ? 'WALLET' : 'GATEWAY')
  );
  const [cardholderName, setCardholderName] = useState(persistedCardData?.cardholderName || 'Ahmed Mohamed Ali');
  const [cardNumber, setCardNumber] = useState(persistedCardData?.cardNumber || '');
  const [expiry, setExpiry] = useState(persistedCardData?.expiry || '');
  const [cvv, setCvv] = useState(persistedCardData?.cvv || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [successData, setSuccessData] = useState(null);

  const termName = request?.term?.name || 'Winter 2026';

  const updateCardField = (field, val) => {
    if (field === 'cardNumber') setCardNumber(val);
    if (field === 'cardholderName') setCardholderName(val);
    if (field === 'expiry') setExpiry(val);
    if (field === 'cvv') setCvv(val);
    if (onCardDataChange) {
      onCardDataChange((prev) => ({
        ...prev,
        [field]: val
      }));
    }
  };

  const handleSelectMethod = (method) => {
    setSelectedMethod(method);
    if (onCardDataChange) {
      onCardDataChange((prev) => ({
        ...prev,
        selectedMethod: method
      }));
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
          data: res.data
        });
        if (onSettlementComplete) onSettlementComplete(res.data);
      } else {
        const payload = {
          paymentMethod: selectedMethod,
        };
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
          data: res.data
        });
        if (onSettlementComplete) onSettlementComplete(res.data);
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Payment processing failed');
    } finally {
      setLoading(false);
    }
  };

  // Success Confirmation Card (Full width to match all other cards, no shrinking)
  if (successData) {
    const isDeferred = successData.type === 'DEFERRED';
    return (
      <div style={{
        background: '#FFFFFF',
        border: '1px solid #e8e6e0',
        borderRadius: 16,
        padding: '24px 28px',
        width: '100%',
        boxSizing: 'border-box',
        boxShadow: '0 4px 16px rgba(0, 0, 0, 0.03)',
        fontFamily: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
          <span style={{
            fontSize: '12px',
            fontWeight: 650,
            padding: '3px 10px',
            borderRadius: 999,
            background: isDeferred ? '#F1F5F9' : '#DCFCE7',
            color: isDeferred ? '#334155' : '#166534',
            border: `1px solid ${isDeferred ? '#E2E8F0' : '#BBF7D0'}`
          }}>
            {isDeferred ? 'Deferred to Installment' : 'Paid & Settled'}
          </span>
          <span style={{ fontSize: '12px', fontWeight: 600, color: '#166534' }}>
            ✓ Hours Activated
          </span>
        </div>

        <h3 style={{ fontSize: '1.35rem', fontWeight: 650, color: '#171717', margin: '0 0 6px 0', letterSpacing: '-0.03em' }}>
          {isDeferred ? 'Installment Deferral Confirmed' : 'Payment Completed'}
        </h3>
        <p style={{ color: '#737373', fontSize: '14px', margin: '0 0 18px 0', lineHeight: 1.5 }}>
          {isDeferred
            ? 'The extra credit hours fee has been added to your upcoming university installment. Your approved hours are now active.'
            : 'Payment authorized. Your approved extra credit hours are now active on your academic schedule.'}
        </p>

        <div style={{
          background: '#f7f7f4',
          borderRadius: 12,
          padding: '20px 24px',
          marginBottom: 24,
          border: isDeferred ? '1px dashed #e8e6e0' : '1px solid #e8e6e0'
        }}>
          {/* Receipt header written on top of the box */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingBottom: 12,
            marginBottom: 16,
            borderBottom: '1px solid #e8e6e0'
          }}>
            <span style={{ fontSize: '13px', fontWeight: 700, color: '#171717', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
              {isDeferred ? 'Official Deferral Voucher' : 'Official Payment Receipt'}
            </span>
            <span style={{ fontSize: '12px', color: '#737373' }}>
              {new Date().toLocaleDateString()}
            </span>
          </div>

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
            gap: '16px 20px',
            marginBottom: 16
          }}>
            <div>
              <div style={{ fontSize: '11px', fontWeight: 600, color: '#737373', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 5 }}>
                Transaction Reference
              </div>
              <div style={{ fontFamily: 'monospace', fontWeight: 650, color: '#171717', fontSize: '13px', wordBreak: 'break-all' }}>
                {successData.reference}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '11px', fontWeight: 600, color: '#737373', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 5 }}>
                Total Amount
              </div>
              <div style={{ fontSize: '15px', fontWeight: 700, color: '#171717', fontVariantNumeric: 'tabular-nums' }}>
                EGP {totalCost.toLocaleString()}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '11px', fontWeight: 600, color: '#737373', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 5 }}>
                Settlement Method
              </div>
              <div style={{ fontSize: '13px', fontWeight: 600, color: '#171717' }}>
                {isDeferred ? 'Next University Installment' : selectedMethod === 'WALLET' ? 'Student Digital Wallet' : 'Credit / Debit Card'}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '11px', fontWeight: 600, color: '#737373', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 5 }}>
                Term & Activated Hours
              </div>
              <div style={{ fontSize: '13px', fontWeight: 600, color: '#166534' }}>
                {termName} • +{request.requestedCreditHours} hrs
              </div>
            </div>
          </div>

          {request.courses?.length > 0 && (
            <div style={{
              paddingTop: 12,
              borderTop: '1px solid #e8e6e0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10
            }}>
              <span style={{ fontSize: '12px', fontWeight: 500, color: '#737373' }}>
                Activated Courses:
              </span>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {request.courses.map((c, i) => (
                  <span
                    key={i}
                    style={{
                      background: '#FFFFFF',
                      border: '1px solid #e8e6e0',
                      borderRadius: 6,
                      padding: '3px 8px',
                      fontSize: '12px',
                      fontFamily: 'monospace',
                      fontWeight: 650,
                      color: '#171717'
                    }}
                  >
                    {c.courseCode} {c.courseName && `— ${c.courseName}`}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
          <button
            type="button"
            onClick={() => alert(`Official PDF document (${successData.reference}.pdf) download initiated.`)}
            style={{
              background: 'transparent',
              border: '1px solid #e8e6e0',
              borderRadius: 12,
              padding: '10px 20px',
              fontSize: '13px',
              fontWeight: 600,
              color: '#171717',
              cursor: 'pointer'
            }}
          >
            {isDeferred ? 'Download Voucher' : 'Download Receipt'}
          </button>
          <button
            type="button"
            onClick={onBack}
            style={{
              background: '#f4e7a1',
              border: '1px solid #e8e6e0',
              borderRadius: 12,
              padding: '10px 24px',
              fontSize: '13px',
              fontWeight: 650,
              color: '#171717',
              cursor: 'pointer',
              boxShadow: '0 3px 8px rgba(24, 24, 24, 0.06)'
            }}
          >
            Done
          </button>
        </div>
      </div>
    );
  }

  // Payment Selection Form (Full width to match all other cards, no shrinking)
  return (
    <div style={{
      background: '#FFFFFF',
      border: '1px solid #e8e6e0',
      borderRadius: 16,
      padding: '24px 28px',
      width: '100%',
      boxSizing: 'border-box',
      boxShadow: '0 4px 16px rgba(0, 0, 0, 0.03)',
      fontFamily: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, borderBottom: '1px solid #e8e6e0', paddingBottom: 14 }}>
        <div>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 650, color: '#171717', margin: '0 0 4px 0', letterSpacing: '-0.03em' }}>
            Pay or Defer Overload Fee
          </h2>
          <div style={{ fontSize: '13px', color: '#737373' }}>
            {termName} • {request.requestedCreditHours} Credit Hours • <strong style={{ color: '#171717' }}>EGP {totalCost.toLocaleString()}</strong>
          </div>
        </div>
        <button
          onClick={onBack}
          style={{
            background: 'transparent',
            border: 'none',
            color: '#737373',
            fontSize: '14px',
            cursor: 'pointer',
            padding: '6px 10px',
            borderRadius: 6
          }}
          title="Close"
        >
          ✕
        </button>
      </div>

      <p style={{ color: '#737373', fontSize: '14px', margin: '0 0 16px 0' }}>
        Pick one option to activate your extra hours immediately.
      </p>

      {/* Failure State Banner (Req 93) */}
      {error && (
        <div style={{
          background: '#FEE2E2',
          border: '1px solid #FECACA',
          borderRadius: 12,
          padding: '12px 16px',
          marginBottom: 16
        }}>
          <div style={{ color: '#991B1B', fontWeight: 600, fontSize: '13px', marginBottom: 4 }}>
            Payment didn't go through.
          </div>
          <div style={{ color: '#991B1B', fontSize: '12px', marginBottom: 10 }}>
            {error || 'Your request is still waiting and nothing was charged.'}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={loading}
              style={{
                background: '#f4e7a1',
                border: '1px solid #e8e6e0',
                borderRadius: 8,
                padding: '6px 14px',
                fontSize: '12px',
                fontWeight: 600,
                color: '#171717',
                cursor: 'pointer'
              }}
            >
              Retry
            </button>
            <button
              type="button"
              onClick={() => setSelectedMethod('INSTALLMENT')}
              style={{
                background: 'transparent',
                border: '1px solid #e8e6e0',
                borderRadius: 8,
                padding: '6px 14px',
                fontSize: '12px',
                fontWeight: 500,
                color: '#171717',
                cursor: 'pointer'
              }}
            >
              Use installment instead
            </button>
          </div>
        </div>
      )}

      {/* Option Rows */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 18 }}>
        {/* Option 1: Wallet */}
        <div
          onClick={() => handleSelectMethod('WALLET')}
          style={{
            border: selectedMethod === 'WALLET' ? '2px solid #171717' : '1px solid #e8e6e0',
            borderRadius: 12,
            padding: '14px 18px',
            cursor: 'pointer',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: selectedMethod === 'WALLET' ? '#faf9f5' : '#FFFFFF',
            transition: 'all 0.15s ease'
          }}
        >
          <div>
            <div style={{ fontWeight: 600, fontSize: '14px', color: '#171717' }}>Pay from wallet</div>
            <div style={{ fontSize: '12px', color: '#737373', marginTop: 2 }}>
              Current wallet balance: EGP {walletBalance.toLocaleString()}
            </div>
          </div>
          <div>
            {isWalletSufficient ? (
              <span style={{ fontSize: '11px', fontWeight: 650, padding: '3px 10px', borderRadius: 999, background: '#DCFCE7', color: '#166534', border: '1px solid #BBF7D0' }}>
                Sufficient Balance
              </span>
            ) : (
              <span style={{ fontSize: '11px', fontWeight: 650, padding: '3px 10px', borderRadius: 999, background: '#FEE2E2', color: '#991B1B', border: '1px solid #FECACA' }}>
                EGP {shortfall.toLocaleString()} short
              </span>
            )}
          </div>
        </div>

        {/* Option 2: Card */}
        <div
          onClick={() => handleSelectMethod('GATEWAY')}
          style={{
            border: selectedMethod === 'GATEWAY' ? '2px solid #171717' : '1px solid #e8e6e0',
            borderRadius: 12,
            padding: '14px 18px',
            cursor: 'pointer',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: selectedMethod === 'GATEWAY' ? '#faf9f5' : '#FFFFFF',
            transition: 'all 0.15s ease'
          }}
        >
          <div>
            <div style={{ fontWeight: 600, fontSize: '14px', color: '#171717' }}>Pay by card</div>
            <div style={{ fontSize: '12px', color: '#737373', marginTop: 2 }}>
              Fast and secure card checkout
            </div>
          </div>
        </div>

        {/* Option 2 Progressive Disclosure: Card fields */}
        {selectedMethod === 'GATEWAY' && (
          <div style={{
            background: '#faf9f5',
            border: '1px solid #e8e6e0',
            borderRadius: 12,
            padding: '16px 18px',
            display: 'grid',
            gap: 12
          }}>
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#737373', marginBottom: 4 }}>CARDHOLDER NAME</label>
              <input
                type="text"
                value={cardholderName}
                onChange={(e) => updateCardField('cardholderName', e.target.value)}
                style={{ width: '100%', height: 42, padding: '0 12px', borderRadius: 8, border: '1px solid #e1dfd8', fontSize: '13px', background: '#FFFFFF', boxSizing: 'border-box' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#737373', marginBottom: 4 }}>CARD NUMBER</label>
              <input
                type="text"
                value={cardNumber}
                onChange={(e) => { updateCardField('cardNumber', e.target.value); setError(null); }}
                placeholder="•••• •••• •••• ••••"
                style={{ width: '100%', height: 42, padding: '0 12px', borderRadius: 8, border: '1px solid #e1dfd8', fontSize: '13px', background: '#FFFFFF', boxSizing: 'border-box' }}
              />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#737373', marginBottom: 4 }}>EXPIRY</label>
                <input
                  type="text"
                  value={expiry}
                  onChange={(e) => updateCardField('expiry', e.target.value)}
                  placeholder="MM/YY"
                  style={{ width: '100%', height: 42, padding: '0 12px', borderRadius: 8, border: '1px solid #e1dfd8', fontSize: '13px', background: '#FFFFFF', boxSizing: 'border-box' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#737373', marginBottom: 4 }}>CVV</label>
                <input
                  type="password"
                  value={cvv}
                  onChange={(e) => updateCardField('cvv', e.target.value)}
                  placeholder="123"
                  maxLength={4}
                  style={{ width: '100%', height: 42, padding: '0 12px', borderRadius: 8, border: '1px solid #e1dfd8', fontSize: '13px', background: '#FFFFFF', boxSizing: 'border-box' }}
                />
              </div>
            </div>
            <div style={{ fontSize: '11px', color: '#737373' }}>
              Encrypted and secure. Card numbers and CVVs are never stored.
            </div>
          </div>
        )}

        {/* Option 3: Installment */}
        <div
          onClick={() => handleSelectMethod('INSTALLMENT')}
          style={{
            border: selectedMethod === 'INSTALLMENT' ? '2px solid #171717' : '1px solid #e8e6e0',
            borderRadius: 12,
            padding: '14px 18px',
            cursor: 'pointer',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: selectedMethod === 'INSTALLMENT' ? '#faf9f5' : '#FFFFFF',
            transition: 'all 0.15s ease'
          }}
        >
          <div>
            <div style={{ fontWeight: 600, fontSize: '14px', color: '#171717' }}>Add to next installment</div>
            <div style={{ fontSize: '12px', color: '#737373', marginTop: 2 }}>
              Charged with your upcoming university installment bill
            </div>
          </div>
          <div>
            <span style={{ fontSize: '11px', fontWeight: 600, padding: '3px 10px', borderRadius: 999, background: '#F1F5F9', color: '#475569', border: '1px solid #E2E8F0' }}>
              No payment now
            </span>
          </div>
        </div>
      </div>

      {/* "What happens next" Box */}
      <div style={{
        background: '#f7f7f4',
        borderRadius: 12,
        padding: '12px 16px',
        fontSize: '13px',
        color: '#525252',
        marginBottom: 18,
        lineHeight: 1.5
      }}>
        {selectedMethod === 'WALLET' && (
          <span>
            <strong>Consequence: </strong>EGP {totalCost.toLocaleString()} leaves your wallet. Hours activate immediately. You receive an official payment receipt.
          </span>
        )}
        {selectedMethod === 'GATEWAY' && (
          <span>
            <strong>Consequence: </strong>Card is simulated for EGP {totalCost.toLocaleString()}. Hours activate immediately. You receive an official payment receipt.
          </span>
        )}
        {selectedMethod === 'INSTALLMENT' && (
          <span>
            <strong>Consequence: </strong>No payment today. EGP {totalCost.toLocaleString()} is deferred to your next tuition installment. Hours activate immediately.
          </span>
        )}
      </div>

      {/* Shortfall warning */}
      {selectedMethod === 'WALLET' && !isWalletSufficient && (
        <div style={{
          fontSize: '12px',
          color: '#991B1B',
          background: '#FEF2F2',
          border: '1px solid #FECACA',
          borderRadius: 8,
          padding: '10px 14px',
          marginBottom: 18
        }}>
          Short by EGP {shortfall.toLocaleString()}. Top up your wallet or choose card/installment. (Split payments are not supported).
        </div>
      )}

      {/* Footer Actions */}
      <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', borderTop: '1px solid #e8e6e0', paddingTop: 16 }}>
        <button
          type="button"
          onClick={onBack}
          style={{
            background: 'transparent',
            border: '1px solid #e8e6e0',
            borderRadius: 12,
            padding: '10px 20px',
            fontSize: '13px',
            fontWeight: 600,
            color: '#171717',
            cursor: 'pointer'
          }}
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleConfirm}
          disabled={loading || (selectedMethod === 'WALLET' && !isWalletSufficient) || (selectedMethod === 'GATEWAY' && !cardNumber.trim())}
          style={{
            background: (selectedMethod === 'WALLET' && !isWalletSufficient) || (selectedMethod === 'GATEWAY' && !cardNumber.trim()) ? '#e5e7eb' : '#f4e7a1',
            color: (selectedMethod === 'WALLET' && !isWalletSufficient) || (selectedMethod === 'GATEWAY' && !cardNumber.trim()) ? '#9ca3af' : '#171717',
            border: '1px solid #e8e6e0',
            borderRadius: 12,
            padding: '10px 26px',
            fontSize: '13px',
            fontWeight: 650,
            cursor: (loading || (selectedMethod === 'WALLET' && !isWalletSufficient) || (selectedMethod === 'GATEWAY' && !cardNumber.trim())) ? 'not-allowed' : 'pointer',
            boxShadow: '0 3px 8px rgba(24, 24, 24, 0.06)',
            transition: 'background 0.15s ease'
          }}
          onMouseEnter={(e) => {
            if (!(selectedMethod === 'WALLET' && !isWalletSufficient)) {
              e.currentTarget.style.background = '#e5ce63';
            }
          }}
          onMouseLeave={(e) => {
            if (!(selectedMethod === 'WALLET' && !isWalletSufficient)) {
              e.currentTarget.style.background = '#f4e7a1';
            }
          }}
        >
          {loading
            ? 'Processing...'
            : selectedMethod === 'INSTALLMENT'
            ? 'Confirm Deferral'
            : `Pay EGP ${totalCost.toLocaleString()}`}
        </button>
      </div>
    </div>
  );
}
