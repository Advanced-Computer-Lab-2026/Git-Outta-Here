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
  }, []);

  if (loading) return <div style={{ padding: '2rem' }}>Loading wallet...</div>;
  if (error) return <div style={{ padding: '2rem', color: 'red' }}>Error: {error}</div>;

  return (
    <div className="page-container" style={{ padding: '2rem', maxWidth: '1000px', margin: '0 auto' }}>
      <h2 style={{ marginBottom: '1.5rem', color: '#1e3a8a' }}>Student Account Wallet & Payments</h2>
      
      {/* Balance Card */}
      <div style={{
        background: 'linear-gradient(to right, #1e3a8a, #3b82f6)',
        color: 'white',
        padding: '2rem',
        borderRadius: '12px',
        marginBottom: '2rem',
        boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)'
      }}>
        <h3 style={{ margin: '0 0 0.5rem 0', fontWeight: 'normal', opacity: 0.9 }}>Current Balance</h3>
        <div style={{ fontSize: '2.5rem', fontWeight: 'bold' }}>
          EGP {walletData?.balance?.toLocaleString()}
        </div>
      </div>

      {/* Transaction History Table */}
      <h3 style={{ marginBottom: '1rem', color: '#334155' }}>Transaction History</h3>
      
      {walletData?.transactions?.length > 0 ? (
        <div style={{ overflowX: 'auto', background: 'white', borderRadius: '8px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0' }}>
                <th style={{ padding: '1rem', color: '#475569', fontWeight: '600' }}>Date</th>
                <th style={{ padding: '1rem', color: '#475569', fontWeight: '600' }}>Type</th>
                <th style={{ padding: '1rem', color: '#475569', fontWeight: '600' }}>Description</th>
                <th style={{ padding: '1rem', color: '#475569', fontWeight: '600' }}>Amount</th>
                <th style={{ padding: '1rem', color: '#475569', fontWeight: '600' }}>Resulting Balance</th>
              </tr>
            </thead>
            <tbody>
              {walletData.transactions.map((tx) => (
                <tr key={tx._id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                  <td style={{ padding: '1rem', color: '#334155' }}>
                    {new Date(tx.createdAt).toLocaleDateString()}
                  </td>
                  <td style={{ padding: '1rem' }}>
                    <span style={{
                      padding: '0.25rem 0.75rem',
                      borderRadius: '9999px',
                      fontSize: '0.875rem',
                      fontWeight: '500',
                      backgroundColor: tx.type === 'refund' || tx.type === 'payment' ? '#dcfce7' : '#fee2e2',
                      color: tx.type === 'refund' || tx.type === 'payment' ? '#166534' : '#991b1b'
                    }}>
                      {tx.type.charAt(0).toUpperCase() + tx.type.slice(1)}
                    </span>
                  </td>
                  <td style={{ padding: '1rem', color: '#334155' }}>{tx.relatedRequest || '-'}</td>
                  <td style={{ padding: '1rem', fontWeight: '500', color: tx.type === 'debit' ? '#ef4444' : '#22c55e' }}>
                    {tx.type === 'debit' ? '-' : '+'} EGP {tx.amount.toLocaleString()}
                  </td>
                  <td style={{ padding: '1rem', color: '#334155', fontWeight: '500' }}>
                    EGP {tx.resultingBalance.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div style={{ padding: '2rem', textAlign: 'center', background: '#f8fafc', borderRadius: '8px', color: '#64748b' }}>
          No transactions found.
        </div>
      )}
    </div>
  );
}
