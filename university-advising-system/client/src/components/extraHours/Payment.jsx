import React, { useState } from 'react';
import extraHoursService from '../../services/extraHoursService';

const YELLOW = '#FFCB05';
const BORDER = '#111827';
const FONT = "'Kantumruy Pro', system-ui, sans-serif";

export default function Payment({ request, walletBalance = 0, onBack, onSettlementComplete }) {
  const [selectedPath, setSelectedPath] = useState(null); // null | 'PAY_NOW' | 'INSTALLMENT'
  const [payMethod, setPayMethod] = useState('WALLET'); // 'WALLET' | 'GATEWAY'
  const [cardholderName, setCardholderName] = useState('Ahmed Mohamed Ali');
  const [cardNumber, setCardNumber] = useState('4242 4242 4242 4242');
  const [expiry, setExpiry] = useState('12/28');
  const [cvv, setCvv] = useState('123');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [receipt, setReceipt] = useState(null);

  const totalCost = request?.itemizedCost?.totalCost || 0;
  const hasSufficientWallet = walletBalance >= totalCost;

  // Handle Option 1: Add to Next University Installment (Req. 90, 92)
  const handleConfirmInstallment = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await extraHoursService.chooseSettlement(request._id, 'INSTALLMENT');
      setReceipt({
        type: 'DEFERRED_CONFIRMATION',
        data: res.data
      });
      if (onSettlementComplete) onSettlementComplete(res.data);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to defer charge to installment');
    } finally {
      setLoading(false);
    }
  };

  // Handle Option 2: Pay Now via Wallet or Gateway Sandbox (Req. 91)
  const handleProcessPayment = async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = {
        paymentMethod: payMethod,
      };

      if (payMethod === 'GATEWAY') {
        // STRICT COMPLIANCE: Do NOT send or store full PAN/CVV. Only send last 4 digits for receipt display.
        payload.cardLast4 = cardNumber.replace(/\s+/g, '').slice(-4) || '4242';
        payload.cardBrand = 'Visa (Sandbox)';
      }

      const res = await extraHoursService.payRequest(request._id, payload);
      setReceipt({
        type: 'PAID_RECEIPT',
        data: res.data
      });
      if (onSettlementComplete) onSettlementComplete(res.data);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Payment processing failed');
    } finally {
      setLoading(false);
    }
  };

  // 1. Success Receipt / Confirmation View
  if (receipt) {
    const isDeferred = receipt.type === 'DEFERRED_CONFIRMATION';
    return (
      <div style={{
        background: '#FFFFFF',
        border: `2px solid ${BORDER}`,
        boxShadow: '4px 4px 0px #000000',
        borderRadius: 16,
        padding: '2rem',
        maxWidth: 650,
        margin: '0 auto',
        fontFamily: FONT
      }}>
        <div style={{
          background: isDeferred ? '#EFF6FF' : '#DCFCE7',
          color: isDeferred ? '#1E40AF' : '#166534',
          padding: '12px 16px',
          borderRadius: 8,
          marginBottom: '1.5rem',
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          gap: 8
        }}>
          <span>{isDeferred ? 'ℹ️ Installment Deferred' : '✅ Payment Successful'}</span>
        </div>

        <h3 style={{ margin: '0 0 0.5rem 0', color: '#111827' }}>
          {isDeferred ? 'Deferred-Payment Confirmation' : 'Official Paid Receipt'}
        </h3>
        <p style={{ color: '#4B5563', fontSize: '0.9rem', marginBottom: '1.5rem' }}>
          {isDeferred 
            ? 'Your extra credit hours fee has been added to your upcoming university installment. Your approved hours are now active.'
            : 'Your payment was confirmed and your approved extra credit hours are now active in your academic schedule.'
          }
        </p>

        <div style={{
          background: '#F9FAFB',
          border: '1px solid #E5E7EB',
          borderRadius: 8,
          padding: '1rem',
          marginBottom: '1.5rem',
          fontSize: '0.95rem'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ color: '#6B7280' }}>Reference Code:</span>
            <span style={{ fontWeight: 600 }}>
              {isDeferred 
                ? receipt.data.deferredCharge?.installmentReference 
                : receipt.data.payment?.transactionReference}
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ color: '#6B7280' }}>Amount:</span>
            <span style={{ fontWeight: 700, color: '#111827' }}>
              EGP {totalCost.toLocaleString()}
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ color: '#6B7280' }}>Settlement Method:</span>
            <span style={{ fontWeight: 600 }}>
              {isDeferred ? 'Next University Installment' : (payMethod === 'WALLET' ? 'Student Digital Wallet' : 'Payment Gateway Sandbox')}
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: '#6B7280' }}>Approved Extra Hours:</span>
            <span style={{ fontWeight: 700, color: '#059669' }}>
              +{request.requestedCreditHours} Hours Activated
            </span>
          </div>
        </div>

        {/* Reversible Navigation */}
        <button
          onClick={onBack}
          style={{
            background: YELLOW,
            border: `2px solid ${BORDER}`,
            boxShadow: '3px 3px 0px #000000',
            borderRadius: 50,
            padding: '10px 28px',
            fontFamily: FONT,
            fontWeight: 600,
            cursor: 'pointer',
            width: '100%'
          }}
        >
          Return to My Requests
        </button>
      </div>
    );
  }

  return (
    <div style={{
      background: '#FFFFFF',
      border: `2px solid ${BORDER}`,
      boxShadow: '4px 4px 0px #000000',
      borderRadius: 16,
      padding: '2rem',
      maxWidth: 700,
      margin: '0 auto',
      fontFamily: FONT
    }}>
      {/* Header & Reversible Back Button */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
        <div>
          <h2 style={{ margin: '0 0 4px 0', color: '#111827', fontSize: '1.35rem' }}>
            Extra Credit Hours Settlement
          </h2>
          <span style={{
            background: '#FEF3C7',
            color: '#92400E',
            padding: '3px 10px',
            borderRadius: 20,
            fontSize: '0.8rem',
            fontWeight: 600,
            border: '1px solid #F59E0B'
          }}>
            Status: Awaiting Payment Choice
          </span>
        </div>
        <button
          onClick={onBack}
          style={{
            background: '#F3F4F6',
            border: `1px solid ${BORDER}`,
            borderRadius: 50,
            padding: '6px 16px',
            fontSize: '0.85rem',
            cursor: 'pointer',
            fontFamily: FONT
          }}
        >
          ← Back
        </button>
      </div>

      {error && (
        <div style={{
          background: '#FEE2E2',
          border: '1px solid #EF4444',
          color: '#991B1B',
          padding: '10px 14px',
          borderRadius: 8,
          marginBottom: '1.25rem',
          fontSize: '0.9rem'
        }}>
          {error}
        </div>
      )}

      {/* Itemized Cost Breakdown (Req. 88) */}
      <div style={{
        background: '#F9FAFB',
        border: '1px solid #E5E7EB',
        borderRadius: 12,
        padding: '1.25rem',
        marginBottom: '1.75rem'
      }}>
        <h4 style={{ margin: '0 0 0.75rem 0', color: '#374151' }}>Itemized Cost Breakdown</h4>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {request?.itemizedCost?.subtotals?.map((sub, idx) => (
            <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' }}>
              <span>
                <strong>{sub.courseCode}</strong> ({sub.creditHours} hrs @ EGP {sub.pricePerHour.toLocaleString()}/hr)
              </span>
              <span style={{ fontWeight: 600 }}>EGP {sub.subtotal.toLocaleString()}</span>
            </div>
          ))}
          <div style={{
            borderTop: '2px solid #E5E7EB',
            paddingTop: 8,
            marginTop: 4,
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: '1.1rem',
            fontWeight: 700,
            color: '#111827'
          }}>
            <span>Total Fee ({request.requestedCreditHours} hrs):</span>
            <span style={{ color: '#1E40AF' }}>EGP {totalCost.toLocaleString()}</span>
          </div>
        </div>
      </div>

      {/* Requirement 90: Choose Settlement Path */}
      {!selectedPath && (
        <div>
          <h3 style={{ margin: '0 0 0.5rem 0', fontSize: '1.05rem', color: '#1F2937' }}>
            Choose Your Settlement Option (Req. 90)
          </h3>
          <p style={{ color: '#6B7280', fontSize: '0.875rem', marginBottom: '1.25rem' }}>
            The request remains in <em>Awaiting Payment Choice</em> until you confirm one of the options below:
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.5rem' }}>
            {/* Choice A: Pay Now */}
            <div
              onClick={() => setSelectedPath('PAY_NOW')}
              style={{
                border: `2px solid ${BORDER}`,
                borderRadius: 12,
                padding: '1.25rem',
                cursor: 'pointer',
                background: '#FFFFFF',
                boxShadow: '3px 3px 0px #000000',
                transition: 'transform 0.1s',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between'
              }}
            >
              <div>
                <div style={{ fontSize: '1.75rem', marginBottom: '0.5rem' }}>💳</div>
                <h4 style={{ margin: '0 0 0.25rem 0', color: '#111827' }}>Pay Now</h4>
                <p style={{ margin: 0, fontSize: '0.85rem', color: '#6B7280' }}>
                  Pay immediately using your digital wallet balance or third-party payment gateway sandbox.
                </p>
              </div>
              <div style={{ marginTop: '1rem', fontWeight: 600, color: '#1E40AF', fontSize: '0.9rem' }}>
                Select Pay Now →
              </div>
            </div>

            {/* Choice B: Add to Next Installment */}
            <div
              onClick={() => setSelectedPath('INSTALLMENT')}
              style={{
                border: `2px solid ${BORDER}`,
                borderRadius: 12,
                padding: '1.25rem',
                cursor: 'pointer',
                background: '#FFFFFF',
                boxShadow: '3px 3px 0px #000000',
                transition: 'transform 0.1s',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between'
              }}
            >
              <div>
                <div style={{ fontSize: '1.75rem', marginBottom: '0.5rem' }}>🏛️</div>
                <h4 style={{ margin: '0 0 0.25rem 0', color: '#111827' }}>Add to Next Installment</h4>
                <p style={{ margin: 0, fontSize: '0.85rem', color: '#6B7280' }}>
                  Defer the fee to your upcoming university semester tuition bill. No immediate payment required.
                </p>
              </div>
              <div style={{ marginTop: '1rem', fontWeight: 600, color: '#059669', fontSize: '0.9rem' }}>
                Select Installment →
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Path A: Confirm Next Installment (Req. 90, 92) */}
      {selectedPath === 'INSTALLMENT' && (
        <div style={{
          background: '#EFF6FF',
          border: '1px solid #BFDBFE',
          borderRadius: 12,
          padding: '1.5rem',
          marginBottom: '1.5rem'
        }}>
          <h4 style={{ margin: '0 0 0.5rem 0', color: '#1E3A8A' }}>Confirm Installment Deferral</h4>
          <p style={{ margin: '0 0 1rem 0', fontSize: '0.9rem', color: '#1E40AF' }}>
            By confirming, EGP <strong>{totalCost.toLocaleString()}</strong> will be added as an outstanding deferred charge to your next semester tuition installment. Your approved extra hours will be activated immediately.
          </p>

          <div style={{ display: 'flex', gap: '1rem' }}>
            <button
              onClick={() => setSelectedPath(null)}
              style={{
                background: '#FFFFFF',
                border: `1px solid ${BORDER}`,
                borderRadius: 50,
                padding: '8px 20px',
                fontFamily: FONT,
                cursor: 'pointer'
              }}
            >
              Back to Options
            </button>
            <button
              onClick={handleConfirmInstallment}
              disabled={loading}
              style={{
                background: '#059669',
                color: '#FFFFFF',
                border: `2px solid ${BORDER}`,
                borderRadius: 50,
                padding: '8px 24px',
                fontFamily: FONT,
                fontWeight: 600,
                cursor: loading ? 'not-allowed' : 'pointer',
                boxShadow: '2px 2px 0px #000000'
              }}
            >
              {loading ? 'Confirming...' : 'Confirm & Activate Hours'}
            </button>
          </div>
        </div>
      )}

      {/* Path B: Pay Now via Wallet or Gateway Sandbox (Req. 91) */}
      {selectedPath === 'PAY_NOW' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 style={{ margin: 0, fontSize: '1.05rem', color: '#1F2937' }}>
              Select Payment Method (Req. 91)
            </h3>
            <button
              onClick={() => setSelectedPath(null)}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#1E40AF',
                textDecoration: 'underline',
                cursor: 'pointer',
                fontSize: '0.85rem'
              }}
            >
              Switch Option
            </button>
          </div>

          {/* Payment Method Selector */}
          <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem' }}>
            {/* Wallet Method */}
            <div
              onClick={() => setPayMethod('WALLET')}
              style={{
                flex: 1,
                border: `2px solid ${payMethod === 'WALLET' ? '#1E40AF' : '#E5E7EB'}`,
                background: payMethod === 'WALLET' ? '#F0F9FF' : '#FFFFFF',
                borderRadius: 10,
                padding: '1rem',
                cursor: 'pointer'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <strong style={{ fontSize: '0.95rem' }}>Student Wallet</strong>
                <span style={{ fontSize: '1.2rem' }}>👛</span>
              </div>
              <div style={{ fontSize: '0.85rem', color: '#4B5563' }}>
                Balance: <strong>EGP {walletBalance.toLocaleString()}</strong>
              </div>
              {!hasSufficientWallet && (
                <div style={{ color: '#DC2626', fontSize: '0.75rem', marginTop: 4, fontWeight: 600 }}>
                  ⚠️ Insufficient balance
                </div>
              )}
            </div>

            {/* Gateway Sandbox Method */}
            <div
              onClick={() => setPayMethod('GATEWAY')}
              style={{
                flex: 1,
                border: `2px solid ${payMethod === 'GATEWAY' ? '#1E40AF' : '#E5E7EB'}`,
                background: payMethod === 'GATEWAY' ? '#F0F9FF' : '#FFFFFF',
                borderRadius: 10,
                padding: '1rem',
                cursor: 'pointer'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <strong style={{ fontSize: '0.95rem' }}>Credit Card (Sandbox)</strong>
                <span style={{ fontSize: '1.2rem' }}>💳</span>
              </div>
              <div style={{ fontSize: '0.85rem', color: '#4B5563' }}>
                Simulated Sandbox Gateway
              </div>
              <div style={{ color: '#059669', fontSize: '0.75rem', marginTop: 4 }}>
                ✓ Instant Authorization
              </div>
            </div>
          </div>

          {/* Wallet Execution Details */}
          {payMethod === 'WALLET' && (
            <div style={{
              background: '#F9FAFB',
              border: '1px solid #E5E7EB',
              borderRadius: 8,
              padding: '1rem',
              marginBottom: '1.5rem'
            }}>
              <p style={{ margin: '0 0 0.5rem 0', fontSize: '0.9rem', color: '#374151' }}>
                Total to deduct from wallet: <strong>EGP {totalCost.toLocaleString()}</strong>
              </p>
              <p style={{ margin: 0, fontSize: '0.85rem', color: '#6B7280' }}>
                Remaining wallet balance after payment: <strong>EGP {(walletBalance - totalCost).toLocaleString()}</strong>
              </p>
            </div>
          )}

          {/* Gateway Sandbox Form Details */}
          {payMethod === 'GATEWAY' && (
            <div style={{
              background: '#F9FAFB',
              border: '1px solid #E5E7EB',
              borderRadius: 12,
              padding: '1.25rem',
              marginBottom: '1.5rem'
            }}>
              <div style={{
                background: '#FEF3C7',
                color: '#92400E',
                padding: '8px 12px',
                borderRadius: 6,
                fontSize: '0.8rem',
                marginBottom: '1rem',
                border: '1px solid #FDE68A'
              }}>
                🔒 <strong>Sandbox Simulation Mode:</strong> Per system requirements, no actual bank cards are charged, and <strong>no card numbers or CVVs are stored on university servers</strong>.
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', color: '#4B5563', marginBottom: 2 }}>Cardholder Name</label>
                  <input
                    type="text"
                    value={cardholderName}
                    onChange={(e) => setCardholderName(e.target.value)}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid #D1D5DB' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', color: '#4B5563', marginBottom: 2 }}>Card Number (Simulated)</label>
                  <input
                    type="text"
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    placeholder="4242 •••• •••• 4242"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid #D1D5DB' }}
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', color: '#4B5563', marginBottom: 2 }}>Expiry</label>
                    <input
                      type="text"
                      value={expiry}
                      onChange={(e) => setExpiry(e.target.value)}
                      placeholder="MM/YY"
                      style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid #D1D5DB' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', color: '#4B5563', marginBottom: 2 }}>CVV</label>
                    <input
                      type="password"
                      value={cvv}
                      onChange={(e) => setCvv(e.target.value)}
                      placeholder="•••"
                      maxLength={4}
                      style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid #D1D5DB' }}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div style={{ display: 'flex', gap: '1rem' }}>
            <button
              onClick={() => setSelectedPath(null)}
              style={{
                background: '#FFFFFF',
                border: `1px solid ${BORDER}`,
                borderRadius: 50,
                padding: '10px 24px',
                fontFamily: FONT,
                cursor: 'pointer'
              }}
            >
              Cancel
            </button>
            <button
              onClick={handleProcessPayment}
              disabled={loading || (payMethod === 'WALLET' && !hasSufficientWallet)}
              style={{
                flex: 1,
                background: (payMethod === 'WALLET' && !hasSufficientWallet) ? '#9CA3AF' : YELLOW,
                border: `2px solid ${BORDER}`,
                borderRadius: 50,
                padding: '10px 24px',
                fontFamily: FONT,
                fontWeight: 600,
                cursor: (loading || (payMethod === 'WALLET' && !hasSufficientWallet)) ? 'not-allowed' : 'pointer',
                boxShadow: '3px 3px 0px #000000'
              }}
            >
              {loading 
                ? 'Processing Payment...' 
                : (payMethod === 'WALLET' && !hasSufficientWallet 
                    ? 'Insufficient Wallet Balance' 
                    : `Confirm & Pay EGP ${totalCost.toLocaleString()}`)
              }
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
