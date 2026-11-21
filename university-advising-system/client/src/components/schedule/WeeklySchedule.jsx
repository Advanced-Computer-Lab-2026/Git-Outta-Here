import React, { useEffect, useMemo, useState } from 'react';
import { formatRoom } from '../../utils/formatUtils';
import { useParams } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { scheduleService } from '../../services/scheduleService';
import { useToast } from '../../context/ToastContext';
import Table from '../common/Table/Table';
import SlotChangeStatus from '../common/SlotChangeRequests/SlotChangeStatus';
import SlotRequestDetailsModal from '../common/SlotChangeRequests/SlotRequestDetailsModal';
import '../../pages/administrator/adminStudents.css';
import '../common/ProfileView/AccountProfileView.css';
import './adminSchedule.css';

import './WeeklySchedule.css';
const DAYS = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];
const SLOTS = [
  { start: '08:15', end: '09:45' },
  { start: '10:00', end: '11:30' },
  { start: '11:45', end: '13:15' },
  { start: '13:45', end: '15:15' },
  { start: '15:45', end: '17:15' },
];

const UI = {
  ink: '#171717',
  muted: '#737373',
  border: '#e8e6e0',
  canvas: '#f7f7f4',
  yellow: '#f4e7a1',
  yellowDark: '#7b6823',
  font: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
};

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}



/**
 * accountLook: use the student's own page look (no titles, card with the term heading) for a staff page too.
 * cardAction: content shown at the card's top right, where the student's download icon sits (for example
 *   the schedule builder's Reopen button on a processed schedule).
 */
