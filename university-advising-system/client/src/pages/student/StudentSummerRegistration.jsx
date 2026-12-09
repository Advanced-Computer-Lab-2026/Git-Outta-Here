// Requirements: 137, 138, 142–144 — Summer course registration, waiting lists and add summer course requests

import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Table from '../../components/common/Table/Table';
import ConfirmDialog from '../../components/common/ConfirmDialog/ConfirmDialog';
import DeadlineNotice from '../../components/common/DeadlineNotice/DeadlineNotice';
import Loading from '../../components/common/Loading/Loading';
import Message from '../../components/common/Message/Message';
import MessageSlot from '../../components/common/Toast/MessageSlot';
import StatusText from '../../components/common/StatusText/StatusText';
import { TrashIcon } from '../../components/common/Icons/Icons';
import { useToast } from '../../context/ToastContext';
import { errorMessage, summerService } from '../../services/summerService';
import { dateTime, daysAndTimes, egp } from '../../utils/summerFormat';
import './studentSummer.css';

const REQUEST_STATUS = {
  AWAITING_ADVISOR: ['pending', 'Request with your advisor'],
  PENDING: ['pending', 'Request with the coordinator'],
  APPROVED: ['active', 'Request approved'],
  REJECTED: ['danger', 'Request declined'],
};

function registrationStatus(r) {
  switch (r.status) {
    case 'Waitlisted': return ['pending', `Waiting list, position ${r.waitlistPosition}`];
    case 'Pending_Payment': return ['pending', `Pay before ${dateTime(r.paymentDeadline)}`];
    case 'Paid': return ['active', r.scheduleFinalized ? 'Paid, schedule finalized' : 'Paid'];
    case 'Refunded': return ['muted', 'Refunded to wallet'];
    case 'Expired': return ['danger', 'Seat released'];
    default: return ['danger', 'Cancelled'];
  }
}

const LIVE = ['Waitlisted', 'Pending_Payment', 'Paid'];

