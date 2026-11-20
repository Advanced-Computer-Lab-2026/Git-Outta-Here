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

const buttonPrimary = {
  background: UI.yellow,
  color: UI.ink,
  border: '1px solid #e5ce63',
  padding: '10px 20px',
  borderRadius: 10,
  fontWeight: 650,
  cursor: 'pointer',
  fontSize: 14,
  fontFamily: UI.font,
};

const buttonGhost = {
  background: '#fff',
  color: '#393939',
  border: '1px solid #e1dfd8',
  padding: '10px 20px',
  borderRadius: 10,
  fontWeight: 600,
  cursor: 'pointer',
  fontSize: 14,
  fontFamily: UI.font,
};
const buttonSecondary = {
  background: '#fff',
  color: UI.ink,
  border: '1px solid #d4d4d4',
  padding: '6px 14px',
  borderRadius: 8,
  fontWeight: 600,
  cursor: 'pointer',
  fontSize: 12,
  fontFamily: UI.font,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  transition: 'all 0.15s ease',
};
const buttonDangerPill = {
  background: '#FEE2E2',
  color: '#991B1B',
  border: '1px solid #FECACA',
  padding: '6px 14px',
  borderRadius: 8,
  fontWeight: 650,
  cursor: 'pointer',
  fontSize: 12,
  fontFamily: UI.font,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  transition: 'all 0.15s ease',
};

