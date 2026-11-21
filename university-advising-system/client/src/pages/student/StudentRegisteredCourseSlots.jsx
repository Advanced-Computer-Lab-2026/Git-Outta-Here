import React, { useEffect, useState } from 'react';
import ScheduleGrid from '../../components/schedule/ScheduleGrid';
import { useLocation, useParams } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { scheduleService } from '../../services/scheduleService';
import '../../components/common/ProfileView/AccountProfileView.css';
import '../../components/schedule/adminSchedule.css';

import './StudentRegisteredCourseSlots.css';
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

  const courseCodeDisplay = courseInfo?.courseCode || decodedCode;
  const courseNameDisplay = courseInfo?.courseName || slots[0]?.courseName || '';
  const cardTitle = [
    courseNameDisplay || courseCodeDisplay,
    courseInfo?.creditHours ? `${courseInfo.creditHours} Credit Hours` : '',
  ].filter(Boolean).join(' · ');

  return (
    <div
      className="admin-schedule weekly-schedule-page acct-page acct-schedule student-registered-course-slots__div-1"
      style={{ '--font-family': UI.font, '--color': UI.ink }}
    >
      {loading ? (
        <div className="admin-schedule__state">Loading schedule…</div>
      ) : error ? (
        <div className="admin-schedule__state is-error">{error}</div>
      ) : (
        <section className="admin-schedule__calendar-card weekly-schedule-print-target acct-schedule__card">
          <h3 className="admin-schedule__calendar-title student-registered-course-slots__h3-1">{cardTitle}</h3>
          <ScheduleGrid slots={slots} ariaLabel={`Weekly schedule for ${courseCodeDisplay}`} />
        </section>
      )}
    </div>
  );
}
