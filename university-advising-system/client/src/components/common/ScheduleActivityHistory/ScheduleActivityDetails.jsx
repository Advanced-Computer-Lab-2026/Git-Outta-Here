import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import activitylogService from '../../../services/activitylogService';
import { formatRoom } from '../../../utils/formatUtils';
import '../ProfileView/AccountProfileView.css';
import '../../schedule/adminSchedule.css';
import './scheduleActivityDetails.css';

const DAYS = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];
const DEFAULT_PERIODS = [
  { start: '08:15', end: '09:45' },
  { start: '10:00', end: '11:30' },
  { start: '11:45', end: '13:15' },
  { start: '13:45', end: '15:15' },
  { start: '15:45', end: '17:15' },
];

const EVENT_LABELS = { PROCESSED: 'Processed', REOPENED: 'Reopened' };

const formatDateTime = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      });
};

const capitalize = (value) => {
  if (!value) return '—';
  return `${value.charAt(0).toUpperCase()}${value.slice(1).toLowerCase()}`;
};

const getInitials = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
};

const getTimeValue = (time) => {
  if (!/^\d{1,2}:\d{2}$/.test(String(time || ''))) return Number.MAX_SAFE_INTEGER;
  const [hours, minutes] = String(time).split(':').map(Number);
  return hours * 60 + minutes;
};

