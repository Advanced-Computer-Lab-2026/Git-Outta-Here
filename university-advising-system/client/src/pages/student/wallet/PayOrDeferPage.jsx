import React, { useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../hooks/useAuth';
import Payment from '../../../components/extraHours/Payment';
import { needsSettlement, useWalletData } from './walletData';
import '../../../components/common/ProfileView/AccountProfileView.css';
import './wallet.css';

/**
 * Pay or Defer (Req 90-93), opened from the Awaiting payment tab of Payments, the only place a fee is paid or deferred.
 * Two screens beside a fee summary: first add to next installment (confirmed in a dialog) or pay now; then, for a
 * payment only, wallet or card (?step=pay). Nothing is chosen at first and the card fields start empty.
 * A declined card keeps the student here with the error message (Pay retries). Success returns to the Receipts tab of Payments with the
 * receipt or deferral confirmation open.
 */
export default function PayOrDeferPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const { loading, error, wallet, requests, reload } = useWalletData({ studentId: user?.studentId, ready: !authLoading });
  const stripeCancelled = searchParams.get('stripe_cancelled') === '1';
  const [cardData, setCardData] = useState({
    settleChoice: stripeCancelled ? 'NOW' : null,
    selectedMethod: stripeCancelled ? 'GATEWAY' : null,
  });

  const request = requests.find((item) => item._id === id);

  // Cancel goes back to where the student came from (the Awaiting payment tab in normal use).
  const goBack = () => (location.key !== 'default' ? navigate(-1) : navigate('/student/transactions'));

  // Two screens in the URL (?step=pay for the payment method), so the browser Back button steps back too.
  // Continue pushes the payment screen; Back pops it when it was pushed from here, and replaces it otherwise.
  const step = searchParams.get('step') === 'pay' ? 'pay' : 'settle';
  const changeStep = (next) => {
    if (next === 'pay') setSearchParams({ step: 'pay' }, { state: { fromSettle: true } });
    else if (location.state?.fromSettle) navigate(-1);
    else setSearchParams({}, { replace: true });
  };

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
        persistedCardData={cardData}
        onCardDataChange={setCardData}
        step={step}
        onStepChange={changeStep}
        onBack={goBack}
        confirmDeferral
        stripeCancelled={stripeCancelled}
        onSettlementComplete={() => navigate('/student/transactions?tab=transactions',{ replace: true, state: { settledId: request._id } })}
      />
    </section>
  );
}
