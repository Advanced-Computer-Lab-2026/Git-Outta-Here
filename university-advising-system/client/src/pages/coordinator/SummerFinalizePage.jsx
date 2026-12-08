// Requirements: 132, 135, 148 — Summer votes, enrolment and finalization of the offerings

import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Table from '../../components/common/Table/Table';
import ConfirmDialog from '../../components/common/ConfirmDialog/ConfirmDialog';
import DeadlineNotice from '../../components/common/DeadlineNotice/DeadlineNotice';
import Loading from '../../components/common/Loading/Loading';
import Message from '../../components/common/Message/Message';
import MessageSlot from '../../components/common/Toast/MessageSlot';
import StatusText from '../../components/common/StatusText/StatusText';
import { useToast } from '../../context/ToastContext';
import { errorMessage, summerService } from '../../services/summerService';
import { dateTime } from '../../utils/summerFormat';
import './summerFinalize.css';

function noticeFor(term) {
  if (term.finalizedAt) return `${term.name} offerings were finalized ${dateTime(term.finalizedAt)}.`;
  if (term.votingState === 'UPCOMING') return `${term.name} voting opens ${dateTime(term.votingStart)}.`;
  if (term.votingState === 'OPEN') return `${term.name} voting closes ${dateTime(term.votingEnd)}. Vote counts appear afterwards.`;
  if (!term.registrationClosed) return `${term.name} registration closes ${dateTime(term.registrationDeadline)}. Offerings can be finalized afterwards.`;
  return `${term.name} registration closed ${dateTime(term.registrationDeadline)}. Finalize the offerings.`;
}

function offeringStatus(offering) {
  if (offering.publicationStatus === 'cancelled') return ['danger', 'Cancelled'];
  if (offering.publicationStatus === 'published') return ['active', 'Published'];
  if (offering.eligibleToOffer === false) return ['danger', 'Ineligible to Offer'];
  return ['muted', 'Draft'];
}

const outcomeText = ({ confirmed, cancelled }) => {
  const kept = confirmed.length ? `Running: ${confirmed.map((c) => c.courseCode).join(', ')}.` : 'No course reached its minimum enrolment.';
  const dropped = cancelled.length
    ? ` Cancelled and refunded: ${cancelled.map((c) => `${c.courseCode} (${c.refunded} refunded)`).join(', ')}.`
    : '';
  return `${kept}${dropped} Review the paid students' schedules in Advising Schedules.`;
};

export default function SummerFinalizePage() {
  const navigate = useNavigate();
  const { showSuccess } = useToast();
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState('');

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const current = await summerService.getCurrentTerm();
      setData(current ? await summerService.getResults(current.id) : { term: null, offerings: [] });
    } catch (err) {
      setLoadError(errorMessage(err, 'The Summer term could not be loaded.'));
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loadError) {
    return (
      <section className="summer-finalize">
        <Message variant="error">{loadError}</Message>
        <div><button type="button" className="btn btn--outline" onClick={load}>Try Again</button></div>
      </section>
    );
  }
  if (!data) return <Loading message="Loading the Summer term..." />;

  const { term, offerings } = data;
  if (!term) {
    return (
      <section className="summer-finalize">
        <div className="summer-finalize__empty">
          <p>No Summer term with voting settings has been set up. The administrator creates it in Academic Terms.</p>
          <button type="button" className="btn btn--outline" onClick={() => navigate('/coordinator/dashboard')}>Back to Dashboard</button>
        </div>
      </section>
    );
  }

  const finalize = async () => {
    setBusy(true);
    setDialogError('');
    try {
      const outcome = await summerService.finalizeOfferings(term.id);
      setConfirming(false);
      showSuccess(outcomeText(outcome), 'Summer offerings finalized');
      await load();
    } catch (err) {
      setDialogError(errorMessage(err, 'The offerings could not be finalized.'));
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    {
      key: 'course',
      title: 'Course',
      render: (course) => (
        <span className="summer-finalize__course">
          <strong>{course.courseCode}</strong>
          <span className="summer-finalize__course-name">{course.courseName}</span>
        </span>
      ),
    },
    {
      key: 'votes',
      title: 'Votes',
      nowrap: true,
      render: (votes) => (votes === null ? 'After deadline' : `${votes} of ${term.minVotes}`),
    },
    {
      key: 'status',
      title: 'Status',
      nowrap: true,
      render: (_, offering) => {
        const [tone, label] = offeringStatus(offering);
        return <StatusText tone={tone}>{label}</StatusText>;
      },
    },
    {
      key: 'paid',
      title: 'Paid / Min',
      nowrap: true,
      render: (paid, offering) => `${paid} / ${offering.minEnrollment || '—'}`,
    },
    { key: 'capacity', title: 'Capacity', nowrap: true },
    { key: 'pending', title: 'Unpaid', nowrap: true },
    { key: 'waitlisted', title: 'Waiting', nowrap: true },
    { key: 'refunded', title: 'Refunded', nowrap: true },
  ];

  return (
    <section className="summer-finalize">
      <DeadlineNotice>{noticeFor(term)}</DeadlineNotice>
      <MessageSlot inline />
      <Table columns={columns} data={offerings} keyField="id" emptyMessage={`No course offerings have been added to ${term.name}.`} />
      <div className="summer-finalize__footer">
        <p className="summer-finalize__note">
          Finalizing cancels every published course with fewer paid students than its minimum and refunds them to their wallets.
        </p>
                <button
          type="button"
          className="btn"
          style={{
            border: '1px solid #6d5e0f', // The olive/gold border
            background: '#ffffff',      // White background
            color: '#6d5e0f',           // Gold text
            fontWeight: '600',
            borderRadius: '6px',
            padding: '8px 16px',        // Slightly bigger padding for this primary action
            cursor: (!term.registrationClosed || Boolean(term.finalizedAt)) ? 'not-allowed' : 'pointer',
            opacity: (!term.registrationClosed || Boolean(term.finalizedAt)) ? 0.6 : 1
          }}
          disabled={!term.registrationClosed || Boolean(term.finalizedAt)}
          onClick={() => { setDialogError(''); setConfirming(true); }}
        >
          Finalize Offerings
        </button>
      </div>

      {confirming && (
        <ConfirmDialog
          idPrefix="summer-finalize"
          title={`Finalize the ${term.name} offerings?`}
          description="Courses below their minimum enrolment are cancelled, paid students are refunded and told. This cannot be undone."
          tone="danger"
          confirmLabel="Finalize"
          busy={busy}
          error={dialogError}
          onCancel={() => setConfirming(false)}
          onConfirm={finalize}
        />
      )}
    </section>
  );
}
