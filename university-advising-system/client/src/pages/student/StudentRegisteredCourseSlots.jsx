import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { scheduleService } from '../../services/scheduleService';
import '../../components/schedule/adminSchedule.css';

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

export default function StudentRegisteredCourseSlots() {
  const { user } = useAuth() || {};
  const studentId = user?.studentId;
  const { courseCode } = useParams();
  const location = useLocation();

  const decodedCode = decodeURIComponent(courseCode || '').trim();
  const courseState = location.state?.course || null;

  const [slots, setSlots] = useState([]);
  const [courseInfo, setCourseInfo] = useState(courseState);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!studentId || !decodedCode) {
      setLoading(false);
      return;
    }

    let isMounted = true;
    setLoading(true);
    setError('');

    Promise.all([
      scheduleService.getCourseSlots(studentId, decodedCode).catch((err) => {
        console.error('Error fetching course slots:', err);
        return { data: { slots: [] } };
      }),
      !courseState
        ? scheduleService.getRegisteredCourses(studentId).catch(() => ({ data: { courses: [] } }))
        : Promise.resolve(null),
    ])
      .then(([slotRes, regRes]) => {
        if (!isMounted) return;

        const slotData = slotRes?.data || slotRes || {};
        const loadedSlots = Array.isArray(slotData.slots) ? slotData.slots : [];
        setSlots(loadedSlots);

        if (regRes) {
          const regData = regRes?.data || regRes || {};
          const matchedCourse = (regData.courses || []).find(
            (c) =>
              (c.courseCode || '').replace(/\s+/g, '').toUpperCase() ===
              decodedCode.replace(/\s+/g, '').toUpperCase()
          );
          if (matchedCourse) {
            setCourseInfo(matchedCourse);
          }
        }
      })
      .catch((err) => {
        if (isMounted) {
          setError(err?.response?.data?.message || err?.message || 'Failed to load course slots.');
        }
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [studentId, decodedCode, courseState]);

  const dayHasSlots = useMemo(() => {
    const map = {};
    DAYS.forEach((day) => {
      map[day] = slots.some((s) => s.day === day);
    });
    return map;
  }, [slots]);

  const slotFor = (day, rowStart, rowEnd) =>
    slots.find((s) => s.day === day && s.startTime === rowStart && s.endTime === rowEnd);

  const courseCodeDisplay = courseInfo?.courseCode || decodedCode;
  const courseNameDisplay = courseInfo?.courseName || slots[0]?.courseName || '';
  const subtitle = courseNameDisplay
    ? `${courseNameDisplay}${courseInfo?.creditHours ? ` · ${courseInfo.creditHours} Credit Hours` : ''}`
    : 'Assigned Course Timetable';

  return (
    <div
      className="admin-schedule weekly-schedule-page"
      style={{ fontFamily: UI.font, color: UI.ink, paddingBottom: '2rem' }}
    >
      <header className="admin-schedule__heading weekly-schedule-header no-print">
        <div className="weekly-schedule-header__copy">
          <p className="admin-schedule__eyebrow">Academic</p>
          <h1 className="admin-schedule__title">{courseCodeDisplay}</h1>
          <div className="weekly-schedule-header__meta">
            <p className="admin-schedule__subtitle">{subtitle}</p>
          </div>
        </div>
      </header>

      {loading ? (
        <div className="admin-schedule__state">Loading schedule…</div>
      ) : error ? (
        <div className="admin-schedule__state is-error">{error}</div>
      ) : (
        <section className="admin-schedule__calendar-card weekly-schedule-print-target">
          <h3 className="admin-schedule__calendar-title">Weekly Calendar</h3>
          <div className="admin-schedule__table-scroll">
            <table className="admin-schedule__table" aria-label={`Weekly schedule for ${courseCodeDisplay}`}>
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
                                  <span>{slot.room}</span>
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
      )}
    </div>
  );
}
