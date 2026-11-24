import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { scheduleService } from '../../services/scheduleService';
import { useToast } from '../../context/ToastContext';
import { profileService } from '../../services/profileService';
import { HistoryIcon, PendingIcon } from '../common/Icons/Icons';
import '../../pages/administrator/adminStudents.css';
import '../common/ProfileView/AccountProfileView.css';
import './adminSchedule.css';

import './WeeklySchedule.css';
import ScheduleGrid, { scheduleCardTitle } from './ScheduleGrid';
import DownloadScheduleButton from './DownloadScheduleButton';
import Message from '../common/Message/Message';

const UI = {
  ink: '#171717',
  muted: '#737373',
  border: '#e8e6e0',
  canvas: '#f7f7f4',
  yellow: '#f4e7a1',
  yellowDark: '#7b6823',
  font: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
};

/**
 * accountLook: use the student's own page look (no titles, card with the term heading) for a staff page too.
 * cardAction: content shown at the card's top right, where the student's download icon sits (for example
 *   the schedule builder's Reopen button on a processed schedule).
 */
export default function WeeklySchedule({ adminView = false, studentId: studentIdOverride, embedded = false, accountLook = false, cardAction = null }) {
  const auth = useAuth() || {};
  const user = auth.user || {};
  const params = useParams();
  const navigate = useNavigate();
  const studentId = studentIdOverride || params?.studentId || user?.studentId;

  const [schedule, setSchedule] = useState(null);
  const [mySlots, setMySlots] = useState([]);
  const [slotToChange, setSlotToChange] = useState(null);
  const [preferenceNote, setPreferenceNote] = useState('');
  const [workflowStatus, setWorkflowStatus] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [deadlinePassed, setDeadlinePassed] = useState(false);
  const { showToast } = useToast();
  const isStudent = user?.role === 'student';

  // Loads the schedule (and, for a student, their slot change requests). A refresh after a request keeps the card on
  // screen; the first load shows the loading state.
  const fetchAll = useCallback((initial) => {
    if (initial) {
      setLoading(true);
      setError('');
      setSchedule(null);
    }
    if (!studentId) {
      setLoading(false);
      return;
    }
    scheduleService
      .getWeeklySchedule(studentId)
      .then((r) => {
        const data = r.data || r;
        setSchedule(data);
        setError('');
        if (data.advisingDeadline) {
          setDeadlinePassed(new Date() > new Date(data.advisingDeadline));
        }
      })
      .catch((e) => {
        setError(e.response?.data?.message || e.message);
      })
      .finally(() => setLoading(false));

    if (isStudent) {
      scheduleService.getMySlotRequests().then((r) => setMySlots(r.data || r)).catch(console.error);
    }
  }, [studentId, isStudent]);

  useEffect(() => {
    fetchAll(true);
  }, [fetchAll]);

  // The student's own status tells a reopened schedule from one that was never ready: both are drafts to the student.
  useEffect(() => {
    if (!error || !isStudent) return;
    profileService.getMyProfile().then((env) => setWorkflowStatus(env?.data?.user?.scheduleStatus || '')).catch(() => {});
  }, [error, isStudent]);

  const courseNameMap = useMemo(() => {
    const map = new Map();
    (schedule?.courses || []).forEach((c) => {
      if (c.courseCode && c.courseName) {
        map.set(c.courseCode.replace(/\s+/g, '').toUpperCase(), c.courseName);
      }
    });
    (schedule?.slots || []).forEach((s) => {
      if (s.courseCode && s.courseName) {
        map.set(s.courseCode.replace(/\s+/g, '').toUpperCase(), s.courseName);
      }
    });
    return map;
  }, [schedule]);

  if (loading) {
    return <div className="admin-schedule__state">{embedded ? 'Loading…' : 'Loading schedule…'}</div>;
  }
  if (error) {
    // Administrator, advising student: the advisor has worked on the draft but has not saved it yet.
    if (/no saved draft/i.test(error)) {
      return (
        <Message variant="error" title="No saved draft yet">
          The advisor has not saved a draft for this student yet. It appears here once they click Save draft,
          mark it ready for review or process it.
        </Message>
      );
    }
    if (/no schedule/i.test(error)) {
      return (
        <Message variant="error" title="No schedule to show yet">
          {adminView
            ? 'This student has no schedule for the current term. A Normal Student gets one when assigned to a group; an Advising Student gets one when an advisor marks the draft ready for review.'
            : user?.studentType === 'ADVISING'
              ? 'Your schedule appears here once your advisor marks your draft ready for review. You will get a notification when that happens.'
              : 'Your schedule appears here once you are assigned to a group. You will get a notification when that happens.'}
        </Message>
      );
    }
    if (/not yet available|not available/i.test(error)) {
      if (adminView || !isStudent) {
        return (
          <Message variant="error" title="Schedule not ready yet">
            The draft is still being prepared. It becomes visible to the student once an advisor marks it ready for review.
          </Message>
        );
      }
      // A schedule that was reopened is a draft again, so it is hidden until it is marked ready for review once more.
      return workflowStatus === 'Reopened' ? (
        <Message variant="error" title="Your schedule is a draft again">
          Your advisor reopened your schedule, so it is a draft again and hidden while it is updated. It appears here once your
          advisor marks it ready for review again, and you will get a notification.
        </Message>
      ) : (
        <Message variant="error" title="Your schedule is still a draft">
          Your advisor is still preparing your schedule. It appears here once they mark it ready for review, and you will get a
          notification.
        </Message>
      );
    }
    return <Message variant="error" title="The schedule could not be loaded">{error}</Message>;
  }
  if (!schedule) return <Message variant="error" title="No schedule found">There is no schedule to show for this student.</Message>;

  const showDownload = isStudent && schedule.scheduleStatus === 'Processed';
  // Every role sees the schedule card the same way: title in the card, tools as icons (the administrator's student details page is the reference).
  const studentView = !embedded;
  const studentTitle = scheduleCardTitle({ status: schedule.scheduleStatus, term: schedule.term, studyGroup: schedule.studyGroup });

  // An advising student accepts a schedule that is ready for their review; the button sits in the card.
  const canAccept = isStudent && user?.studentType === 'ADVISING' && schedule.scheduleStatus === 'Ready for Student Review';
  const acceptSchedule = async () => {
    const hasPending = mySlots.some((r) => r.status === 'Pending');
    if (hasPending) return showToast('error', 'Your advisor has not answered your slot-change requests yet. Accept the schedule once they are decided or withdrawn.', 'Cannot accept yet');
    try {
      const res = await scheduleService.acceptAdvisingSchedule(studentId);
      setSchedule(res?.data?.schedule || res?.schedule || { ...schedule, scheduleStatus: 'Ready to Process' });
      showToast('success', 'Your advisor can now process it.', 'Schedule accepted');
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Your schedule could not be accepted. Try again in a moment.');
    }
    return undefined;
  };

  // An advising student's slot change requests are on their own page, opened from the card.
  const showHistory = isStudent && user?.studentType === 'ADVISING';
  const historyIcon = showHistory ? (
    <button type="button" className="icon-btn" title="Slot change requests" aria-label="Open my slot change requests" onClick={() => navigate('/student/slot-changes')}>
      <HistoryIcon />
    </button>
  ) : null;

  const scheduleCard = (
    <section className={`admin-schedule__calendar-card weekly-schedule-print-target${studentView ? ' acct-schedule__card' : ''}`}>
      {studentView && cardAction && (
        <div className="weekly-schedule__card-tools no-print">{cardAction}</div>
      )}
      {studentView && !cardAction && (canAccept || (showHistory && !showDownload)) && (
        <div className="weekly-schedule__card-tools no-print">
          {canAccept && (
            <button type="button" onClick={acceptSchedule} className="weekly-schedule__button-3">
              Accept Schedule
            </button>
          )}
          {historyIcon}
        </div>
      )}
      {studentView && !cardAction && showDownload && <DownloadScheduleButton title={studentTitle} slots={schedule.slots || []} courseNames={courseNameMap} extra={historyIcon} />}
      {studentView && (
        <h3 className={`admin-schedule__calendar-title weekly-schedule__h3-1${canAccept && !cardAction ? ' weekly-schedule__title--with-action' : ''}`}>
          {studentTitle}
        </h3>
      )}
      <ScheduleGrid
        slots={schedule.slots || []}
        courseNames={courseNameMap}
        renderExtra={(slot) => {
          // One pending request per course component: the icon is off while the advisor has not answered it.
          const norm = (code) => String(code || '').replace(/\s+/g, '').toUpperCase();
          const hasPendingRequest = mySlots.some((r) => r.status === 'Pending'
            && norm(r.courseCode) === norm(slot.courseCode)
            && String(r.componentType || '').toLowerCase() === String(slot.componentType || '').toLowerCase());
          const canRequest = isStudent && user?.studentType === 'ADVISING' && schedule?.scheduleStatus === 'Ready for Student Review' && !deadlinePassed;
          if (!canRequest) return null;
          // A request waiting for the advisor turns the swap icon into the pending icon; once it is answered (approved, rejected
          // or withdrawn) the swap icon is back, and the slot has changed only when it was approved.
          if (hasPendingRequest) {
            return (
              <span
                className="no-print weekly-schedule__request-change-btn weekly-schedule__request-pending"
                role="img"
                aria-label={`The slot change request for ${slot.courseCode || 'this course'} is waiting for your advisor`}
                title="Waiting for your advisor"
              >
                <PendingIcon />
              </span>
            );
          }
          return (
            <button
              type="button"
              className="no-print icon-btn weekly-schedule__request-change-btn"
              aria-label={`Request a slot change for ${slot.courseCode || 'this course'}`}
              title="Request a slot change"
              onClick={(e) => {
                e.stopPropagation();
                setSlotToChange(slot);
                setPreferenceNote('');
              }}
            >
              {/* The same "swap" icon as the swap pages: two arrows in opposite directions. */}
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M20 8H4" />
                <path d="M8 4L4 8l4 4" />
                <path d="M4 16h16" />
                <path d="M16 12l4 4-4 4" />
              </svg>
            </button>
          );
        }}
      />
    </section>
  );

  return (
    <div className={`admin-schedule weekly-schedule-page weekly-schedule__root${embedded ? ' is-embedded' : ''}${studentView ? ' acct-page acct-schedule' : ''}`} >
      {schedule.scheduleStatus === 'Draft' && (
        <div className="no-print weekly-schedule__div-3" style={{ '--background': UI.canvas, '--border': `1px solid ${UI.border}` }}>
          <div className="weekly-schedule__div-4" style={{ '--color': UI.yellowDark }}>Draft Mode</div>
          <div className="weekly-schedule__div-5" style={{ '--color': UI.muted }}>
            This schedule is not visible to the student yet.
          </div>
        </div>
      )}

      {schedule.scheduleStatus === 'Ready for Student Review' && (
        <div className="no-print weekly-schedule__div-6" style={{ '--border': `1px solid ${UI.border}` }}>
          <div className="weekly-schedule__div-7">
            {isStudent
              ? 'Review your assigned courses and timetable slots below. You may request slot changes or accept the schedule so your advisor can process it.'
              : 'Awaiting student review and acceptance before processing.'}
          </div>
        </div>
      )}

      {scheduleCard}

      {slotToChange && (
        <div className="weekly-schedule__div-10">
          <div className="weekly-schedule__div-11" style={{ '--border': `1px solid ${UI.border}`, '--font-family': UI.font }}>
            <h3 className="weekly-schedule__h3-2">Request a Slot Change</h3>
            <div className="weekly-schedule__div-12" style={{ '--background': UI.canvas, '--border': `1px solid ${UI.border}` }}>
              <p className="weekly-schedule__p-2">{slotToChange.courseCode}</p>
              <p className="weekly-schedule__p-3" style={{ '--color': UI.muted }}>
                {slotToChange.componentType} — Group {slotToChange.groupNumber}
              </p>
            </div>
            <label className="weekly-schedule__label-1">
              Preference Note <span className="weekly-schedule__span-7" style={{ '--color': UI.muted }}>(Optional)</span>
            </label>
            <textarea
              value={preferenceNote}
              onChange={(e) => setPreferenceNote(e.target.value)}
              placeholder="e.g., Prefer First Slot or a different day..."
              className="weekly-schedule__textarea-1" style={{ '--border': `1px solid ${UI.border}`, '--font-family': UI.font }}
            />
            <div className="weekly-schedule__div-13">
              <button type="button" onClick={() => setSlotToChange(null)} className="weekly-schedule__button-4">Cancel</button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await scheduleService.submitSlotChange({
                      courseCode: slotToChange.courseCode,
                      componentType: slotToChange.componentType,
                      currentGroup: slotToChange.groupNumber,
                      preferenceNote,
                    });
                    setSlotToChange(null);
                    showToast('success', 'Your advisor will answer it. You can follow it in your slot change requests.', 'Request sent');
                    fetchAll(false);
                  } catch (err) {
                    showToast('error', err.response?.data?.message || 'The slot-change request could not be sent. Try again in a moment.');
                  }
                }}
                className="weekly-schedule__button-5"
              >
                Submit Request
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
