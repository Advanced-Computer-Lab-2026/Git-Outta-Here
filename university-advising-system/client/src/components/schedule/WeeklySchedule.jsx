import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { scheduleService } from '../../services/scheduleService';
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
  paper: '#ffffff',
  canvas: '#f7f7f4',
  yellow: '#f4e7a1',
  yellowStrong: '#e5ce63',
  yellowDark: '#7b6823',
  cardShadow: '0 8px 28px rgba(24, 24, 24, 0.045)',
  modalShadow: '0 24px 70px rgba(0, 0, 0, 0.2)',
  font: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
};

const YELLOW = UI.yellowStrong;
const YELLOW_LIGHT = '#fbf5d9';
const YELLOW_DARK = UI.yellowDark;
const YELLOW_GAP = '#efe3a8';
const BORDER = UI.border;
const CARD_SHADOW = UI.cardShadow;

const buttonPrimary = {
  background: UI.yellow,
  color: UI.ink,
  border: 'none',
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
  border: `1px solid #e1dfd8`,
  padding: '10px 20px',
  borderRadius: 10,
  fontWeight: 600,
  cursor: 'pointer',
  fontSize: 14,
  fontFamily: UI.font,
};

const buttonDangerPill = {
  background: '#FEE2E2',
  color: '#991B1B',
  border: 'none',
  padding: '6px 16px',
  borderRadius: 10,
  fontWeight: 650,
  cursor: 'pointer',
  fontSize: 13,
  fontFamily: UI.font,
};