export default function WeeklySchedule({ adminView = false, studentId: studentIdOverride, embedded = false, accountLook = false, cardAction = null }) {
  const auth = useAuth() || {};
  const user = auth.user || {};
  const params = useParams();
  const studentId = studentIdOverride || params?.studentId || user?.studentId;

  const [schedule, setSchedule] = useState(null);
  const [mySlots, setMySlots] = useState([]);
  const [slotToChange, setSlotToChange] = useState(null);
  const [preferenceNote, setPreferenceNote] = useState('');
  const [slotToWithdraw, setSlotToWithdraw] = useState(null);
  const [selectedDetailRequest, setSelectedDetailRequest] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [deadlinePassed, setDeadlinePassed] = useState(false);
  const { showToast } = useToast();
  const isStudent = user?.role === 'student';

  useEffect(() => {
    setLoading(true);
    setError('');
    setSchedule(null);

    if (!studentId) {
      setLoading(false);
      return;
    }

    scheduleService
      .getWeeklySchedule(studentId)
      .then((r) => {
        const data = r.data || r;
        setSchedule(data);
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

  const handlePrint = () => window.print();

  const slotFor = (day, rowStart, rowEnd) =>
    (schedule?.slots || []).find((s) => s.day === day && s.startTime === rowStart && s.endTime === rowEnd);

  const dayHasSlots = useMemo(() => {
    const map = {};
    DAYS.forEach((day) => {
      map[day] = SLOTS.some((row) =>
        (schedule?.slots || []).some((s) => s.day === day && s.startTime === row.start && s.endTime === row.end)
      );
    });
    return map;
  }, [schedule]);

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

  const slotRequestColumns = [
    {
      key: 'courseName',
      title: 'Course Name',
      minWidth: 160,
      render: (val, row) => {
        const name =
          row.courseName ||
          courseNameMap.get((row.courseCode || '').replace(/\s+/g, '').toUpperCase()) ||
          row.courseCode;
        const showSub = name && row.courseCode && name !== row.courseCode;
        return (
          <div className="weekly-schedule__div-1">
            <span className="weekly-schedule__span-1">{name}</span>
            {showSub && (
              <span className="weekly-schedule__span-2">
                {row.courseCode}
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'componentType',
      title: 'Component',
      minWidth: 120,
      render: (val) => (
        <span className="weekly-schedule__span-3">
          {val || '—'}
        </span>
      ),
    },
    {
      key: 'status',
      title: 'Status',
      minWidth: 130,
      render: (val) => <SlotChangeStatus status={val}/>,
    },
    {
      key: 'createdAt',
      title: 'Date',
      minWidth: 130,
      render: (val, row) => (
        <span className="weekly-schedule__span-4">
          {formatDate(val || row.submittedAt)}
        </span>
      ),
    },
    {
      key: 'actions',
      title: 'Action',
      minWidth: 120,
      render: (_, req) =>
        req.status === 'Pending' ? (
          <button
            type="button"
            className="coordinator-advisor__action coordinator-advisor__action--remove"
            onClick={(e) => {
              e.stopPropagation();
              setSlotToWithdraw(req);
            }}
          >
            Withdraw
          </button>
        ) : (
          <span className="weekly-schedule__span-5">—</span>
        ),
    },
  ];

  if (loading) {
    return <div className="admin-schedule__state">{embedded ? 'Loading…' : 'Loading schedule…'}</div>;
  }
  if (error) return <div className="admin-schedule__state is-error">{error}</div>;
  if (!schedule) return <div className="admin-schedule__state">No schedule found.</div>;

  const subtitle = `${schedule.studyGroup ? `Group ${schedule.studyGroup} · ` : ''}Term: ${schedule.term || '—'}`;
  const showDownload = isStudent && schedule.scheduleStatus === 'Processed';
  // The student's own page uses the account-page look: no titles, download as an icon in the card.
  const studentView = (isStudent || accountLook) && !embedded;
  const studentTitle = `${schedule.studyGroup ? `Group ${schedule.studyGroup} · ` : ''}${schedule.term || '—'}`;

  const scheduleCard = (
    <section className={`admin-schedule__calendar-card weekly-schedule-print-target${studentView ? ' acct-schedule__card' : ''}`}>
      {studentView && cardAction && (
        <div className="weekly-schedule__card-tools no-print">{cardAction}</div>
      )}
      {studentView && !cardAction && showDownload && (
        <div className="weekly-schedule__card-tools no-print">
          <button
            type="button"
            className="icon-btn"
            onClick={handlePrint}
            title="Download as PDF"
            aria-label="Download schedule as PDF"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3v12"/>
              <path d="M7 11l5 5 5-5"/>
              <path d="M5 21h14"/>
            </svg>
          </button>
        </div>
      )}
      {studentView && (
        <h3 className="admin-schedule__calendar-title weekly-schedule__h3-1">
          {studentTitle}
        </h3>
      )}
      {!embedded && !studentView && (
        <>
          <h3 className="admin-schedule__calendar-title">Weekly Calendar</h3>
          <p className="admin-schedule__subtitle weekly-schedule__p-1">{subtitle}</p>
        </>
      )}
      <div className="admin-schedule__table-scroll">
        <table className="admin-schedule__table" aria-label="Weekly schedule">
          <thead>
            <tr>
              <th scope="col" className="admin-schedule__day-heading">Day \ Slot</th>
              {SLOTS.map((row, idx) => (
                <th key={idx} scope="col">
                  {row.start} – {row.end}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DAYS.map((day) => {
              const hasSlots = dayHasSlots[day];
              return (
                <tr key={day}>
                  <th scope="row" className="admin-schedule__day">{day}</th>
                  {!hasSlots ? (
                    <td className="is-day-off" colSpan={SLOTS.length}>
                      <span className="admin-schedule__day-off-label">Free</span>
                    </td>
                  ) : (
                    SLOTS.map((row, idx) => {
                      const slot = slotFor(day, row.start, row.end);
                      return (
                        <td key={idx} className={slot ? 'is-booked' : undefined}>
                          {slot && (
                            <div className="admin-schedule__slot">
                              <strong>{slot.courseCode}</strong>
                              <span>{slot.componentType}</span>
                              <span>{formatRoom(slot.room)}</span>
                              {isStudent &&
                                user?.studentType === 'ADVISING' &&
                                schedule?.scheduleStatus === 'Ready for Student Review' &&
                                !deadlinePassed && (
                                  <button
                                    type="button"
                                    className="no-print coordinator-advisor__action coordinator-advisor__action--remove weekly-schedule__request-change-btn weekly-schedule__button-1"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSlotToChange(slot);
                                      setPreferenceNote('');
                                    }}
                                    
                                  >
                                    Request Change
                                  </button>
                                )}
                            </div>
                          )}
                        </td>
                      );
                    })
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );

  return (
    <div className={`admin-schedule weekly-schedule-page weekly-schedule__root${embedded ? ' is-embedded' : ''}${studentView ? ' acct-page acct-schedule' : ''}`} >
      {!embedded && !studentView && (
        <header className="admin-schedule__heading weekly-schedule-header no-print weekly-schedule__header-1">
          <div className="weekly-schedule-header__copy weekly-schedule__div-2">
            <p className="admin-schedule__eyebrow">{adminView ? 'Student Schedule' : 'Academic'}</p>
            <h1 className="admin-schedule__title">My Weekly Schedule</h1>
          </div>
        </header>
      )}

      {schedule.scheduleStatus === 'Draft' && (
        <div className="no-print weekly-schedule__div-3" style={{ '--background': UI.canvas, '--border': `1px solid ${UI.border}` }}>
          <div className="weekly-schedule__div-4" style={{ '--color': UI.yellowDark }}>Draft Mode</div>
          <div className="weekly-schedule__div-5" style={{ '--color': UI.muted }}>This schedule is not visible to the student yet.</div>
        </div>
      )}

      {schedule.scheduleStatus === 'Ready for Student Review' && (
        <div className="no-print weekly-schedule__div-6" style={{ '--border': `1px solid ${UI.border}` }}>
          <div className="weekly-schedule__div-7">
            {isStudent
              ? 'Review your assigned courses and timetable slots below. You may request slot changes or accept the schedule so your advisor can process it.'
              : 'Awaiting student review and acceptance before processing.'}
          </div>
          {isStudent && user?.studentType === 'ADVISING' && (
            <button
              type="button"
              onClick={async () => {
                const hasPending = mySlots.some((r) => r.status === 'Pending');
                if (hasPending) return showToast('error', 'Please wait for pending slot-change requests before accepting.');
                try {
                  const res = await scheduleService.acceptAdvisingSchedule(studentId);
                  setSchedule(res?.data?.schedule || res?.schedule || { ...schedule, scheduleStatus: 'Ready to Process' });
                  showToast('success', 'Schedule accepted!');
                } catch (err) {
                  showToast('error', err.response?.data?.message || 'Could not accept schedule.');
                }
              }}
              className="weekly-schedule__button-3"
            >
              ✓ Accept Schedule
            </button>
          )}
        </div>
      )}

      {scheduleCard}

      {isStudent && (user?.studentType === 'ADVISING' || mySlots.length > 0) && (
        <div className="admin-students no-print weekly-schedule__div-8">
          <header className="admin-students__heading">
            <p>Petitions</p>
            <div className="weekly-schedule__div-9">
              <h2>My Slot Change Requests</h2>
              {mySlots.length > 0 && (
                <span className="weekly-schedule__span-6">
                  · {mySlots.length} {mySlots.length === 1 ? 'Request' : 'Requests'}
                </span>
              )}
            </div>
          </header>
          <Table
            columns={slotRequestColumns}
            data={mySlots}
            keyField="_id"
            className="data-table--card"
            onRowClick={(row) =>
              setSelectedDetailRequest({
                ...row,
                courseName:
                  row.courseName ||
                  courseNameMap.get((row.courseCode || '').replace(/\s+/g, '').toUpperCase()) ||
                  row.courseCode,
              })
            }
            emptyMessage="No slot change requests submitted yet."
          />
        </div>
      )}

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
                    window.location.reload();
                  } catch (err) {
                    showToast('error', err.response?.data?.message || 'Error submitting request');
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

      {slotToWithdraw && (
        <div className="weekly-schedule__div-10">
          <div className="weekly-schedule__div-14" style={{ '--border': `1px solid ${UI.border}`, '--font-family': UI.font }}>
            <h3 className="weekly-schedule__h3-2">Withdraw Request</h3>
            <p className="weekly-schedule__p-4">
              Are you sure you want to withdraw your request for <strong>{slotToWithdraw.courseCode} ({slotToWithdraw.componentType})</strong>? This action cannot be undone.
            </p>
            <div className="weekly-schedule__div-15">
              <button type="button" onClick={() => setSlotToWithdraw(null)} className="weekly-schedule__button-4">Cancel</button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await scheduleService.withdrawSlotRequest(slotToWithdraw._id);
                    setSlotToWithdraw(null);
                    window.location.reload();
                  } catch (err) {
                    showToast('error', err.response?.data?.message || 'Error withdrawing request');
                  }
                }}
                className="weekly-schedule__button-2" style={{ '--font-family': UI.font }}
              >
                Confirm Withdraw
              </button>
            </div>
          </div>
        </div>
      )}

      <SlotRequestDetailsModal
        isOpen={Boolean(selectedDetailRequest)}
        onClose={() => setSelectedDetailRequest(null)}
        request={selectedDetailRequest}
        onWithdraw={(req) => {
          setSelectedDetailRequest(null);
          setSlotToWithdraw(req);
        }}
      />
    </div>
  );
}
