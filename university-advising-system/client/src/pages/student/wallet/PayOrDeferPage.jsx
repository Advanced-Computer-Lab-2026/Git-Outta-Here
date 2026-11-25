import React, { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../../hooks/useAuth';
import Payment from '../../../components/extraHours/Payment';
import { needsSettlement, useWalletData } from './walletData';
import '../../../components/common/ProfileView/AccountProfileView.css';
import './wallet.css';

/**
 * Pay or Defer (Req 90-93), opened from the Awaiting payment tab of Payments, the only place a fee is paid or deferred. One page holds the three options so the student
 * compares them side by side: wallet, sandbox card gateway, or next installment (confirmed in a dialog).
 * A declined card keeps the student here with a Retry. Success returns to the Receipts tab of Payments with the
 * receipt or deferral confirmation open.
 */
export default function PayOrDeferPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, loading: authLoading } = useAuth();
  const defaultCardholder = user?.fullName || user?.name || '';
  const { loading, error, wallet, requests, reload } = useWalletData({ studentId: user?.studentId, ready: !authLoading });
  const [cardData, setCardData] = useState({ cardholderName: '', cardNumber: '', expiry: '', cvv: '', selectedMethod: null });

  const request = requests.find((item) => item._id === id);

  // Cancel goes back to where the student came from (the Awaiting payment tab in normal use).
  const goBack = () => (location.key !== 'default' ? navigate(-1) : navigate('/student/transactions'));

  if (loading) {
    return <section className="acct-page wallet-page"><p className="wallet-state">Loading the fee…</p></section>;
  }

  if (!request || !needsSettlement(request)) {
    return (
      <section className="acct-page wallet-page">
        {error && <div className="wallet-error" role="alert"><span>{error}</span>
          <button type="button" className="wallet-btn wallet-btn--outline wallet-btn--sm" onClick={reload}>Try again</button></div>}
        <article className="acct-card wallet-state-card">
          <p className="wallet-state">
            {request ? 'This extra-hours fee is already settled.' : 'This extra-hours fee could not be found.'}
          </p>
          <Link to="/student/transactions" className="wallet-btn wallet-btn--outline">Back to payments</Link>
        </article>
      </section>
    );
  }

  return (
    <section className="acct-page wallet-page wallet-settle">
      <Payment
        key={request._id}
        request={request}
        walletBalance={wallet?.balance ?? 0}
        persistedCardData={{ ...cardData, cardholderName: cardData.cardholderName || defaultCardholder }}
        onCardDataChange={setCardData}
        onBack={goBack}
        confirmDeferral
        onSettlementComplete={() => navigate('/student/transactions?tab=transactions',{ replace: true, state: { settledId: request._id } })}
      />
    </section>
  );
}