export default function WeeklySchedule({ adminView = false, studentId: studentIdOverride, embedded = false }) {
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
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontWeight: 650, color: '#171717' }}>{name}</span>
            {showSub && (
              <span style={{ fontSize: '11.5px', color: '#737373', fontWeight: 500 }}>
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
        <span style={{ textTransform: 'capitalize', color: '#171717', fontWeight: 500 }}>
          {val || '—'}
        </span>
      ),
    },
    {
      key: 'status',
      title: 'Status',
      minWidth: 130,
      render: (val) => <SlotChangeStatus status={val} />,
    },
    {
      key: 'createdAt',
      title: 'Date',
      minWidth: 130,
      render: (val, row) => (
        <span style={{ color: '#525252', fontWeight: 500 }}>
          {formatDate(val || row.submittedAt)}
        </span>
      ),
    },
    {
      key: 'actions',
      title: 'Action',
      minWidth: 120,
      align: 'right',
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
          <span style={{ color: '#a3a3a3' }}>—</span>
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
  const studentView = isStudent && !embedded;
  const studentTitle = `${schedule.studyGroup ? `Group ${schedule.studyGroup} · ` : ''}${schedule.term || '—'}`;

  const scheduleCard = (
    <section className={`admin-schedule__calendar-card weekly-schedule-print-target${studentView ? ' acct-schedule__card' : ''}`}>
      {studentView && showDownload && (
        <div className="weekly-schedule__card-tools no-print">
          <button
            type="button"
            className="weekly-schedule__icon-btn"
            onClick={handlePrint}
            title="Download as PDF"
            aria-label="Download schedule as PDF"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3v12" />
              <path d="M7 11l5 5 5-5" />
              <path d="M5 21h14" />
            </svg>
          </button>
        </div>
      )}
      {studentView && (
        <h3 className="admin-schedule__calendar-title" style={{ fontWeight: 700 }}>
          {studentTitle}
        </h3>
      )}
      {!embedded && !studentView && (
        <>
          <h3 className="admin-schedule__calendar-title">Weekly Calendar</h3>
          <p className="admin-schedule__subtitle" style={{ margin: '-12px 0 20px' }}>{subtitle}</p>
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
                                    className="no-print coordinator-advisor__action coordinator-advisor__action--remove weekly-schedule__request-change-btn"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSlotToChange(slot);
                                      setPreferenceNote('');
                                    }}
                                    style={{
                                      marginTop: 8,
                                      alignSelf: 'flex-start',
                                      minHeight: 34,
                                      minWidth: 'auto',
                                      padding: '0 12px',
                                      fontSize: 12,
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
    <div className={`admin-schedule weekly-schedule-page${embedded ? ' is-embedded' : ''}${studentView ? ' acct-page acct-schedule' : ''}`} style={{ fontFamily: UI.font, color: UI.ink, paddingBottom: embedded ? 0 : '2rem' }}>
      {!embedded && !studentView && (
        <header className="admin-schedule__heading weekly-schedule-header no-print" style={{ alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div className="weekly-schedule-header__copy" style={{ width: 'auto', flex: 1, minWidth: 0 }}>
            <p className="admin-schedule__eyebrow">{adminView ? 'Student Schedule' : 'Academic'}</p>
            <h1 className="admin-schedule__title">My Weekly Schedule</h1>
          </div>
        </header>
      )}

      {schedule.scheduleStatus === 'Draft' && (
        <div className="no-print" style={{ padding: '14px 18px', background: UI.canvas, borderRadius: 14, marginBottom: 24, border: `1px solid ${UI.border}`, display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ background: '#fbf5d9', color: UI.yellowDark, padding: '4px 12px', borderRadius: 99, fontSize: 12, fontWeight: 700, border: '1px solid #e5ce63', textTransform: 'uppercase' }}>Draft Mode</div>
          <div style={{ fontSize: 14, color: UI.muted, fontWeight: 500 }}>This schedule is not visible to the student yet.</div>
        </div>
      )}

      {schedule.scheduleStatus === 'Ready for Student Review' && (
        <div className="no-print" style={{ padding: '12px 18px', background: '#FFFFFF', borderRadius: 14, marginBottom: 14, boxShadow: '0 8px 28px rgba(24, 24, 24, 0.045)', border: `1px solid ${UI.border}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
          <div style={{ flex: 1, fontSize: 15, color: '#000000', fontWeight: 600 }}>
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
              style={{ ...buttonPrimary, background: '#171717', color: '#fff', border: 'none', whiteSpace: 'nowrap', padding: '9px 18px' }}
            >
              ✓ Accept Schedule
            </button>
          )}
        </div>
      )}

      {scheduleCard}

      {isStudent && (user?.studentType === 'ADVISING' || mySlots.length > 0) && (
        <div className="admin-students no-print" style={{ marginTop: '2.5rem', paddingBottom: '1rem' }}>
          <header className="admin-students__heading">
            <p>Petitions</p>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px', flexWrap: 'wrap' }}>
              <h2>My Slot Change Requests</h2>
              {mySlots.length > 0 && (
                <span style={{ color: '#737373', fontSize: '16px', fontWeight: 600 }}>
                  · {mySlots.length} {mySlots.length === 1 ? 'Request' : 'Requests'}
                </span>
              )}
            </div>
          </header>
          <Table
            columns={slotRequestColumns}
            data={mySlots}
            keyField="_id"
            className="admin-students__table"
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
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(23,23,23,0.48)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1200, padding: 20 }}>
          <div style={{ background: '#fff', padding: 32, borderRadius: 20, width: 450, maxWidth: '100%', boxShadow: '0 24px 70px rgba(0, 0, 0, 0.2)', border: `1px solid ${UI.border}`, fontFamily: UI.font }}>
            <h3 style={{ marginTop: 0, fontSize: 22, fontWeight: 650 }}>Request a Slot Change</h3>
            <div style={{ background: UI.canvas, padding: 16, borderRadius: 12, marginBottom: 20, border: `1px solid ${UI.border}` }}>
              <p style={{ margin: 0, fontWeight: 650 }}>{slotToChange.courseCode}</p>
              <p style={{ margin: '4px 0 0', color: UI.muted, fontSize: 14, textTransform: 'capitalize' }}>
                {slotToChange.componentType} — Group {slotToChange.groupNumber}
              </p>
            </div>
            <label style={{ fontSize: 14, fontWeight: 650, display: 'block', marginBottom: 8 }}>
              Preference Note <span style={{ color: UI.muted, fontWeight: 'normal' }}>(Optional)</span>
            </label>
            <textarea
              value={preferenceNote}
              onChange={(e) => setPreferenceNote(e.target.value)}
              placeholder="e.g., Prefer First Slot or a different day..."
              style={{ width: '100%', height: 80, padding: 12, border: `1px solid ${UI.border}`, borderRadius: 12, fontSize: 14, fontFamily: UI.font, resize: 'none', background: '#fff' }}
            />
            <div style={{ display: 'flex', gap: 12, marginTop: 24 }}>
              <button type="button" onClick={() => setSlotToChange(null)} style={{ ...buttonGhost, flex: 1, padding: '12px 0' }}>Cancel</button>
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
                style={{ ...buttonPrimary, flex: 1, padding: '12px 0' }}
              >
                Submit Request
              </button>
            </div>
          </div>
        </div>
      )}

      {slotToWithdraw && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(23,23,23,0.48)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1200, padding: 20 }}>
          <div style={{ background: '#fff', padding: 32, borderRadius: 20, width: 400, maxWidth: '100%', boxShadow: '0 24px 70px rgba(0, 0, 0, 0.2)', border: `1px solid ${UI.border}`, fontFamily: UI.font }}>
            <h3 style={{ marginTop: 0, fontSize: 22, fontWeight: 650 }}>Withdraw Request</h3>
            <p style={{ color: '#62615c', fontSize: 14, marginBottom: 24, lineHeight: 1.6 }}>
              Are you sure you want to withdraw your request for <strong>{slotToWithdraw.courseCode} ({slotToWithdraw.componentType})</strong>? This action cannot be undone.
            </p>
            <div style={{ display: 'flex', gap: 12 }}>
              <button type="button" onClick={() => setSlotToWithdraw(null)} style={{ ...buttonGhost, flex: 1, padding: '12px 0' }}>Cancel</button>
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
                style={{ flex: 1, padding: '12px 0', background: '#991B1B', color: '#fff', border: 'none', borderRadius: 10, fontWeight: 650, cursor: 'pointer', fontFamily: UI.font }}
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
