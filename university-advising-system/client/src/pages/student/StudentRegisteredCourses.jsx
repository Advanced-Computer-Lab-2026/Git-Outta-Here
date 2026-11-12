import React, { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { scheduleService } from '../../services/scheduleService';

const DAYS = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];
const SLOTS = [{ start: '08:15', end: '09:45' }, { start: '10:00', end: '11:30' }, { start: '11:45', end: '13:15' }, { start: '13:45', end: '15:15' }, { start: '15:45', end: '17:15' }];
const UI = { ink: '#171717', muted: '#737373', border: '#e8e6e0', paper: '#ffffff', canvas: '#f7f7f4', yellowStrong: '#e5ce63', yellowDark: '#7b6823', cardShadow: '0 8px 28px rgba(24, 24, 24, 0.045)', font: 'Inter, system-ui, sans-serif' };
const YELLOW_LIGHT = '#fbf5d9';
const BORDER = UI.border;

export default function StudentRegisteredCourses() {
  const { user } = useAuth() || {};
  const studentId = user?.studentId;

  const [courses, setCourses] = useState([]);
  const [totalCH, setTotalCH] = useState(0);
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!studentId) return;
    scheduleService.getRegisteredCourses(studentId).then(r => {
      const d = r.data || r;
      setCourses(d.courses || []);
      setTotalCH(d.totalCreditHours || 0);
      setLoading(false);
    });
  }, [studentId]);

  const loadCourseDetail = async (code) => {
    try {
      const r = await scheduleService.getCourseSlots(studentId, code);
      setSelectedCourse(r.data || r);
    } catch { setSelectedCourse(null); }
  };

  if (loading) return <div style={{ padding: '2rem', color: UI.muted }}>Loading courses...</div>;

  return (
    <div style={{ fontFamily: UI.font, color: UI.ink, paddingBottom: '2rem' }}>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ margin: 0, fontSize: 32, fontWeight: 700 }}>Registered Courses</h1>
        <p style={{ color: UI.muted, fontSize: 15, marginTop: 8 }}>Total: {totalCH} Credit Hours</p>
      </div>

      <div style={{ background: UI.paper, borderRadius: 20, boxShadow: UI.cardShadow, border: `1px solid ${BORDER}`, padding: '24px', marginBottom: 24 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead>
            <tr>
              <th style={{ padding: '12px 16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, fontSize: 11 }}>Code</th>
              <th style={{ padding: '12px 16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, fontSize: 11 }}>Course Name</th>
              <th style={{ padding: '12px 16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, fontSize: 11 }}>Credit Hours</th>
              <th style={{ padding: '12px 16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, fontSize: 11 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {courses.map(c => (
              <tr key={c.courseCode}>
                <td style={{ padding: '16px', borderBottom: `1px solid ${BORDER}`, fontWeight: 600 }}>{c.courseCode}</td>
                <td style={{ padding: '16px', borderBottom: `1px solid ${BORDER}` }}>{c.courseName}</td>
                <td style={{ padding: '16px', borderBottom: `1px solid ${BORDER}` }}>{c.creditHours}</td>
                <td style={{ padding: '16px', borderBottom: `1px solid ${BORDER}` }}>
                  <button onClick={() => loadCourseDetail(c.courseCode)} style={{ background: UI.yellowStrong, padding: '6px 14px', borderRadius: 10, fontWeight: 600, border: 'none', cursor: 'pointer', fontSize: 13 }}>View Slots</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Visual Schedule for Selected Course */}
      {selectedCourse && (
        <div style={{ background: UI.paper, borderRadius: 20, boxShadow: UI.cardShadow, border: `1px solid ${BORDER}`, padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 650 }}>{selectedCourse.courseCode} — Assigned Slots Schedule</h3>
            <button onClick={() => setSelectedCourse(null)} style={{ background: 'none', border: 'none', color: UI.muted, cursor: 'pointer', textDecoration: 'underline' }}>Close</button>
          </div>
          
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr>
                  <th style={{ padding: '12px 16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, fontSize: 11 }}>Day</th>
                  {SLOTS.map((row, idx) => (
                    <th key={idx} style={{ padding: '12px 16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, fontSize: 11 }}>{row.start} – {row.end}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {DAYS.map(d => (
                  <tr key={d}>
                    <td style={{ padding: '12px 16px', borderBottom: `1px solid ${BORDER}`, fontWeight: 650 }}>{d}</td>
                    {SLOTS.map((row, idx) => {
                      const slot = (selectedCourse.slots || []).find(s => s.day === d && s.startTime === row.start && s.endTime === row.end);
                      return (
                        <td key={idx} style={{ padding: '12px 16px', borderBottom: `1px solid ${BORDER}`, borderLeft: `1px solid ${BORDER}`, background: slot ? YELLOW_LIGHT : '#fff', verticalAlign: 'top' }}>
                          {slot && (
                            <>
                              <div style={{ fontWeight: 650, fontSize: 12 }}>{slot.componentType.toUpperCase()}</div>
                              <div style={{ color: UI.muted, fontSize: 11, marginTop: 2 }}>Group {slot.groupNumber}</div>
                              <div style={{ color: UI.muted, fontSize: 11 }}>{slot.room}</div>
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
      )}
    </div>
  );
}