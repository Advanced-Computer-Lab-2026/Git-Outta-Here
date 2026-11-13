import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { scheduleService } from '../../services/scheduleService';
import { useToast } from '../../context/ToastContext';
import './adminSchedule.css';

const DAYS = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];
const SLOTS = [{ start: '08:15', end: '09:45' }, { start: '10:00', end: '11:30' }, { start: '11:45', end: '13:15' }, { start: '13:45', end: '15:15' }, { start: '15:45', end: '17:15' }];

const UI = { ink: '#171717', muted: '#737373', border: '#e8e6e0', paper: '#ffffff', canvas: '#f7f7f4', yellow: '#f4e7a1', yellowStrong: '#e5ce63', yellowDark: '#7b6823', cardShadow: '0 8px 28px rgba(24, 24, 24, 0.045)', modalShadow: '0 24px 70px rgba(0, 0, 0, 0.2)', font: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' };
const YELLOW_LIGHT = '#fbf5d9';
const YELLOW_DARK = UI.yellowDark;
const YELLOW_GAP = '#efe3a8';
const BORDER = UI.border;
const CARD_SHADOW = UI.cardShadow;

const buttonPrimary = { background: UI.yellow, color: UI.ink, border: 'none', padding: '10px 20px', borderRadius: 10, fontWeight: 650, cursor: 'pointer', fontSize: 14, fontFamily: UI.font };
const buttonGhost = { background: '#fff', color: '#393939', border: `1px solid #e1dfd8`, padding: '10px 20px', borderRadius: 10, fontWeight: 600, cursor: 'pointer', fontSize: 14, fontFamily: UI.font };
const buttonDangerPill = { background: '#FEE2E2', color: '#991B1B', border: 'none', padding: '6px 16px', borderRadius: 10, fontWeight: 650, cursor: 'pointer', fontSize: 13, fontFamily: UI.font };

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
  
  const [error, setError] = useState('');
  const [errorStatus, setErrorStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  
    const [deadlinePassed, setDeadlinePassed] = useState(false);
  const { showToast } = useToast();
  const isStudent = user?.role === 'student';

  useEffect(() => {
    setLoading(true); setError(''); setErrorStatus(null); setSchedule(null);

    if (!studentId) { setLoading(false); return; }

    scheduleService.getWeeklySchedule(studentId)
      .then(r => {
        const data = r.data || r;
        setSchedule(data);
        
        // 👇 Check if the advising deadline has passed
        if (data.advisingDeadline) {
          const passed = new Date() > new Date(data.advisingDeadline);
          setDeadlinePassed(passed);
        }
      })
      .catch(e => {
        setError(e.response?.data?.message || e.message);
        setErrorStatus(e.response?.status || null);
      })
      .finally(() => setLoading(false));
    if (isStudent) {
      scheduleService.getMySlotRequests().then(r => setMySlots(r.data || r)).catch(console.error);
    }
  }, [studentId, isStudent]);

  const handlePrint = () => window.print();

  if (loading) return <div style={{ padding: embedded ? '12px 0' : '2rem', color: UI.muted }}>Loading…</div>;
  if (error) return <div style={{ padding: embedded ? '12px 0' : '2rem', color: '#991B1B' }}>{error}</div>;
  if (!schedule) return <div style={{ padding: embedded ? '12px 0' : '2rem', color: UI.muted }}>No schedule found.</div>;

  const slotFor = (day, rowStart, rowEnd) => (schedule.slots || []).find(s => s.day === day && s.startTime === rowStart && s.endTime === rowEnd);
  const daySpan = (day) => {
    const indices = [];
    SLOTS.forEach((row, idx) => { if (slotFor(day, row.start, row.end)) indices.push(idx); });
    if (indices.length === 0) return null;
    return { firstIdx: indices[0], lastIdx: indices[indices.length - 1] };
  };

  return (
    <div style={{ fontFamily: UI.font, color: UI.ink, paddingBottom: embedded ? 0 : '2rem' }}>
      {/* Header */}
      {!embedded && (
        <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
          <div>
            <p style={{ margin: '0 0 4px', fontSize: 13, fontWeight: 600, color: UI.muted, textTransform: 'uppercase' }}>{adminView ? 'Student Schedule' : 'Academic'}</p>
            <h1 style={{ margin: 0, fontSize: 'var(--page-title-size, clamp(24px, 2.5vw, 30px))', fontWeight: 700 }}>Weekly Schedule</h1>
            <p style={{ margin: '8px 0 0', color: UI.muted, fontSize: 15 }}>{schedule.studyGroup ? `Group ${schedule.studyGroup} · ` : ''}Term: {schedule.term}</p>
          </div>
          {isStudent && schedule.scheduleStatus === 'Processed' && <button onClick={handlePrint} style={buttonPrimary}> Print / Save as PDF</button>}
        </div>
      )}

      {/* Draft Mode Banner */}
      {schedule.scheduleStatus === 'Draft' && (
        <div style={{ padding: '14px 18px', background: UI.canvas, borderRadius: 14, marginBottom: 24, border: `1px solid ${BORDER}`, display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ background: YELLOW_LIGHT, color: YELLOW_DARK, padding: '4px 12px', borderRadius: 99, fontSize: 12, fontWeight: 700, border: `1px solid ${UI.yellowStrong}`, textTransform: 'uppercase' }}>Draft Mode</div>
          <div style={{ fontSize: 14, color: UI.muted, fontWeight: 500 }}>This schedule is not visible to the student yet.</div>
        </div>
      )}

      {/* Review Mode Banner */}
      {schedule.scheduleStatus === 'Ready for Student Review' && (
        <div className="no-print" style={{ padding: '12px 18px', background: '#FFFFFF', borderRadius: 14, marginBottom: 14, boxShadow: CARD_SHADOW, border: `1px solid ${BORDER}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ flex: 1, fontSize: 15, color: '#000000', fontWeight: 600 }}>
            {isStudent ? 'Review your assigned courses and timetable slots below. You may request slot changes or accept the schedule so your advisor can process it.' : 'Awaiting student review and acceptance before processing.'}
          </div>
          {isStudent && user?.studentType === 'ADVISING' && (
            <button onClick={async () => {
              const hasPending = mySlots.some(r => r.status === 'Pending');
              if (hasPending) return showToast('error', 'Please wait for pending slot-change requests before accepting.');
              try {
                const res = await scheduleService.acceptAdvisingSchedule(studentId);
                setSchedule(res?.data?.schedule || res?.schedule || { ...schedule, scheduleStatus: 'Ready to Process' });
                showToast('success', 'Schedule accepted!');
              } catch (err) { showToast('error', err.response?.data?.message || 'Could not accept schedule.'); }
            }} style={{ ...buttonPrimary, background: '#171717', color: '#fff', whiteSpace: 'nowrap', padding: '9px 18px' }}>✓ Accept Schedule</button>
          )}
        </div>
      )}

      {/* Calendar Grid */}
      <div style={embedded ? { background: 'transparent', border: 'none', padding: 0 } : { background: UI.paper, borderRadius: 20, boxShadow: CARD_SHADOW, border: `1px solid ${BORDER}`, padding: '24px', marginBottom: 24 }}>
        {!embedded && <h3 style={{ margin: '0 0 16px', fontSize: 18, fontWeight: 650 }}>Weekly Calendar</h3>}
        <div style={embedded ? { overflowX: 'auto', border: `1px solid ${BORDER}`, borderRadius: 12 } : { overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr>
                <th style={{ padding: '12px 16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, textTransform: 'uppercase', fontSize: 11 }}>Day</th>
                {SLOTS.map((row, idx) => <th key={idx} style={{ padding: '12px 16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, fontSize: 11 }}>{row.start} – {row.end}</th>)}
              </tr>
            </thead>
            <tbody>
              {DAYS.map(d => (
                <tr key={d}>
                  <td style={{ padding: '12px 16px', borderBottom: `1px solid ${BORDER}`, fontWeight: 650, fontSize: 13 }}>{d}</td>
                  {SLOTS.map((row, idx) => {
                    const slot = slotFor(d, row.start, row.end);
                    const span = daySpan(d);
                    let background = '#FFFFFF'; let isGap = false;
                    if (slot) { background = YELLOW_LIGHT; } else if (span && idx < span.lastIdx) { background = YELLOW_GAP; isGap = true; }
                    return (
                      <td key={idx} style={{ padding: '12px 16px', borderBottom: `1px solid ${BORDER}`, borderLeft: `1px solid ${BORDER}`, verticalAlign: 'top', minWidth: 120, background, textAlign: isGap ? 'center' : 'left', color: isGap ? '#5C4300' : 'inherit', fontWeight: isGap ? 650 : 'inherit' }}>
                        {slot && (
                          <>
                            <div style={{ fontWeight: 650, fontSize: 13 }}>{slot.courseCode}</div>
                            <div style={{ textTransform: 'capitalize', color: UI.muted, fontSize: 11, marginTop: 2 }}>{slot.componentType}</div>
                            <div style={{ color: UI.muted, fontSize: 11 }}>{slot.room}</div>
                            
                            {/* Req 40: Only show Request Change if Deadline has NOT passed */}
                            {isStudent && user?.studentType === 'ADVISING' && schedule?.scheduleStatus === 'Ready for Student Review' && !deadlinePassed && (
                              <button onClick={(e) => { e.stopPropagation(); setSlotToChange(slot); setPreferenceNote(''); }} style={{ marginTop: 6, background: '#FEE2E2', color: '#991B1B', border: 'none', padding: '4px 8px', borderRadius: 6, fontSize: 10, cursor: 'pointer', fontWeight: 650 }}>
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
        <div style={{ fontSize: 12, color: UI.muted, marginTop: 16 }}>Yellow cells = classes · darker yellow = free gap · white = day off</div>
      </div>

      {/* Req 41 & 42: My Slot Change Requests */}
      {isStudent && mySlots.length > 0 && (
        <div style={{ background: UI.paper, borderRadius: 20, boxShadow: CARD_SHADOW, border: `1px solid ${BORDER}`, padding: '24px', marginBottom: 24 }}>
          <h3 style={{ margin: '0 0 16px', fontSize: 18, fontWeight: 650 }}>My Slot Change Requests</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {mySlots.map(req => (
              <div key={req._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px', background: UI.canvas, border: `1px solid ${BORDER}`, borderRadius: 16 }}>
                <div>
                  <div style={{ fontWeight: 650, fontSize: 15 }}>{req.courseCode} <span style={{ fontWeight: 'normal', color: UI.muted, textTransform: 'capitalize' }}>({req.componentType})</span></div>
                  {req.advisorResponse && <div style={{ fontSize: 13, color: UI.muted, marginTop: 4 }}><strong>Advisor:</strong> {req.advisorResponse}</div>}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                  <span style={{ padding: '6px 12px', borderRadius: 99, fontSize: 12, fontWeight: 650, background: req.status === 'Pending' ? '#fbf5d9' : req.status === 'Withdrawn' ? '#f3f2ee' : '#DCFCE7', color: req.status === 'Pending' ? YELLOW_DARK : req.status === 'Withdrawn' ? '#4d4d4d' : '#166534' }}>{req.status}</span>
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