export default function WeeklySchedule({ adminView = false, studentId: studentIdOverride, embedded = false }) {
  const auth = useAuth() || {}; // Safe guard
  const user = auth.user || {};
  const params = useParams();
  const studentId = studentIdOverride || params?.studentId || user?.studentId;

  const [schedule, setSchedule] = useState(null);
  const [courses, setCourses] = useState([]);
  const [totalCH, setTotalCH] = useState(0);
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [eligibleGroups, setEligibleGroups] = useState([]);
  const [error, setError] = useState('');
  const [errorStatus, setErrorStatus] = useState(null);
  const [loading, setLoading] = useState(true);

  // Req 38-42 State
  const [mySwaps, setMySwaps] = useState([]);
  const [mySlots, setMySlots] = useState([]);
  const [slotToChange, setSlotToChange] = useState(null);
  const [preferenceNote, setPreferenceNote] = useState('');
  const [slotToWithdraw, setSlotToWithdraw] = useState(null);

  // Req 35-37 State
  const [eligibleSwaps, setEligibleSwaps] = useState([]);
    const [toast, setToast] = useState(null);
  const [confirmModal, setConfirmModal] = useState(null);

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };
  const [swapModalOpen, setSwapModalOpen] = useState(false);
  const [selectedDesiredGroup, setSelectedDesiredGroup] = useState('');

  const isStudent = user?.role === 'student';

  useEffect(() => {
    setLoading(true);
    setError('');
    setErrorStatus(null);
    setSchedule(null);

    if (!studentId) {
      setLoading(false);
      return;
    }

    // Safety check for scheduleService
    if (!scheduleService || typeof scheduleService.getWeeklySchedule !== 'function') {
      setError('ScheduleService is missing or invalid.');
      setLoading(false);
      return;
    }

    scheduleService.getWeeklySchedule(studentId)
      .then(r => setSchedule(r.data || r))
      .catch(e => {
        setError(e.response?.data?.message || e.message);
        setErrorStatus(e.response?.status || null);
      })
      .finally(() => setLoading(false));

    if (isStudent) {
      scheduleService.getRegisteredCourses(studentId)
        .then(r => {
          const d = r.data || r;
          setCourses(d.courses || []);
          setTotalCH(d.totalCreditHours || 0);
        })
        .catch(e => console.error(e));

      if (user?.studentType === 'NORMAL') {
        if (scheduleService.getSwapEligibleGroups) {
          scheduleService.getSwapEligibleGroups(studentId)
            .then(r => setEligibleGroups(r.data || r || []))
            .catch(() => setEligibleGroups([]));
        }
        if (scheduleService.getEligibleOpenSwaps) {
          scheduleService.getEligibleOpenSwaps()
            .then(r => setEligibleSwaps(r.data || r))
            .catch(console.error);
        }
      }

      if (scheduleService.getMySwapRequests) {
        scheduleService.getMySwapRequests().then(r => setMySwaps(r.data || r)).catch(console.error);
      }
      if (scheduleService.getMySlotRequests) {
        scheduleService.getMySlotRequests().then(r => setMySlots(r.data || r)).catch(console.error);
      }
    }

  }, [studentId, isStudent, user?.studentType]);

  const loadCourseDetail = async (code) => {
    try {
      const r = await scheduleService.getCourseSlots(studentId, code);
      setSelectedCourse(r.data || r);
    } catch { setSelectedCourse(null); }
  };

  const handlePrint = () => window.print();

  if (loading) {
    return (
      <div style={{ padding: embedded ? '12px 0' : '2rem', fontFamily: UI.font, color: UI.muted, fontSize: 14 }}>
        Loading…
      </div>
    );
  }
  if (embedded && (errorStatus === 404 || error === 'No schedule')) {
    return (
      <div style={{ padding: '12px 0', color: UI.muted, fontFamily: UI.font, fontSize: 14 }}>
        No schedule has been created for this student yet.
      </div>
    );
  }
  if (error) {
    return (
      <div style={{ padding: embedded ? '12px 0' : '2rem', color: '#991B1B', fontFamily: UI.font, fontSize: 14 }}>
        {error}
      </div>
    );
  }
  if (!schedule) {
    return (
      <div style={{ padding: embedded ? '12px 0' : '2rem', color: UI.muted, fontFamily: UI.font, fontSize: 14 }}>
        No schedule found.
      </div>
    );
  }

  const slotFor = (day, rowStart, rowEnd) =>
    (schedule.slots || []).find(s => s.day === day && s.startTime === rowStart && s.endTime === rowEnd);

  const daySpan = (day) => {
    const indices = [];
    SLOTS.forEach((row, idx) => {
      if (slotFor(day, row.start, row.end)) indices.push(idx);
    });
    if (indices.length === 0) return null;
    return { firstIdx: indices[0], lastIdx: indices[indices.length - 1] };
  };

  return (
    <div style={{ fontFamily: UI.font, color: UI.ink, paddingBottom: embedded ? 0 : '2rem' }}>
      
      {/* Page Header */}
      {!embedded ? (
        <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
          <div>
            <p style={{ margin: '0 0 4px', fontSize: 13, fontWeight: 600, color: UI.muted, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              {adminView ? 'Student Schedule' : 'Academic'}
            </p>
            <h1 style={{ margin: 0, fontSize: 'var(--page-title-size, clamp(24px, 2.5vw, 30px))', fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 1.15 }}>
              Weekly Schedule
            </h1>
            <p style={{ margin: '8px 0 0', color: UI.muted, fontSize: 15 }}>
              {schedule.studyGroup ? `Group ${schedule.studyGroup} · ` : ''}Term: {schedule.term}
            </p>
          </div>
          {isStudent && schedule.scheduleStatus === 'Processed' && (
            <button onClick={handlePrint} style={buttonPrimary}>
              🖨️ Print / Save as PDF
            </button>
          )}
        </div>
      ) : (
        <p style={{ margin: '0 0 16px', color: UI.muted, fontSize: 14 }}>
          {schedule.studyGroup ? `Group ${schedule.studyGroup} · ` : ''}Term: {schedule.term}
        </p>
      )}
      {/* ===== Draft Status Banner (Matching UI Style) ===== */}
      {schedule.scheduleStatus === 'Draft' && (
        <div style={{ 
          padding: '14px 18px', 
          background: UI.canvas, 
          color: UI.ink, 
          borderRadius: 14, 
          marginBottom: embedded ? 20 : 24, 
          border: `1px solid ${BORDER}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 16
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ 
              background: YELLOW_LIGHT, 
              color: YELLOW_DARK, 
              padding: '4px 12px', 
              borderRadius: 99, 
              fontSize: 12, 
              fontWeight: 700, 
              border: `1px solid ${UI.yellowStrong}`,
              letterSpacing: '0.04em',
              textTransform: 'uppercase'
            }}>
              Draft Mode
            </div>
            <div style={{ fontSize: 14, color: UI.muted, fontWeight: 500 }}>
              This schedule is not visible to the student yet.
            </div>
          </div>
        </div>
      )}
      {/* ===== Ready for Student Review Banner + Accept Button (Reqs 80, 81) ===== */}
      {schedule.scheduleStatus === 'Ready for Student Review' && (
        <div className="no-print" style={{
          padding: '12px 18px',
          background: '#FFFFFF',
          color: '#000000',
          borderRadius: 14,
          marginBottom: 14,
          boxShadow: CARD_SHADOW,
          border: `1px solid ${BORDER}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
        }}>
          <div style={{ flex: 1, fontSize: 15, color: '#000000', fontWeight: 600, lineHeight: 1.35 }}>
            {isStudent
              ? 'Review your assigned courses and timetable slots below. You may request slot changes or accept the schedule so your advisor can process it.'
              : 'Awaiting student review and acceptance before processing.'}
          </div>
          {isStudent && user?.studentType === 'ADVISING' && (
            <button
              onClick={async () => {
                const hasPendingSlotReq = mySlots.some((r) => r.status === 'Pending');
                if (hasPendingSlotReq) {
                  showToast('error', 'Please wait for your pending slot-change request to be decided (or withdraw it) before accepting.');
                  return;
                }
                try {
                  const res = await scheduleService.acceptAdvisingSchedule(studentId);
                  const updated = res?.data?.schedule || res?.schedule;
                  if (updated) setSchedule(updated);
                  else setSchedule((prev) => (prev ? { ...prev, scheduleStatus: 'Ready to Process' } : prev));
                  showToast('success', 'Schedule accepted! It is now Ready to Process.');
                } catch (err) {
                  showToast('error', err.response?.data?.message || 'Could not accept schedule.');
                }
              }}
              style={{ ...buttonPrimary, background: '#171717', color: '#fff', whiteSpace: 'nowrap', flexShrink: 0, fontSize: 14, padding: '9px 18px' }}
            >
              ✓ Accept Schedule
            </button>
          )}
        </div>
      )}
      {/* ===== Ready to Process Status Banner ===== */}
      {schedule.scheduleStatus === 'Ready to Process' && (
        <div className="no-print" style={{
          padding: '12px 18px',
          background: '#FFFFFF',
          color: '#000000',
          borderRadius: 14,
          marginBottom: 14,
          boxShadow: CARD_SHADOW,
          border: `1px solid ${BORDER}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
        }}>
          <div style={{ flex: 1, fontSize: 15, color: '#000000', fontWeight: 600, lineHeight: 1.35 }}>
            {isStudent
              ? 'You have accepted this schedule. It is now awaiting final processing by your advisor or coordinator.'
              : 'Student has accepted this schedule. It is ready to be processed.'}
          </div>
        </div>
      )}
      {/* Main Calendar Card */}
      <div
        style={
          embedded
            ? { background: 'transparent', borderRadius: 0, boxShadow: 'none', border: 'none', padding: 0, marginBottom: 0 }
            : { background: UI.paper, borderRadius: 20, boxShadow: CARD_SHADOW, border: `1px solid ${BORDER}`, padding: '24px', marginBottom: 24 }
        }
      >
        {!embedded && <h3 style={{ margin: '0 0 16px', fontSize: 18, fontWeight: 650 }}>Weekly Calendar</h3>}
        <div style={embedded ? { overflowX: 'auto', border: `1px solid ${BORDER}`, borderRadius: 12 } : { overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr>
                <th style={{ padding: '12px 16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: 11 }}>
                  Day
                </th>
                {SLOTS.map((row, idx) => (
                  <th key={idx} style={{ padding: '12px 16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, fontSize: 11 }}>
                    {row.start} – {row.end}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {DAYS.map(d => (
                <tr key={d}>
                  <td style={{ padding: '12px 16px', borderBottom: `1px solid ${BORDER}`, fontWeight: 650, color: UI.ink, whiteSpace: 'nowrap', fontSize: 13 }}>
                    {d}
                  </td>
                  {SLOTS.map((row, idx) => {
                    const slot = slotFor(d, row.start, row.end);
                    const span = daySpan(d);
                    let background = '#FFFFFF';
                    let isGap = false;
                    if (slot) {
                      background = YELLOW_LIGHT;
                    } else if (span && idx < span.lastIdx) {
                      background = YELLOW_GAP;
                      isGap = true;
                    }
                    return (
                      <td key={idx} style={{ padding: '12px 16px', borderBottom: `1px solid ${BORDER}`, borderLeft: `1px solid ${BORDER}`, verticalAlign: 'top', minWidth: 120, background, textAlign: isGap ? 'center' : 'left', color: isGap ? '#5C4300' : 'inherit', fontWeight: isGap ? 650 : 'inherit' }}>
                        {slot && (
                          <>
                            <div style={{ fontWeight: 650, fontSize: 13 }}>{slot.courseCode}</div>
                            <div style={{ textTransform: 'capitalize', color: UI.muted, fontSize: 11, marginTop: 2 }}>{slot.componentType}</div>
                            <div style={{ color: UI.muted, fontSize: 11 }}>{slot.room}</div>
                            {isStudent && user?.studentType === 'ADVISING' && schedule?.scheduleStatus === 'Ready for Student Review' && (
                              <button onClick={(e) => { e.stopPropagation(); setSlotToChange(slot); setPreferenceNote(''); }} style={{ marginTop: 6, background: '#FEE2E2', color: '#991B1B', border: 'none', padding: '4px 8px', borderRadius: 6, fontSize: 10, cursor: 'pointer', fontWeight: 650, fontFamily: UI.font }}>
                                Request Change
                              </button>
                            )}
                          </>
                        )}
                        {isGap && <div>Free</div>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ fontSize: 12, color: UI.muted, marginTop: 16 }}>
          Yellow cells = classes · darker yellow = free gap within your day · white = day off
        </div>
      </div>

      {isStudent && (
        <div style={{ background: UI.paper, borderRadius: 20, boxShadow: CARD_SHADOW, border: `1px solid ${BORDER}`, padding: '24px', marginBottom: 24 }}>
          <h3 style={{ margin: '0 0 16px', fontSize: 18, fontWeight: 650 }}>
            Registered Courses <span style={{ color: UI.muted, fontWeight: 500, fontSize: 15 }}>(Total: {totalCH} CH)</span>
          </h3>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
            <thead>
              <tr>
                <th style={{ padding: '12px 16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: 11 }}>Code</th>
                <th style={{ padding: '12px 16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: 11 }}>Course Name</th>
                <th style={{ padding: '12px 16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: 11 }}>Credit Hours</th>
                <th className="no-print" style={{ padding: '12px 16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: 11 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {courses.map(c => (
                <tr key={c.courseCode}>
                  <td style={{ padding: '16px', borderBottom: `1px solid ${BORDER}`, fontWeight: 600 }}>{c.courseCode}</td>
                  <td style={{ padding: '16px', borderBottom: `1px solid ${BORDER}` }}>{c.courseName}</td>
                  <td style={{ padding: '16px', borderBottom: `1px solid ${BORDER}` }}>{c.creditHours}</td>
                  <td className="no-print" style={{ padding: '16px', borderBottom: `1px solid ${BORDER}` }}>
                    <button onClick={() => loadCourseDetail(c.courseCode)} style={{ ...buttonPrimary, padding: '6px 14px', fontSize: 13 }}>
                      View Slots
                    </button>
                  </td>
                </tr>
              ))}
              {courses.length === 0 && (
                <tr><td colSpan="4" style={{ padding: 24, textAlign: 'center', color: UI.muted }}>No registered courses</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ===== Req. 33 — Course slot details ===== */}
      {selectedCourse && (
        <div className="no-print" style={{ background: UI.canvas, borderRadius: 20, border: `1px solid ${BORDER}`, padding: '24px', marginBottom: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 650 }}>{selectedCourse.courseCode} — Assigned Slots</h3>
            <button onClick={() => setSelectedCourse(null)} style={{ background: 'none', border: 'none', color: UI.muted, cursor: 'pointer', fontSize: 14, textDecoration: 'underline', fontFamily: UI.font }}>
              Close
            </button>
          </div>
          <ul style={{ margin: 0, paddingLeft: 20, fontSize: 14 }}>
            {(selectedCourse.slots || []).map((s, i) => (
              <li key={i} style={{ marginBottom: 6 }}>
                <strong style={{ textTransform: 'capitalize' }}>{s.componentType}</strong> — Group {s.groupNumber} — {s.day} {s.startTime}–{s.endTime} — Room {s.room}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ===== Req. 34 — Eligible swap groups ===== */}
      {eligibleGroups.length > 0 && (
        <div style={{ background: UI.paper, borderRadius: 20, boxShadow: CARD_SHADOW, border: `1px solid ${BORDER}`, padding: '24px', marginBottom: 24 }}>
          <h3 style={{ margin: '0 0 16px', fontSize: 18, fontWeight: 650 }}>Eligible Groups for Whole-Schedule Swap</h3>
          {eligibleGroups.map(g => (
            <div key={g.groupNumber} style={{ padding: 16, marginBottom: 16, border: `1px solid ${BORDER}`, borderRadius: 16, background: '#fff' }}>
              <div style={{ fontWeight: 650, marginBottom: 12 }}>Group {g.groupNumber}</div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr>
                    <th style={{ padding: '8px 12px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, fontSize: 11 }}>Day</th>
                    {SLOTS.map((row, idx) => (
                      <th key={idx} style={{ padding: '8px 12px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, fontSize: 11 }}>{row.start} – {row.end}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {DAYS.map(d => (
                    <tr key={d}>
                      <td style={{ padding: '8px 12px', borderBottom: `1px solid ${BORDER}`, fontWeight: 650 }}>{d}</td>
                      {SLOTS.map((row, idx) => {
                        const slot = (g.schedule || []).find(s => s.day === d && s.startTime === row.start && s.endTime === row.end);
                        return (
                          <td key={idx} style={{ padding: '8px 12px', borderBottom: `1px solid ${BORDER}`, borderLeft: `1px solid ${BORDER}`, background: slot ? YELLOW_LIGHT : '#fff' }}>
                            {slot && (
                              <>
                                <div style={{ fontWeight: 650, fontSize: 11 }}>{slot.courseCode}</div>
                                <div style={{ textTransform: 'capitalize', color: UI.muted, fontSize: 10 }}>{slot.componentType}</div>
                              </>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}

      {/* ===== Req. 35: Create Swap Request Action ===== */}
      {isStudent && user?.studentType === 'NORMAL' && (
        <div style={{ marginBottom: 24, display: 'flex', justifyContent: 'flex-end' }}>
          <button 
onClick={() => { setSelectedDesiredGroup(''); setSwapModalOpen(true); }}
            style={buttonPrimary}
          >
            + Request Whole-Schedule Swap
          </button>
        </div>
      )}

      {/* ===== Req. 36: View Eligible Open Swaps ===== */}
      {isStudent && user?.studentType === 'NORMAL' && eligibleSwaps.length > 0 && (
        <div style={{ background: UI.paper, borderRadius: 20, boxShadow: CARD_SHADOW, border: `1px solid ${BORDER}`, padding: '24px', marginBottom: 24 }}>
          <h3 style={{ margin: '0 0 16px', fontSize: 18, fontWeight: 650 }}>Eligible Swaps for You</h3>
          <p style={{ margin: '0 0 16px', color: UI.muted, fontSize: 14 }}>These students want to swap into your group. Identities are hidden for privacy.</p>
          
          <div style={{ display: 'grid', gap: 16 }}>
            {eligibleSwaps.map(req => (
                         <div key={req._id} style={{ display: 'flex', flexDirection: 'column', gap: 16, padding: '20px', border: `1px solid ${BORDER}`, borderRadius: 16, background: UI.canvas }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <div style={{ fontWeight: 650, fontSize: 16 }}>Requester's Group: {req.requesterGroup}</div>
                    <div style={{ fontSize: 14, color: UI.muted, marginTop: 4 }}>
                      Wants to move to: <strong>{req.desiredGroups.join(', ')}</strong>
                    </div>
                  </div>
                                          <button 
                  onClick={() => {
                    setConfirmModal({
                      title: 'Complete Swap',
                      message: 'Are you sure you want to complete this swap? This will instantly move you to their group.',
                      onConfirm: async () => {
                        try {
                          await scheduleService.completeSwapRequest(req._id);
                          window.location.reload();
                        } catch (err) {
                          showToast('error', err.response?.data?.message || 'Error completing swap');
                        }
                      }
                    });
                  }} 
                  style={{ ...buttonPrimary, background: '#171717', color: '#fff' }}
                >
                  Complete Swap
                </button>
                </div>

                {/* Visual display of the requester's schedule */}
                <div style={{ background: '#fff', borderRadius: 12, border: `1px solid ${BORDER}`, padding: 12, overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
                    <thead>
                      <tr>
                        <th style={{ padding: '8px 12px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, fontSize: 10 }}>Day</th>
                        {SLOTS.map((row, idx) => (
                          <th key={idx} style={{ padding: '8px 12px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, fontSize: 10 }}>{row.start} – {row.end}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {DAYS.map(d => (
                        <tr key={d}>
                          <td style={{ padding: '8px 12px', borderBottom: `1px solid ${BORDER}`, fontWeight: 650, whiteSpace: 'nowrap' }}>{d}</td>
                          {SLOTS.map((row, idx) => {
                            const slot = (req.requesterSchedule || []).find(s => s.day === d && s.startTime === row.start && s.endTime === row.end);
                            return (
                              <td key={idx} style={{ padding: '8px 12px', borderBottom: `1px solid ${BORDER}`, borderLeft: `1px solid ${BORDER}`, background: slot ? YELLOW_LIGHT : '#fff' }}>
                                {slot && (
                                  <>
                                    <div style={{ fontWeight: 650 }}>{slot.courseCode}</div>
                                    <div style={{ textTransform: 'capitalize', color: UI.muted, fontSize: 10 }}>{slot.componentType}</div>
                                    <div style={{ color: UI.muted, fontSize: 10 }}>{slot.room}</div>
                                  </>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ===== Req. 35: Create Swap Modal ===== */}
      {swapModalOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(23,23,23,0.48)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1200, padding: 20 }}>
          <div style={{ background: UI.paper, padding: 32, borderRadius: 20, width: 450, maxWidth: '100%', boxShadow: UI.modalShadow, border: `1px solid ${BORDER}`, fontFamily: UI.font }}>
            <h3 style={{ marginTop: 0, fontSize: 22, fontWeight: 650 }}>Request a Swap</h3>
            <p style={{ fontSize: 14, color: UI.muted, marginBottom: 20 }}>Select the group(s) you want to swap into. You can only have one active request at a time.</p>
            
                    <label style={{ fontSize: 14, fontWeight: 650, display: 'block', marginBottom: 8 }}>Select Desired Group</label>
            <select
              value={selectedDesiredGroup}
              onChange={(e) => setSelectedDesiredGroup(e.target.value)}
              style={{ width: '100%', padding: 12, border: `1px solid ${BORDER}`, borderRadius: 12, fontSize: 14, marginBottom: 24, background: '#fff' }}
            >
              <option value="">-- Choose an eligible group --</option>
              {eligibleGroups.map(g => (
                <option key={g.groupNumber} value={g.groupNumber}>
                  Group {g.groupNumber}
                </option>
              ))}
            </select>

                      <div style={{ display: 'flex', gap: 12 }}>
              <button onClick={() => setSwapModalOpen(false)} style={{ ...buttonGhost, flex: 1, padding: '12px 0' }}>Cancel</button>
              <button 
                onClick={async () => {
                  try {
                    if (!selectedDesiredGroup) return showToast('error', 'Please select a group');
                    await scheduleService.createSwapRequest({ desiredGroups: [selectedDesiredGroup] });
                    setSwapModalOpen(false);
                    window.location.reload();
                  } catch (err) {
                    showToast('error', err.response?.data?.message || 'Error creating swap request');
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

      {/* ===== Req. 38: My Swap Requests ===== */}
      {isStudent && user?.studentType === 'NORMAL' && mySwaps.length > 0 && (
        <div style={{ background: UI.paper, borderRadius: 20, boxShadow: CARD_SHADOW, border: `1px solid ${BORDER}`, padding: '24px', marginBottom: 24 }}>
          <h3 style={{ margin: '0 0 16px', fontSize: 18, fontWeight: 650 }}>My Swap Requests</h3>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
            <thead>
              <tr>
                <th style={{ padding: '12px 16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: 11 }}>Desired Groups</th>
                <th style={{ padding: '12px 16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: 11 }}>Date</th>
                <th style={{ padding: '12px 16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: 11 }}>Status</th>
                <th style={{ padding: '12px 16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: 11 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {mySwaps.map(req => (
                <tr key={req._id}>
                  <td style={{ padding: '16px', borderBottom: `1px solid ${BORDER}` }}>{req.desiredGroups.join(', ')}</td>
                  <td style={{ padding: '16px', borderBottom: `1px solid ${BORDER}` }}>{new Date(req.createdAt).toLocaleDateString()}</td>
                  <td style={{ padding: '16px', borderBottom: `1px solid ${BORDER}` }}>
                    <span style={{ padding: '4px 10px', borderRadius: 99, fontSize: 12, fontWeight: 650, background: req.status === 'Completed' ? '#DCFCE7' : req.status === 'Open' ? '#fbf5d9' : '#f3f2ee', color: req.status === 'Completed' ? '#166534' : req.status === 'Open' ? YELLOW_DARK : '#4d4d4d' }}>
                      {req.status}
                    </span>
                  </td>
                  <td style={{ padding: '16px', borderBottom: `1px solid ${BORDER}` }}>
                    {req.status === 'Open' && (
                      <button onClick={() => {
                        setConfirmModal({
                          title: 'Withdraw Request',
                          message: 'Are you sure you want to withdraw this swap request?',
                          onConfirm: async () => {
                            try {
                              await scheduleService.withdrawSwapRequest(req._id);
                              window.location.reload();
                            } catch (err) {
                              showToast('error', err.response?.data?.message || 'Error withdrawing request');
                            }
                          }
                        });
                      }} style={{ color: '#991B1B', background: 'transparent', border: 'none', cursor: 'pointer', textDecoration: 'underline', fontWeight: 600, fontFamily: UI.font, fontSize: 13 }}>
                        Withdraw
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ===== Req. 41 & 42: My Slot Change Requests ===== */}
      {isStudent && mySlots.length > 0 && (
        <div style={{ background: UI.paper, borderRadius: 20, boxShadow: CARD_SHADOW, border: `1px solid ${BORDER}`, padding: '24px', marginBottom: 24 }}>
          <h3 style={{ margin: '0 0 16px', fontSize: 18, fontWeight: 650 }}>My Slot Change Requests</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {mySlots.map(req => (
              <div key={req._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px', background: UI.canvas, border: `1px solid ${BORDER}`, borderRadius: 16 }}>
                <div>
                  <div style={{ fontWeight: 650, fontSize: 15 }}>
                    {req.courseCode} <span style={{ fontWeight: 'normal', color: UI.muted, textTransform: 'capitalize' }}>({req.componentType})</span>
                  </div>
                  {req.advisorResponse && <div style={{ fontSize: 13, color: UI.muted, marginTop: 4 }}><strong>Advisor:</strong> {req.advisorResponse}</div>}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                  <span style={{ padding: '6px 12px', borderRadius: 99, fontSize: 12, fontWeight: 650, background: req.status === 'Pending' ? '#fbf5d9' : req.status === 'Withdrawn' ? '#f3f2ee' : '#DCFCE7', color: req.status === 'Pending' ? YELLOW_DARK : req.status === 'Withdrawn' ? '#4d4d4d' : '#166534' }}>
                    {req.status}
                  </span>
                  {req.status === 'Pending' && <button onClick={() => setSlotToWithdraw(req)} style={buttonDangerPill}>Withdraw</button>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ===== Req. 40: Slot Change Modal ===== */}
      {slotToChange && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(23,23,23,0.48)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1200, padding: 20 }}>
          <div style={{ background: UI.paper, padding: 32, borderRadius: 20, width: 450, maxWidth: '100%', boxShadow: UI.modalShadow, border: `1px solid ${BORDER}`, fontFamily: UI.font }}>
            <h3 style={{ marginTop: 0, fontSize: 22, fontWeight: 650 }}>Request a Slot Change</h3>
            <div style={{ background: UI.canvas, padding: 16, borderRadius: 12, marginBottom: 20, border: `1px solid ${BORDER}` }}>
              <p style={{ margin: 0, fontWeight: 650 }}>{slotToChange.courseCode}</p>
              <p style={{ margin: '4px 0 0', color: UI.muted, fontSize: 14, textTransform: 'capitalize' }}>{slotToChange.componentType} — Group {slotToChange.groupNumber}</p>
            </div>
            <label style={{ fontSize: 14, fontWeight: 650, display: 'block', marginBottom: 8 }}>Preference Note <span style={{ color: UI.muted, fontWeight: 'normal' }}>(Optional)</span></label>
            <textarea value={preferenceNote} onChange={(e) => setPreferenceNote(e.target.value)} placeholder="e.g., Prefer First Slot or a different day..." style={{ width: '100%', height: 80, padding: 12, border: `1px solid ${BORDER}`, borderRadius: 12, fontSize: 14, fontFamily: UI.font, resize: 'none', background: '#fff' }} />
            <div style={{ display: 'flex', gap: 12, marginTop: 24 }}>
              <button onClick={() => setSlotToChange(null)} style={{ ...buttonGhost, flex: 1, padding: '12px 0' }}>Cancel</button>
                          <button onClick={async () => { try { await scheduleService.submitSlotChange({ courseCode: slotToChange.courseCode, componentType: slotToChange.componentType, currentGroup: slotToChange.groupNumber, preferenceNote }); setSlotToChange(null); window.location.reload(); } catch (err) { showToast('error', err.response?.data?.message || 'Error submitting request'); } }} style={{ ...buttonPrimary, flex: 1, padding: '12px 0' }}>Submit Request</button>
            </div>
          </div>
        </div>
      )}

      {/* ===== Req. 42: Withdraw Confirmation Modal ===== */}
      {slotToWithdraw && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(23,23,23,0.48)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1200, padding: 20 }}>
          <div style={{ background: UI.paper, padding: 32, borderRadius: 20, width: 400, maxWidth: '100%', boxShadow: UI.modalShadow, border: `1px solid ${BORDER}`, fontFamily: UI.font }}>
            <h3 style={{ marginTop: 0, fontSize: 22, fontWeight: 650 }}>Withdraw Request</h3>
            <p style={{ color: '#62615c', fontSize: 14, marginBottom: 24, lineHeight: 1.6 }}>Are you sure you want to withdraw your request for <strong>{slotToWithdraw.courseCode} ({slotToWithdraw.componentType})</strong>? This action cannot be undone.</p>
            <div style={{ display: 'flex', gap: 12 }}>
              <button onClick={() => setSlotToWithdraw(null)} style={{ ...buttonGhost, flex: 1, padding: '12px 0' }}>Cancel</button>
                          <button onClick={async () => { try { await scheduleService.withdrawSlotRequest(slotToWithdraw._id); setSlotToWithdraw(null); window.location.reload(); } catch (err) { showToast('error', err.response?.data?.message || 'Error withdrawing request'); } }} style={{ flex: 1, padding: '12px 0', background: '#991B1B', color: '#fff', border: 'none', borderRadius: 10, fontWeight: 650, cursor: 'pointer', fontFamily: UI.font }}>Confirm Withdraw</button>
            </div>
          </div>
        </div>
      )}

          {/* ===== CUSTOM TOAST NOTIFICATION ===== */}
      {toast && (
        <div style={{
          position: 'fixed', bottom: 24, right: 24, zIndex: 2000,
          background: toast.type === 'error' ? '#FEE2E2' : '#DCFCE7',
          color: toast.type === 'error' ? '#991B1B' : '#166534',
          padding: '16px 24px', borderRadius: 12, boxShadow: UI.modalShadow,
          border: `1px solid ${toast.type === 'error' ? '#FECACA' : '#BBF7D0'}`,
          fontWeight: 600, fontFamily: UI.font, display: 'flex', alignItems: 'center', gap: 12
        }}>
          {toast.type === 'error' ? '⚠️' : '✅'} {toast.message}
          <button onClick={() => setToast(null)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'inherit', marginLeft: 8, fontSize: 16 }}>×</button>
        </div>
      )}

      {/* ===== CUSTOM CONFIRM MODAL ===== */}
      {confirmModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(23,23,23,0.48)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, padding: 20 }}>
          <div style={{ background: UI.paper, padding: 32, borderRadius: 20, width: 400, maxWidth: '100%', boxShadow: UI.modalShadow, border: `1px solid ${BORDER}`, fontFamily: UI.font }}>
            <h3 style={{ marginTop: 0, fontSize: 20, fontWeight: 650 }}>{confirmModal.title}</h3>
            <p style={{ color: '#62615c', fontSize: 14, marginBottom: 24, lineHeight: 1.6 }}>{confirmModal.message}</p>
            <div style={{ display: 'flex', gap: 12 }}>
              <button onClick={() => setConfirmModal(null)} style={{ ...buttonGhost, flex: 1, padding: '12px 0' }}>Cancel</button>
              <button 
                onClick={() => {
                  confirmModal.onConfirm();
                  setConfirmModal(null);
                }} 
                style={{ flex: 1, padding: '12px 0', background: confirmModal.title === 'Accept Schedule' ? '#171717' : '#991B1B', color: '#fff', border: 'none', borderRadius: 10, fontWeight: 650, cursor: 'pointer', fontFamily: UI.font }}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

         <style>{`
        @media print {
          .no-print { display: none !important; }
          body { background: white; }
          h1, h3 { page-break-after: avoid; }
          table { page-break-inside: auto; }
          tr { page-break-inside: avoid; }
        }
      `}</style>
    </div>
  );
}