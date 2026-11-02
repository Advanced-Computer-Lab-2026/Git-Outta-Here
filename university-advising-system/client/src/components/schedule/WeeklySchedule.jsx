import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { scheduleService } from '../../services/scheduleService';
import './adminSchedule.css';

const DAYS = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];

// Your team's actual slot start/end times
const SLOTS = [
  { start: '08:15', end: '09:45' },
  { start: '10:00', end: '11:30' },
  { start: '11:45', end: '13:15' },
  { start: '13:45', end: '15:15' },
  { start: '15:45', end: '17:15' },
];

const YELLOW = '#F5C518';
const YELLOW_LIGHT = '#FFF7DB';
const YELLOW_DARK = '#8B6914';
const YELLOW_GAP = '#F2D46B';   // ⚠️ darker yellow for "Free" gap cells
const BORDER = '#E7E5DC';
const CARD_SHADOW = '0 4px 20px rgba(0,0,0,0.06)';

export default function WeeklySchedule({ adminView = false, studentId: studentIdOverride, embedded = false }) {
  const { user } = useAuth();
  const params = useParams();
  const studentId = studentIdOverride || params.studentId || user?.studentId;

  const [schedule, setSchedule] = useState(null);
  const [courses, setCourses] = useState([]);
  const [totalCH, setTotalCH] = useState(0);
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [eligibleGroups, setEligibleGroups] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

       const [mySwaps, setMySwaps] = useState([]); //sprint 2 req 38
  const [mySlots, setMySlots] = useState([]);//sprint 2 req 38
    const [slotToChange, setSlotToChange] = useState(null);
  const [preferenceNote, setPreferenceNote] = useState('');
  const [slotToWithdraw, setSlotToWithdraw] = useState(null);

   //fix starts here — only students fetch CH data + swap eligibility.
  //         Staff (advisor/coordinator/administrator) get a 403 on those endpoints,
  //         and the UI falls back to "0 CH / No registered courses".
  const isStudent = user?.role === 'student';

    useEffect(() => {
    if (!studentId) { setLoading(false); return; }

    // weekly schedule — everyone
    scheduleService.getWeeklySchedule(studentId)
      .then(r => setSchedule(r.data || r))
      .catch(e => setError(e.response?.data?.message || e.message))
      .finally(() => setLoading(false));

    // Only run the rest if the user is a student
    if (isStudent) {
      // registered courses + CH
      scheduleService.getRegisteredCourses(studentId)
        .then(r => {
          const d = r.data || r;
          setCourses(d.courses || []);
          setTotalCH(d.totalCreditHours || 0);
        })
        .catch(e => {
          console.error('registered-courses failed:', e.response?.status, e.response?.data || e.message);
        });

      // swap eligibility (Normal students only)
      if (user?.studentType === 'NORMAL') {
        scheduleService.getSwapEligibleGroups(studentId)
          .then(r => setEligibleGroups(r.data || r || []))
          .catch(() => setEligibleGroups([]));
      }

      // Req. 38 & 41: Fetch student's own requests
      scheduleService.getMySwapRequests()
        .then(r => setMySwaps(r.data || r))
        .catch(console.error);

      scheduleService.getMySlotRequests()
        .then(r => setMySlots(r.data || r))
        .catch(console.error);
    }
  }, [studentId, isStudent, user?.studentType]);

  const loadCourseDetail = async (code) => {
    try {
      const r = await scheduleService.getCourseSlots(studentId, code);
      setSelectedCourse(r.data || r);
    } catch { setSelectedCourse(null); }
  };

  const handlePrint = () => window.print();

  const cardStyle = {
    background: '#fff',
    borderRadius: 20,
    boxShadow: CARD_SHADOW,
    border: `1px solid ${BORDER}`,
    padding: '1.5rem',
    marginBottom: 20,
  };

  if (loading) {
    return adminView
      ? <div className="admin-schedule__state">Loading student schedule…</div>
      : <div style={{ padding: '2rem' }}>Loading…</div>;
  }
  if (error) {
    return adminView
      ? <div className="admin-schedule__state is-error" role="alert">{error}</div>
      : <div style={{ padding: '2rem', color: '#991B1B' }}>{error}</div>;
  }
  if (!schedule) {
    return adminView
      ? <div className="admin-schedule__state">No schedule found.</div>
      : <div style={{ padding: '2rem', color: '#6B7280' }}>No schedule found.</div>;
  }

  // Find the slot that occupies a given day + time row
  const slotFor = (day, rowStart, rowEnd) =>
    (schedule.slots || []).find(s => {
      if (s.day !== day) return false;
      return s.startTime === rowStart && s.endTime === rowEnd;
    });

  //  NEW: for a given day, find the index of the first and last occupied slot
  // Returns { firstIdx, lastIdx } or null if the day is completely free
  const daySpan = (day) => {
    const indices = [];
    SLOTS.forEach((row, idx) => {
      if (slotFor(day, row.start, row.end)) indices.push(idx);
    });
    if (indices.length === 0) return null;
    return { firstIdx: indices[0], lastIdx: indices[indices.length - 1] };
  };

  return (
    <div className={adminView ? 'admin-schedule' : undefined} style={adminView ? undefined : { padding: '2rem', maxWidth: 1400, margin: '0 auto' }}>
     {/* Header + Print button (Req. 49) */}
{!embedded && <div className={adminView ? 'admin-schedule__heading no-print' : 'no-print'} style={adminView ? undefined : { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
  <div>
    {adminView && <p className="admin-schedule__eyebrow">Student Schedule</p>}
    <h1 className={adminView ? 'admin-schedule__title' : undefined} style={adminView ? undefined : { margin: 0, fontSize: 28, fontWeight: 700 }}>Weekly Schedule</h1>
    <p className={adminView ? 'admin-schedule__subtitle' : undefined} style={adminView ? undefined : { margin: '4px 0 0', color: '#6B7280', fontSize: 14 }}>
      {schedule.studyGroup ? `Group ${schedule.studyGroup} · ` : ''}Term: {schedule.term}
    </p>
  </div>

  {/* //fix starts here — Req. 49 print/download is students-only */}
  {isStudent && (
    <button
      onClick={handlePrint}
      style={{
        background: YELLOW, color: '#1A1A1A', border: 'none',
        padding: '12px 24px', borderRadius: 999, fontWeight: 700,
        cursor: 'pointer', fontSize: 14,
        boxShadow: '0 4px 12px rgba(245,197,24,0.45)',
      }}
    >
      🖨️ Print / Save as PDF
    </button>
  )}
  {/* //fix ends here */}
</div>}

      {/* ===== Req. 31 — Weekly calendar ===== */}
      <div className={adminView ? 'admin-schedule__calendar-card' : undefined} style={adminView ? undefined : cardStyle}>
        {!embedded && <h3 className={adminView ? 'admin-schedule__calendar-title' : undefined} style={adminView ? undefined : { margin: '0 0 1rem', fontSize: 18, fontWeight: 700 }}>Weekly Calendar</h3>}
        <div className={adminView ? 'admin-schedule__table-scroll' : undefined} style={adminView ? undefined : { overflowX: 'auto' }}>
          {adminView ? (
            <table className="admin-schedule__table">
              <thead>
                <tr>
                  <th className="admin-schedule__day-heading">Day</th>
                  {SLOTS.map((slot) => (
                    <th key={slot.start}>{slot.start} – {slot.end}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {DAYS.map((day) => {
                  const span = daySpan(day);
                  return (
                    <tr key={day}>
                      <th scope="row" className="admin-schedule__day">{day}</th>
                      {SLOTS.map((row, idx) => {
                        const slot = slotFor(day, row.start, row.end);
                        const isGap = !slot && Boolean(span && idx < span.lastIdx);
                        return (
                          <td key={row.start} className={slot ? 'is-booked' : isGap ? 'is-gap' : ''}>
                            {slot ? (
                              <div className="admin-schedule__slot">
                                <strong>{slot.courseCode}</strong>
                                <span>{slot.componentType}</span>
                                <span>{slot.room}</span>
                              </div>
                            ) : isGap ? 'Free' : '—'}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
         <div style={{ overflowX: 'auto' }}>
  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
    <thead>
      <tr>
        <th style={{ padding: 10, background: YELLOW_LIGHT, color: YELLOW_DARK, border: `1px solid ${BORDER}`, whiteSpace: 'nowrap' }}>Day</th>
        {SLOTS.map((row, idx) => (
          <th key={idx} style={{ padding: 10, background: YELLOW_LIGHT, color: YELLOW_DARK, border: `1px solid ${BORDER}`, whiteSpace: 'nowrap' }}>
            {row.start} – {row.end}
          </th>
        ))}
      </tr>
    </thead>
    <tbody>
      {DAYS.map(d => (
        <tr key={d}>
          <td style={{ padding: 10, border: `1px solid ${BORDER}`, fontWeight: 700, background: '#fafafa', color: '#6B7280', whiteSpace: 'nowrap' }}>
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
              <td
                key={idx}
                style={{
                  padding: 8,
                  border: `1px solid ${BORDER}`,
                  verticalAlign: 'top',
                  minWidth: 110,
                  background,
                  textAlign: isGap ? 'center' : 'left',
                  color: isGap ? '#5C4300' : 'inherit',
                  fontWeight: isGap ? 700 : 'inherit',
                  fontSize: isGap ? 12 : 'inherit',
                }}
              >
                               {slot && (
                  <>
                    <div style={{ fontWeight: 700, fontSize: 12 }}>{slot.courseCode}</div>
                    <div style={{ textTransform: 'capitalize', color: '#6B7280', fontSize: 11 }}>{slot.componentType}</div>
                    <div style={{ color: '#6B7280', fontSize: 11 }}>{slot.room}</div>
                    
                                       {/* Req. 40: Request Slot Change Button */}
                    {isStudent && user?.studentType === 'ADVISING' && schedule?.scheduleStatus === 'Ready for Student Review' && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSlotToChange(slot);
                          setPreferenceNote('');
                        }}
                        style={{ marginTop: 4, background: '#FEE2E2', color: '#991B1B', border: 'none', padding: '2px 6px', borderRadius: 4, fontSize: 10, cursor: 'pointer', fontWeight: 'bold' }}
                      >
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
          )}
        </div>
        {!adminView && (
          <div style={{ fontSize: 11, color: '#9CA3AF', marginTop: 8 }}>
            Yellow cells = classes · darker yellow = free gap within your day · white = day off
          </div>
        )}
      </div>

     {/* //fix starts here — Req. 32 is students-only per spec; hide from staff to avoid the 0 CH artefact */}
      {isStudent && (
        <div style={cardStyle}>
          <h3 style={{ margin: '0 0 1rem', fontSize: 18, fontWeight: 700 }}>
            Registered Courses <span style={{ color: '#6B7280', fontWeight: 500 }}>(Total: {totalCH} CH)</span>
          </h3>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
            <thead>
              <tr>
                <th style={{ padding: 12, textAlign: 'left', background: YELLOW_LIGHT, color: YELLOW_DARK }}>Code</th>
                <th style={{ padding: 12, textAlign: 'left', background: YELLOW_LIGHT, color: YELLOW_DARK }}>Course Name</th>
                <th style={{ padding: 12, textAlign: 'left', background: YELLOW_LIGHT, color: YELLOW_DARK }}>Credit Hours</th>
                <th className="no-print" style={{ padding: 12, textAlign: 'left', background: YELLOW_LIGHT, color: YELLOW_DARK }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {courses.map(c => (
                <tr key={c.courseCode} style={{ borderTop: `1px solid ${BORDER}` }}>
                  <td style={{ padding: 12, fontWeight: 600 }}>{c.courseCode}</td>
                  <td style={{ padding: 12 }}>{c.courseName}</td>
                  <td style={{ padding: 12 }}>{c.creditHours}</td>
                  <td className="no-print" style={{ padding: 12 }}>
                    <button
                      onClick={() => loadCourseDetail(c.courseCode)}
                      style={{
                        background: YELLOW, color: '#1A1A1A', border: 'none',
                        padding: '6px 14px', borderRadius: 999, fontWeight: 600,
                        cursor: 'pointer', fontSize: 13,
                      }}
                    >
                      View Slots
                    </button>
                  </td>
                </tr>
              ))}
              {courses.length === 0 && (
                <tr>
                  <td colSpan="4" style={{ padding: 24, textAlign: 'center', color: '#9CA3AF' }}>No registered courses</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      {/* //fix ends here */}


      {/* ===== Req. 33 — Course slot details ===== */}
      {selectedCourse && (
        <div className="no-print" style={{ ...cardStyle, background: '#F9FAFB' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
              {selectedCourse.courseCode} — Assigned Slots
            </h3>
            <button
              onClick={() => setSelectedCourse(null)}
              style={{ background: 'none', border: 'none', color: '#6B7280', cursor: 'pointer', fontSize: 14, textDecoration: 'underline' }}
            >
              Close
            </button>
          </div>
          <ul style={{ margin: 0, paddingLeft: 20, fontSize: 14 }}>
            {(selectedCourse.slots || []).map((s, i) => (
              <li key={i} style={{ marginBottom: 6 }}>
                <strong style={{ textTransform: 'capitalize' }}>{s.componentType}</strong> — Group {s.groupNumber} — {s.day} {s.startTime}–{s.endTime} — Room {s.room}
              </li>
            ))}
            {(!selectedCourse.slots || selectedCourse.slots.length === 0) && (
              <li style={{ color: '#9CA3AF' }}>No slots assigned.</li>
            )}
          </ul>
        </div>
      )}

      {/* ===== Req. 34 — Eligible swap groups ===== */}
      {eligibleGroups.length > 0 && (
        <div style={cardStyle}>
          <h3 style={{ margin: '0 0 1rem', fontSize: 18, fontWeight: 700 }}>Eligible Groups for Whole-Schedule Swap</h3>
          {eligibleGroups.map(g => (
            <div key={g.groupNumber} style={{ padding: 12, marginBottom: 12, border: `1px solid ${BORDER}`, borderRadius: 12 }}>
              <div style={{ fontWeight: 700, marginBottom: 6 }}>Group {g.groupNumber}</div>
             <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, marginTop: 8 }}>
  <thead>
    <tr>
      <th style={{ padding: 6, background: YELLOW_LIGHT, border: `1px solid ${BORDER}` }}>Day</th>
      {SLOTS.map((row, idx) => (
        <th key={idx} style={{ padding: 6, background: YELLOW_LIGHT, border: `1px solid ${BORDER}`, fontSize: 10 }}>
          {row.start} – {row.end}
        </th>
      ))}
    </tr>
  </thead>
  <tbody>
    {DAYS.map(d => (
      <tr key={d}>
        <td style={{ padding: 6, border: `1px solid ${BORDER}`, fontWeight: 700, background: '#fafafa' }}>{d}</td>
        {SLOTS.map((row, idx) => {
          const slot = (g.schedule || []).find(s => s.day === d && s.startTime === row.start && s.endTime === row.end);
          return (
            <td key={idx} style={{ padding: 6, border: `1px solid ${BORDER}`, background: slot ? YELLOW_LIGHT : '#fff' }}>
              {slot && (
                <>
                  <div style={{ fontWeight: 700, fontSize: 11 }}>{slot.courseCode}</div>
                   <div style={{ textTransform: 'capitalize', color: '#6B7280', fontSize: 10 }}>{slot.componentType}</div>
                  <div style={{ color: '#6B7280', fontSize: 10 }}>{slot.room}</div>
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
      {/* ===== Req. 38: My Swap Requests ===== */}
       {isStudent && user?.studentType === 'NORMAL' && mySwaps.length > 0 && (
        <div style={cardStyle}>
          <h3 style={{ margin: '0 0 1rem', fontSize: 18, fontWeight: 700 }}>My Swap Requests</h3>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
            <thead>
              <tr style={{ background: YELLOW_LIGHT, color: YELLOW_DARK, textAlign: 'left' }}>
                <th style={{ padding: 12 }}>Desired Groups</th>
                <th style={{ padding: 12 }}>Date</th>
               <th style={{ padding: 12 }}>Status</th>
              <th style={{ padding: 12 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {mySwaps.map(req => (
                <tr key={req._id} style={{ borderTop: `1px solid ${BORDER}` }}>
                  <td style={{ padding: 12 }}>{req.desiredGroups.join(', ')}</td>
                  <td style={{ padding: 12 }}>{new Date(req.createdAt).toLocaleDateString()}</td>
                  <td style={{ padding: 12 }}>
                    <span style={{ 
                      padding: '4px 10px', borderRadius: 99, fontSize: 12, fontWeight: 700,
                      background: req.status === 'Completed' ? '#DCFCE7' : req.status === 'Open' ? '#FEF3C7' : '#F3F4F6',
                      color: req.status === 'Completed' ? '#166534' : req.status === 'Open' ? '#92400E' : '#4B5563'
                    }}>
                      {req.status}
                    </span>
                  </td>
                  <td style={{ padding: 12 }}>
                    {req.status === 'Open' && (
                      <button 
                        onClick={async () => {
                          if (window.confirm('Withdraw this request?')) {
                            await scheduleService.withdrawSwapRequest(req._id);
                            window.location.reload();
                          }
                        }} 
                        style={{ color: '#991B1B', background: 'transparent', border: 'none', cursor: 'pointer', textDecoration: 'underline', fontWeight: 600 }}
                      >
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
        <div style={cardStyle}>
          <h3 style={{ margin: '0 0 1rem', fontSize: 18, fontWeight: 700 }}>My Slot Change Requests</h3>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {mySlots.map(req => (
              <div key={req._id} style={{ 
                display: 'flex', 
                justifyContent: 'space-between', 
                alignItems: 'center', 
                padding: '16px', 
                background: '#F9FAFB', 
                border: `1px solid ${BORDER}`, 
                borderRadius: 12 
              }}>
                
                <div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>
                    {req.courseCode} <span style={{ fontWeight: 'normal', color: '#6B7280', textTransform: 'capitalize' }}>({req.componentType})</span>
                  </div>
                  {req.advisorResponse && (
                    <div style={{ fontSize: 13, color: '#6B7280', marginTop: 4 }}>
                      <strong>Advisor:</strong> {req.advisorResponse}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                  <span style={{ 
                    padding: '6px 12px', borderRadius: 99, fontSize: 12, fontWeight: 700,
                    background: req.status === 'Pending' ? '#FEF3C7' : req.status === 'Withdrawn' ? '#F3F4F6' : '#DCFCE7',
                    color: req.status === 'Pending' ? '#92400E' : req.status === 'Withdrawn' ? '#4B5563' : '#166534'
                  }}>
                    {req.status}
                  </span>

                  {req.status === 'Pending' && (
                    <button 
                      onClick={() => setSlotToWithdraw(req)} 
                      style={{ 
                        background: '#FEE2E2', color: '#991B1B', border: 'none', 
                        padding: '6px 16px', borderRadius: 999, cursor: 'pointer', 
                        fontWeight: 700, fontSize: 13 
                      }}
                    >
                      Withdraw
                    </button>
                  )}
                </div>

              </div>
            ))}
          </div>
        </div>
      )}
               {/* ===== Req. 40: Slot Change Modal ===== */}
      {slotToChange && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div style={{ background: '#fff', padding: 32, borderRadius: 20, width: 450, boxShadow: CARD_SHADOW }}>
            <h3 style={{ marginTop: 0, fontSize: 20, fontWeight: 700 }}>Request a Slot Change</h3>
            
            <div style={{ background: '#F9FAFB', padding: 12, borderRadius: 8, marginBottom: 16, border: `1px solid ${BORDER}` }}>
              <p style={{ margin: 0, fontWeight: 700 }}>{slotToChange.courseCode}</p>
              <p style={{ margin: '4px 0 0', color: '#6B7280', fontSize: 14, textTransform: 'capitalize' }}>
                {slotToChange.componentType} — Group {slotToChange.groupNumber}
              </p>
            </div>

            <label style={{ fontSize: 14, fontWeight: 600, display: 'block', marginBottom: 8 }}>
              Preference Note <span style={{ color: '#6B7280', fontWeight: 'normal' }}>(Optional)</span>
            </label>
            <textarea
              value={preferenceNote}
              onChange={(e) => setPreferenceNote(e.target.value)}
              placeholder="e.g., Prefer a morning slot or different day..."
              style={{ width: '100%', height: 80, padding: 12, border: `1px solid ${BORDER}`, borderRadius: 8, fontSize: 14, fontFamily: 'inherit', resize: 'none' }}
            />

            <div style={{ display: 'flex', gap: 10, marginTop: 24 }}>
              <button 
                onClick={() => setSlotToChange(null)} 
                style={{ flex: 1, padding: 12, background: '#F3F4F6', border: 'none', borderRadius: 99, fontWeight: 600, cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button 
                onClick={async () => {
                  try {
                    await scheduleService.submitSlotChange({
                      courseCode: slotToChange.courseCode,
                      componentType: slotToChange.componentType,
                      currentGroup: slotToChange.groupNumber,
                      preferenceNote: preferenceNote
                    });
                    setSlotToChange(null);
                    window.location.reload();
                  } catch (err) {
                    alert(err.response?.data?.message || 'Error submitting request');
                  }
                }} 
                style={{ flex: 1, padding: 12, background: YELLOW, border: 'none', borderRadius: 99, fontWeight: 700, cursor: 'pointer' }}
              >
                Submit Request
              </button>
            </div>
          </div>
        </div>
      )}
           {/* ===== Req. 42: Withdraw Confirmation Modal ===== */}
      {slotToWithdraw && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div style={{ background: '#fff', padding: 32, borderRadius: 20, width: 400, boxShadow: CARD_SHADOW }}>
            <h3 style={{ marginTop: 0, fontSize: 20, fontWeight: 700 }}>Withdraw Request</h3>
            
            <p style={{ color: '#4B5563', fontSize: 14, marginBottom: 24 }}>
              Are you sure you want to withdraw your request for <strong>{slotToWithdraw.courseCode} ({slotToWithdraw.componentType})</strong>? This action cannot be undone.
            </p>

            <div style={{ display: 'flex', gap: 10 }}>
              <button 
                onClick={() => setSlotToWithdraw(null)} 
                style={{ flex: 1, padding: 12, background: '#F3F4F6', border: 'none', borderRadius: 99, fontWeight: 600, cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button 
                onClick={async () => {
                  try {
                    await scheduleService.withdrawSlotRequest(slotToWithdraw._id);
                    setSlotToWithdraw(null);
                    window.location.reload();
                  } catch (err) {
                    alert(err.response?.data?.message || 'Error withdrawing request');
                  }
                }} 
                style={{ flex: 1, padding: 12, background: '#991B1B', color: '#fff', border: 'none', borderRadius: 99, fontWeight: 700, cursor: 'pointer' }}
              >
                Confirm Withdraw
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Print CSS (Req. 49) */}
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