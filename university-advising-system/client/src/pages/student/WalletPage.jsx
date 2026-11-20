import React, { useState, useEffect } from 'react';
import api from '../../services/api';
import { useAuth } from '../../hooks/useAuth';

import './WalletPage.css';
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
      <div className="wallet-page__div-1">
        Loading wallet...
      </div>
    );
  }

  if (error) {
    return (
      <div className="wallet-page__div-2">
        Error: {error}
      </div>
    );
  }

  return (
    <div className="page-container wallet-page__div-3">
      <h2 className="wallet-page__h2-1">
        Student Account Wallet & Payments
      </h2>
      
      {/* Balance Card */}
      <div className="wallet-page__div-4">
        <h3 className="wallet-page__h3-1">
          Current Balance
        </h3>
        <div className="wallet-page__div-5">
          EGP {walletData?.balance?.toLocaleString() || 0}
        </div>
      </div>

      {/* Transaction History Table */}
      <h3 className="wallet-page__h3-2">
        Transaction History
      </h3>
      
      {walletData?.transactions?.length > 0 ? (
        <div className="wallet-page__div-6">
          <table className="wallet-page__table-1">
            <thead>
              <tr className="wallet-page__tr-1">
                <th className="wallet-page__th-1">Date</th>
                <th className="wallet-page__th-1">Type</th>
                <th className="wallet-page__th-1">Description</th>
                <th className="wallet-page__th-1">Amount</th>
                <th className="wallet-page__th-1">Resulting Balance</th>
              </tr>
            </thead>
            <tbody>
              {walletData.transactions.map((tx) => (
                <tr key={tx._id} className="wallet-page__tr-2">
                  <td className="wallet-page__td-1">
                    {new Date(tx.createdAt).toLocaleDateString()}
                  </td>
                  <td className="wallet-page__td-2">
                    <span className="wallet-page__span-1" style={{ '--background-color': tx.type === 'refund' || tx.type === 'payment' ? '#DCFCE7' : '#F1F5F9', '--color': tx.type === 'refund' || tx.type === 'payment' ? '#166534' : '#334155', '--border': `1px solid ${tx.type === 'refund' || tx.type === 'payment' ? '#BBF7D0' : '#E2E8F0'}` }}>
                      {tx.type.charAt(0).toUpperCase() + tx.type.slice(1)}
                    </span>
                  </td>
                  <td className="wallet-page__td-1">{tx.relatedRequest || '-'}</td>
                  <td className="wallet-page__td-3" style={{ '--color': tx.type === 'debit' ? '#DC2626' : '#166534' }}>
                    {tx.type === 'debit' ? '-' : '+'} EGP {tx.amount.toLocaleString()}
                  </td>
                  <td className="wallet-page__td-4">
                    EGP {tx.resultingBalance.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="wallet-page__div-7">
          <div className="wallet-page__div-8">No Wallet Transactions Found</div>
          <div className="wallet-page__div-9">
            Tuition credits, student deposits, and extra credit hour payments will be reflected here in your official ledger.
          </div>
        </div>
      )}
    </div>
  );
}
