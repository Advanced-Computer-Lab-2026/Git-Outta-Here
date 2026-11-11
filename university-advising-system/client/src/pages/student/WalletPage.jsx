import React, { useState, useEffect } from 'react';
import api from '../../services/api';
import { useAuth } from '../../hooks/useAuth';

export default function WalletPage() {
  const [walletData, setWalletData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const { user } = useAuth();
  const studentId = user?.studentId;

  useEffect(() => {
    if (!studentId) {
      setLoading(false);
      return;
    }
    // Fetch actual wallet data using the logged-in student's ID
    api.get(`/wallet/history/${studentId}`)
      .then((res) => {
        setWalletData(res.data.data);
      })
      .catch((err) => {
        setError(err.message || 'Failed to fetch wallet data');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [studentId]);

  if (loading) {
    return (
      <div style={{ padding: '3rem', textAlign: 'center', color: '#737373', fontSize: '0.9rem', fontFamily: 'Inter, system-ui, sans-serif' }}>
        Loading wallet...
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ padding: '2rem', color: '#991B1B', fontFamily: 'Inter, system-ui, sans-serif' }}>
        Error: {error}
      </div>
    );
  }

  return (
    <div className="page-container" style={{ padding: '2rem', maxWidth: '1000px', margin: '0 auto', fontFamily: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' }}>
      <h2 style={{ marginBottom: '1.5rem', color: '#171717', fontSize: 'var(--page-title-size, clamp(24px, 2.5vw, 30px))', fontWeight: 650, letterSpacing: '-0.04em', lineHeight: 1.15 }}>
        Student Account Wallet & Payments
      </h2>
      
      {/* Balance Card */}
      <div style={{
        background: '#FFFFFF',
        border: '1px solid #e8e6e0',
        borderRadius: 16,
        padding: '1.75rem 2rem',
        marginBottom: '2rem',
        boxShadow: '0 8px 28px rgba(24, 24, 24, 0.045)'
      }}>
        <h3 style={{ margin: '0 0 0.5rem 0', fontWeight: 600, fontSize: '13px', color: '#737373', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
          Current Balance
        </h3>
        <div style={{ fontSize: '2.5rem', fontWeight: 650, color: '#171717', letterSpacing: '-0.03em' }}>
          EGP {walletData?.balance?.toLocaleString() || 0}
        </div>
      </div>

      {/* Transaction History Table */}
      <h3 style={{ marginBottom: '1rem', color: '#171717', fontSize: '1.15rem', fontWeight: 650, letterSpacing: '-0.02em' }}>
        Transaction History
      </h3>
      
      {walletData?.transactions?.length > 0 ? (
        <div style={{
          overflowX: 'auto',
          background: '#FFFFFF',
          borderRadius: 16,
          border: '1px solid #e8e6e0',
          boxShadow: '0 8px 28px rgba(24, 24, 24, 0.045)'
        }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ background: '#faf9f5', borderBottom: '1px solid #e8e6e0' }}>
                <th style={{ padding: '14px 16px', color: '#737373', fontWeight: 600, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Date</th>
                <th style={{ padding: '14px 16px', color: '#737373', fontWeight: 600, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Type</th>
                <th style={{ padding: '14px 16px', color: '#737373', fontWeight: 600, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Description</th>
                <th style={{ padding: '14px 16px', color: '#737373', fontWeight: 600, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Amount</th>
                <th style={{ padding: '14px 16px', color: '#737373', fontWeight: 600, fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Resulting Balance</th>
              </tr>
            </thead>
            <tbody>
              {walletData.transactions.map((tx) => (
                <tr key={tx._id} style={{ borderBottom: '1px solid #f0efeb' }}>
                  <td style={{ padding: '14px 16px', color: '#171717', fontSize: '13px' }}>
                    {new Date(tx.createdAt).toLocaleDateString()}
                  </td>
                  <td style={{ padding: '14px 16px' }}>
                    <span style={{
                      padding: '3px 10px',
                      borderRadius: '9999px',
                      fontSize: '12px',
                      fontWeight: 600,
                      backgroundColor: tx.type === 'refund' || tx.type === 'payment' ? '#dcfce7' : '#fee2e2',
                      color: tx.type === 'refund' || tx.type === 'payment' ? '#166534' : '#991b1b',
                      border: `1px solid ${tx.type === 'refund' || tx.type === 'payment' ? '#bbf7d0' : '#fecaca'}`
                    }}>
                      {tx.type.charAt(0).toUpperCase() + tx.type.slice(1)}
                    </span>
                  </td>
                  <td style={{ padding: '14px 16px', color: '#171717', fontSize: '13px' }}>{tx.relatedRequest || '-'}</td>
                  <td style={{ padding: '14px 16px', fontWeight: 600, fontSize: '13px', color: tx.type === 'debit' ? '#ef4444' : '#166534' }}>
                    {tx.type === 'debit' ? '-' : '+'} EGP {tx.amount.toLocaleString()}
                  </td>
                  <td style={{ padding: '14px 16px', color: '#171717', fontWeight: 600, fontSize: '13px' }}>
                    EGP {tx.resultingBalance.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div style={{
          padding: '3rem 2rem',
          textAlign: 'center',
          background: '#FFFFFF',
          borderRadius: 16,
          border: '1px solid #e8e6e0',
          boxShadow: '0 8px 28px rgba(24, 24, 24, 0.045)',
          color: '#737373',
          fontSize: '0.9rem'
        }}>
          No transactions found.
        </div>
      )}
    </div>
  );
}