// The weekly calendar as it was when the action happened. Same look as the student details schedule.
function ScheduleCalendar({ slots }) {
  const periods = [...DEFAULT_PERIODS];
  const seen = new Set(periods.map(({ start, end }) => `${start}-${end}`));
  slots.forEach(({ startTime, endTime }) => {
    const key = `${startTime || ''}-${endTime || ''}`;
    if (!seen.has(key)) {
      seen.add(key);
      periods.push({ start: startTime || '', end: endTime || '' });
    }
  });
  periods.sort((a, b) => getTimeValue(a.start) - getTimeValue(b.start));

  const days = [
    ...DAYS,
    ...new Set(slots.map((slot) => slot.day).filter((day) => day && !DAYS.includes(day))),
  ];

  const slotsAt = (day, period) =>
    slots.filter(
      (slot) => slot.day === day && slot.startTime === period.start && slot.endTime === period.end
    );

  return (
    <div className="admin-schedule__table-scroll">
      <table className="admin-schedule__table" aria-label="Schedule at this version">
        <thead>
          <tr>
            <th scope="col" className="admin-schedule__day-heading">Day \ Slot</th>
            {periods.map((period) => (
              <th key={`${period.start}-${period.end}`} scope="col">
                {period.start && period.end ? `${period.start} – ${period.end}` : 'Time unavailable'}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {days.map((day) => {
            const hasSlots = slots.some((slot) => slot.day === day);
            return (
              <tr key={day}>
                <th scope="row" className="admin-schedule__day">{day}</th>
                {!hasSlots ? (
                  <td className="is-day-off" colSpan={periods.length}>
                    <span className="admin-schedule__day-off-label">Free</span>
                  </td>
                ) : (
                  periods.map((period) => {
                    const cellSlots = slotsAt(day, period);
                    return (
                      <td key={`${period.start}-${period.end}`} className={cellSlots.length ? 'is-booked' : undefined}>
                        {cellSlots.map((slot, index) => (
                          <div className="admin-schedule__slot" key={`${slot.courseCode}-${slot.groupNumber}-${index}`}>
                            <strong>{slot.courseCode || '—'}</strong>
                            <span>{capitalize(slot.componentType)}</span>
                            {slot.groupNumber && <span>Group {slot.groupNumber}</span>}
                            {formatRoom(slot.room) && <span>{formatRoom(slot.room)}</span>}
                            {slot.instructor && <span>{slot.instructor}</span>}
                          </div>
                        ))}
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
  );
}

// Req. 123 - one processing or reopening entry: who did it, when, and the schedule version it produced.
export default function ScheduleActivityDetails() {
  const { activityId } = useParams();
  const [activity, setActivity] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    setLoading(true);
    setError('');
    activitylogService
      .getById(activityId)
      .then((response) => {
        if (!response.data?._id) throw new Error('The activity history response was invalid.');
        if (isCurrent) setActivity(response.data);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(
            requestError.response?.data?.message
              || requestError.message
              || 'Could not load activity history details.'
          );
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [activityId, reloadKey]);

  if (loading) {
    return (
      <section className="acct-page">
        <div className="acct-skeleton activity-details__skeleton" aria-busy="true" />
      </section>
    );
  }

  if (error || !activity) {
    return (
      <section className="acct-page">
        <div className="acct-error activity-details__error" role="alert">
          <p>{error || 'Activity history record not found.'}</p>
          <button type="button" className="btn btn--primary" onClick={() => setReloadKey((key) => key + 1)}>
            Try Again
          </button>
        </div>
      </section>
    );
  }

  const student = activity.studentId || {};
  const studentUser = student.user || {};
  const staff = activity.userId || {};
  const snapshot = activity.scheduleSnapshot;
  const slots = Array.isArray(snapshot?.slots) ? snapshot.slots : [];
  const isProcessed = activity.action === 'PROCESSED';

  const fields = [
    { label: 'Student ID', value: student.studentId },
    { label: 'Schedule version', value: activity.scheduleVersion != null ? `Version ${activity.scheduleVersion}` : null },
    { label: 'Date', value: formatDateTime(activity.actionDate) },
    { label: 'Performed by', value: staff.fullName },
    { label: 'Staff email', value: staff.email },
    { label: 'Role', value: staff.role ? capitalize(staff.role) : null },
  ];

  const scheduleTitle = [
    snapshot?.studyGroup != null ? `Group ${snapshot.studyGroup}` : null,
    snapshot?.term || null,
  ].filter(Boolean).join(' · ');

  return (
    <section className="acct-page">
      <article className="acct-card">
        <div className="acct-identity acct-identity--in-card">
          <div className="acct-identity__avatar" aria-hidden="true">{getInitials(studentUser.fullName)}</div>
          <div className="acct-identity__copy activity-details__identity-copy">
            <div className="activity-details__name-row">
              <h3 className="acct-identity__name">{studentUser.fullName || 'Unknown student'}</h3>
              <span className={`acct-status ${isProcessed ? 'acct-status--active' : 'activity-details__status--reopened'}`}>
                <span className="acct-status__dot" aria-hidden="true" />
                {EVENT_LABELS[activity.action] || activity.action}
              </span>
            </div>
            <p className="acct-identity__meta">{studentUser.email || '—'}</p>
          </div>
        </div>

        <div className="acct-tabs" role="tablist" aria-label="Activity sections">
          <button type="button" role="tab" aria-selected="true" className="acct-tab is-active is-fixed">
            Activity details
          </button>
        </div>

        <div role="tabpanel" className="acct-panel">
          <dl className="acct-grid">
            {fields.map((field) => (
              <div key={field.label} className="acct-field">
                <dt className="acct-label">{field.label}</dt>
                <dd className="acct-value">{field.value || '—'}</dd>
              </div>
            ))}
            {!isProcessed && (
              <div className="acct-field activity-details__reason">
                <dt className="acct-label">Reopening reason</dt>
                <dd className="acct-value">{activity.reopeningReason || '—'}</dd>
              </div>
            )}
          </dl>
        </div>
      </article>

      <div className="admin-schedule acct-schedule">
        <section className="admin-schedule__calendar-card acct-schedule__card" aria-label="Schedule at this version">
          <div className="activity-details__schedule-head">
            <h3 className="admin-schedule__calendar-title">{scheduleTitle || 'Schedule'}</h3>
          </div>
          {snapshot?.isFallback && (
            <p className="activity-details__note">
              This entry predates saved schedule snapshots. The schedule shown is the only one kept for this version.
            </p>
          )}
          {!snapshot ? (
            <p className="activity-details__empty">No schedule was saved for this entry.</p>
          ) : slots.length === 0 ? (
            <p className="activity-details__empty">This schedule version had no course slots.</p>
          ) : (
            <ScheduleCalendar slots={slots} />
          )}
        </section>
      </div>
    </section>
  );
}
