import React, { useEffect, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import TemplateGrid from '../../components/schedule/TemplateGrid';
import { useAuth } from '../../hooks/useAuth';
import { scheduleService } from '../../services/scheduleService';
import { formatRoom } from '../../utils/formatUtils';
import '../../components/common/ProfileView/AccountProfileView.css';
import '../../components/schedule/adminSchedule.css';
import '../../pages/administrator/adminOfferings.css';
import '../../components/schedule/scheduleTemplate.css';
import './StudentRegisteredCourseSlots.css';
import useCourseNames, { normalizeCourseCode } from '../../hooks/useCourseNames';

const UI = {
  ink: '#171717',
  font: 'Inter Tight, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
};

const TYPE_LABELS = { lecture: 'Lecture', tutorial: 'Tutorial', lab: 'Lab' };
const typeOf = (slot) => String(slot.componentType || slot.type || '').toLowerCase();

// Req. 33: one registered course, with every lecture, tutorial and lab group of its offering in the active term.
// The cards match the advisor's "Available slots" in the advising schedule builder (code, name, type and group,
// room). Read-only: no seat counts, and the student's own slots are not singled out.
function SlotCard({ slot }) {
  const type = typeOf(slot);
  const courseNames = useCourseNames(!slot.courseName);
  const name = slot.courseName || courseNames.get(normalizeCourseCode(slot.courseCode));
  return (
    <div className={`admin-slot-schedule__card is-${type}`}>
      <div className="admin-slot-schedule__card-header">
        <strong className="admin-slot-schedule__card-title">{slot.courseCode}</strong>
      </div>
      {name && <span className="admin-slot-schedule__meta schedule-slots__slot-name">{name}</span>}
      <span className="admin-slot-schedule__meta">{TYPE_LABELS[type] || type} · Group {slot.groupNumber}</span>
      <span className="admin-slot-schedule__meta">{formatRoom(slot.room) || 'TBD'}</span>
    </div>
  );
}

export default function StudentRegisteredCourseSlots() {
  const { user } = useAuth() || {};
  const studentId = user?.studentId;
  const { courseCode } = useParams();
  const location = useLocation();

  const decodedCode = decodeURIComponent(courseCode || '').trim();
  const courseState = location.state?.course || null;

  const [data, setData] = useState(null);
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

    scheduleService
      .getCourseSlots(studentId, decodedCode)
      .then((res) => {
        if (isMounted) setData(res?.data || res || null);
      })
      .catch((err) => {
        if (isMounted) setError(err?.response?.data?.message || err?.message || 'Failed to load course slots.');
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [studentId, decodedCode]);

  const courseCodeDisplay = data?.courseCode || courseState?.courseCode || decodedCode;
  const creditHours = data?.creditHours || courseState?.creditHours;
  const cardTitle = [courseCodeDisplay, creditHours ? `${creditHours} Credit Hours` : ''].filter(Boolean).join(' · ');
  const slots = Array.isArray(data?.slots) ? data.slots : [];

  return (
    <div
      className="admin-schedule weekly-schedule-page acct-page acct-schedule student-registered-course-slots__div-1"
      style={{ '--font-family': UI.font, '--color': UI.ink }}
    >
      {loading ? (
        <div className="admin-schedule__state">Loading course slots…</div>
      ) : error ? (
        <div className="admin-schedule__state is-error">{error}</div>
      ) : (
        <section className="admin-schedule__calendar-card weekly-schedule-print-target acct-schedule__card template-builder__grid">
          <h3 className="admin-schedule__calendar-title student-registered-course-slots__h3-1">{cardTitle}</h3>
          {slots.length === 0 && (
            <p className="student-registered-course-slots__note">
              {`This course has no published slots${data?.term ? ` in ${data.term}` : ''}.`}
            </p>
          )}
          {slots.length > 0 && (
            <TemplateGrid
              slots={slots}
              renderSlot={(slot) => <SlotCard slot={slot} />}
              ariaLabel={`Groups of ${courseCodeDisplay}`}
            />
          )}
        </section>
      )}
    </div>
  );
}