export default function StudentSummerRegistration() {
  const navigate = useNavigate();
  const { showSuccess, showError } = useToast();
  const [overview, setOverview] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [leaving, setLeaving] = useState(null);
  const [viewingSchedule, setViewingSchedule] = useState(null);
  const [requesting, setRequesting] = useState(null);
  const [reason, setReason] = useState('');
  const [dialogError, setDialogError] = useState('');

  const load = useCallback(async () => {
    setLoadError('');
    try {
      setOverview(await summerService.getOverview());
    } catch (err) {
      setLoadError(errorMessage(err, 'Summer courses could not be loaded.'));
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!overview?.registrations) return;
    
    const pending = overview.registrations.find((r) => r.status === 'Pending_Payment');
    if (!pending || !pending.paymentDeadline) return;

    const deadline = new Date(pending.paymentDeadline).getTime();

    const interval = setInterval(() => {
      if (new Date().getTime() >= deadline) {
        clearInterval(interval);
        load(); // Automatically reloads the page data from the server
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [overview?.registrations, load]);

  if (loadError) {
    return (
      <section className="acct-page student-summer">
        <Message variant="error">{loadError}</Message>
        <div><button type="button" className="btn btn--outline" onClick={load}>Try Again</button></div>
      </section>
    );
  }
  if (!overview) return <Loading message="Loading Summer courses..." />;

  const { term, offerings, registrations, requests, onProbation, countedHours } = overview;
  if (!term) {
    return (
      <section className="acct-page student-summer">
        <div className="student-summer__empty">
          <p>No Summer term has been set up yet. You will be notified when registration opens.</p>
          {/* <button type="button" className="btn btn--outline" onClick={() => navigate('/student/notifications')}>View Notifications</button> */}
        </div>
      </section>
    );
  }

  const register = async (offering, waitlist) => {
    setBusyId(offering.id);
    const code = offering.course.courseCode;
    try {
      const { registration, moved = [] } = await summerService.register(offering.id, { waitlist });
      if (waitlist && registration.status === 'Waitlisted') {
        showSuccess(`You are on the waiting list for ${code}. A seat that frees up is held for you and you are notified.`, 'Added to waiting list');
      } else {
        const rearranged = moved.length ? ` Your other course times were rearranged for ${moved.map((m) => m.courseCode).join(', ')}.` : '';
        showSuccess(`Your ${code} seat is held until ${dateTime(registration.paymentDeadline)}. Pay for it on the Payments page.${rearranged}`, 'Seat held');
      }
    } catch (err) {
      showError(errorMessage(err, `${code} could not be registered.`));
    } finally {
      await load();
      setBusyId('');
    }
  };

  const leave = async () => {
    setBusyId(leaving.id);
    setDialogError('');
    try {
      await summerService.withdraw(leaving.id);
      showSuccess(
        leaving.status === 'Waitlisted'
          ? `You left the waiting list for ${leaving.course.courseCode}.`
          : `You gave up your unpaid ${leaving.course.courseCode} seat.`,
        'Done'
      );
      setLeaving(null);
      await load();
    } catch (err) {
      setDialogError(errorMessage(err, 'This could not be completed.'));
    } finally {
      setBusyId('');
    }
  };

  const sendRequest = async () => {
    setBusyId(requesting.id);
    setDialogError('');
    try {
      await summerService.requestCourse(requesting.id, reason.trim());
      showSuccess(`Your request to add ${requesting.course.courseCode} was sent to your advisor.`, 'Request sent');
      setRequesting(null);
      await load();
    } catch (err) {
      setDialogError(errorMessage(err, 'The request could not be sent.'));
    } finally {
      setBusyId('');
    }
  };

  const openLeave = (registration) => { setDialogError(''); setLeaving(registration); };
  const openRequest = (offering) => { setDialogError(''); setReason(''); setRequesting(offering); };

  // The live registrations, and the latest closed one of a course the student no longer holds.
  const mine = registrations.filter((r) => LIVE.includes(r.status)
    || !registrations.some((other) => other !== r && String(other.offeringId) === String(r.offeringId) && LIVE.includes(other.status)));

  const registrationColumns = [
    {
      key: 'course',
      title: 'Course',
      render: (course) => (
        <span className="student-summer__course">
          <strong>{course?.courseCode}</strong>
          <span className="student-summer__cell-meta">{course?.courseName}</span>
        </span>
      ),
    },
        {
      key: 'slots',
      title: 'Schedule',
      render: (slots, r) => {
        if (!LIVE.includes(r.status) || r.status === 'Waitlisted') return '—';
        return (
          <button 
            type="button" 
            className="btn btn--sm" 
            style={{
              border: '1px solid #6d5e0f', // The olive/gold border
              background: '#ffffff',      // White background
              color: '#6d5e0f',           // Gold text
              fontWeight: '600',
              borderRadius: '6px',
              padding: '6px 12px',
              cursor: 'pointer'
            }}
            onClick={() => setViewingSchedule(r)}
          >
            View Schedule
          </button>
        );
      },
    },
    { key: 'amount', title: 'Price', nowrap: true, render: (value, r) => `${egp(value)}${r.isRepeated ? '' : ''}` },
    {
      key: 'status',
      title: 'Status',
      render: (_, r) => {
        const [tone, label] = registrationStatus(r);
        return (
          <>
            <StatusText tone={tone}>{label}</StatusText>
            {!LIVE.includes(r.status) && r.closeReason && <span className="student-summer__cell-meta">{r.closeReason}</span>}
          </>
        );
      },
    },
    {
      key: 'actions',
      title: 'Actions',
      nowrap: true,
      render: (_, r) => {
        if (!['Waitlisted', 'Pending_Payment'].includes(r.status)) return '—';
        const label = r.status === 'Waitlisted' ? 'Leave waiting list' : 'Give up seat';
        return (
          <div className="student-summer__actions">
            <button
              type="button"
              className="icon-btn is-danger"
              title={label}
              aria-label={`${label}: ${r.course?.courseCode}`}
              disabled={busyId === r.id}
              onClick={() => openLeave(r)}
            >
              <TrashIcon />
            </button>
            {/* {r.status === 'Pending_Payment' && (
              <button type="button" className="btn btn--primary btn--sm" onClick={() => navigate('/student/transactions')}>Pay</button>
            )} */}
          </div>
        );
      },
    },
  ];

  const offeringColumns = [
    {
      key: 'course',
      title: 'Course',
      render: (course, offering) => {
        const declined = requests.find((r) => String(r.offeringId) === String(offering.id) && r.status === 'REJECTED');
        return (
          <span className="student-summer__course">
            <strong>{course.courseCode}</strong>
            <span className="student-summer__cell-meta">{course.courseName}</span>
            {offering.message && <span className="student-summer__cell-meta">{offering.message}</span>}
            {!offering.requestStatus && declined?.response && (
              <span className="student-summer__cell-meta">Request declined: {declined.response}</span>
            )}
          </span>
        );
      },
    },
    { key: 'creditHours', title: 'Credit Hours', nowrap: true, render: (_, o) => o.course.creditHours },
    { key: 'amount', title: 'Price', nowrap: true, render: (value, o) => `${egp(value)}${o.isRepeated ? '' : ''}` },
    { key: 'seatsLeft', title: 'Seats Left', nowrap: true },
    {
      key: 'actions',
      title: 'Actions',
      nowrap: true,
      render: (_, offering) => {
        const busy = busyId === offering.id;
        const [tone, label] = REQUEST_STATUS[offering.requestStatus] || [];
        const status = label ? <StatusText tone={tone}>{label}</StatusText> : null;
        // if (offering.state === 'REGISTERED') return <StatusText tone="active">Registered</StatusText>;
                if (offering.state === 'REGISTERED') {
          // Check if the registration is pending payment
          const reg = registrations.find((r) => String(r.offeringId) === String(offering.id));
          if (reg?.status === 'Pending_Payment') {
            return <StatusText tone="pending">Awaiting Payment</StatusText>;
          }
          return <StatusText tone="active">Registered</StatusText>;
        }
        if (offering.state === 'WAITLISTED') return <StatusText tone="pending">On waiting list</StatusText>;
        if (offering.state === 'CLOSED') return <StatusText tone="muted">Registration closed</StatusText>;
        if (offering.state === 'CLASH') return <StatusText tone="danger">Time clash</StatusText>;
        if (offering.state === 'OVER_LIMIT') {
          if (status && offering.requestStatus !== 'APPROVED') return status;
          if (onProbation) return <StatusText tone="muted">Over your limit</StatusText>;
                    return (
            <button 
              type="button" 
              className="btn btn--sm" 
              style={{
                border: '1px solid #6d5e0f', // The olive/gold border
                background: '#ffffff',      // White background
                color: '#6d5e0f',           // Gold text
                fontWeight: '600',
                borderRadius: '6px',
                padding: '6px 12px',
                cursor: busy ? 'not-allowed' : 'pointer',
                opacity: busy ? 0.6 : 1
              }}
              disabled={busy} 
              onClick={() => openRequest(offering)}
            >
              Request Course
            </button>
          );
        }
        // return (
        //   <div className="student-summer__actions">
        //     <button
        //       type="button"
        //       className={`btn btn--sm ${offering.state === 'FULL' ? 'btn--outline' : 'btn--primary'}`}
        //       disabled={busy}
        //       onClick={() => register(offering, offering.state === 'FULL')}
        //     >
        //       {offering.state === 'FULL' ? 'Join Waiting List' : 'Register'}
        //     </button>
        //     {status}
        //   </div>
        // );
                return (
          <div className="student-summer__actions">
            <button
              type="button"
              className="btn btn--sm"
              style={{
                border: '1px solid #6d5e0f', // The olive/gold border
                background: '#ffffff',      // White background
                color: '#6d5e0f',           // Gold text
                fontWeight: '600',
                borderRadius: '6px',
                padding: '6px 12px',
                cursor: busy ? 'not-allowed' : 'pointer',
                opacity: busy ? 0.6 : 1
              }}
              disabled={busy}
              onClick={() => register(offering, offering.state === 'FULL')}
            >
              {offering.state === 'FULL' ? 'Join Waiting List' : 'Register'}
            </button>
            {status}
          </div>
        );
      },
    },
  ];

  return (
    <section className="acct-page student-summer">
      <DeadlineNotice>
        {term.registrationClosed
          ? `${term.name} registration closed ${dateTime(term.registrationDeadline)}.`
          : `${term.name} registration closes ${dateTime(term.registrationDeadline)}. A seat is held for ${term.seatHoldMinutes} minutes until you pay.`}
      </DeadlineNotice>
      <MessageSlot inline />

      {mine.length > 0 && (
        <div className="student-summer__section">
          <h2 className="student-summer__title">Your Summer Courses</h2>
          <p className="student-summer__note">
            {countedHours} of {term.maxSummerCreditHours} credit hours used.
            {onProbation ? ' Students on academic probation cannot request courses above the limit.' : ''}
          </p>
          <Table columns={registrationColumns} data={mine} keyField="id" />
        </div>
      )}

      <div className="student-summer__section">
        <h2 className="student-summer__title">Open Courses</h2>
        {offerings.length === 0 ? (
          <div className="student-summer__empty">
            <p>No {term.name} course is open to you yet. You will be notified when courses are published.</p>
            {/* <button type="button" className="btn btn--outline" onClick={() => navigate('/student/notifications')}>View Notifications</button> */}
          </div>
        ) : (
          <>
            <p className="student-summer__note">You choose courses; the system places you in a group that fits your other Summer courses.</p>
            <Table columns={offeringColumns} data={offerings} keyField="id" />
          </>
        )}
      </div>
        {viewingSchedule && (
        <ConfirmDialog
          idPrefix="summer-schedule"
          title={`${viewingSchedule.course?.courseCode} Schedule`}
          confirmLabel="Close"
          onConfirm={() => setViewingSchedule(null)}
          onCancel={() => setViewingSchedule(null)}
        >
          <div className="student-summer__times" style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '16px' }}>
            {daysAndTimes(viewingSchedule.slots).map((line) => (
              <span key={line} className="student-summer__cell-meta" style={{ fontSize: '15px' }}>
                {line}
              </span>
            ))}
          </div>
        </ConfirmDialog>
      )}
      {leaving && (
        <ConfirmDialog
          idPrefix="summer-leave"
          title={leaving.status === 'Waitlisted' ? 'Leave the waiting list?' : 'Give up this seat?'}
          description={leaving.status === 'Waitlisted'
            ? `You lose your place in the ${leaving.course?.courseCode} waiting list.`
            : `Your unpaid ${leaving.course?.courseCode} seat is released and may go to another student.`}
          tone="danger"
          confirmLabel={leaving.status === 'Waitlisted' ? 'Leave' : 'Give Up Seat'}
          busy={busyId === leaving.id}
          error={dialogError}
          onCancel={() => setLeaving(null)}
          onConfirm={leave}
        />
      )}

      {requesting && (
        <ConfirmDialog
          idPrefix="summer-request"
          title={`Request to add ${requesting.course.courseCode}?`}
          description="This course takes you above your Summer credit-hour limit. Your advisor reviews the request first, then the coordinator. No seat is held and nothing is charged now."
          confirmLabel="Send Request"
          busy={busyId === requesting.id}
          error={dialogError}
          onCancel={() => setRequesting(null)}
          onConfirm={sendRequest}
        >
          <label className="student-summer__field" htmlFor="summer-request-reason">
            <span>Reason (optional)</span>
            <textarea
              id="summer-request-reason"
              placeholder="e.g. I need this course to graduate on time."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
        </ConfirmDialog>
      )}
    </section>
  );
}
