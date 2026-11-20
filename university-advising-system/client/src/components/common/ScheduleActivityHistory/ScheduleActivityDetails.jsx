import React, { useEffect, useState } from 'react';
import { formatRoom } from '../../../utils/formatUtils';
import { useParams } from 'react-router-dom';
import activitylogService from '../../../services/activitylogService';
import '../../../pages/administrator/adminUsers.css';
import '../ProfileView/ProfileView.css';
import './scheduleActivityHistory.css';

const DAYS = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];
const DEFAULT_PERIODS = [
  { start: '08:15', end: '09:45' },
  { start: '10:00', end: '11:30' },
  { start: '11:45', end: '13:15' },
  { start: '13:45', end: '15:15' },
  { start: '15:45', end: '17:15' },
];

const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
};

const formatRole = (role) => {
  if (!role) return '—';
  return `${role.charAt(0).toUpperCase()}${role.slice(1).toLowerCase()}`;
};

const formatAction = (action) => (action === 'PROCESSED' ? 'Processed' : 'Reopened');

const formatComponent = (component) => {
  if (!component) return '—';
  return `${component.charAt(0).toUpperCase()}${component.slice(1).toLowerCase()}`;
};

function ActionStatus({ action }) {
  const isProcessed = action === 'PROCESSED';
  return (
    <span className={`admin-users__status${isProcessed ? ' is-active' : ' is-inactive'}`}>
      <span aria-hidden="true" />
      {formatAction(action)}
    </span>
  );
}

function getTimeValue(time) {
  if (!/^\d{1,2}:\d{2}$/.test(String(time || ''))) return Number.MAX_SAFE_INTEGER;
  const [hours, minutes] = String(time || '').split(':').map(Number);
  return hours * 60 + minutes;
}

function ScheduleCalendar({ slots }) {
  const periods = [...DEFAULT_PERIODS];
  const seenPeriods = new Set(periods.map(({ start, end }) => `${start}-${end}`));
  slots.forEach(({ startTime, endTime }) => {
    const key = `${startTime || ''}-${endTime || ''}`;
    if (!seenPeriods.has(key)) {
      seenPeriods.add(key);
      periods.push({ start: startTime || '', end: endTime || '' });
    }
  });
  periods.sort((a, b) => getTimeValue(a.start) - getTimeValue(b.start));

  const days = [
    ...DAYS,
    ...new Set(slots.map((slot) => slot.day).filter((day) => day && !DAYS.includes(day))),
  ];

  return (
    <div>
      <div className="admin-activity-details__calendar-scroll">
        <table className="admin-activity-details__calendar">
          <thead>
            <tr>
              <th className="admin-activity-details__day">Day</th>
              {periods.map((period) => (
                <th key={`${period.start}-${period.end}`}>
                  {period.start && period.end ? `${period.start} – ${period.end}` : 'Time unavailable'}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {days.map((day) => {
              const occupied = periods
                .map((period, index) => slots.some((slot) =>
                  slot.day === day
                  && slot.startTime === period.start
                  && slot.endTime === period.end
                ) ? index : -1)
                .filter((index) => index >= 0);
              const lastOccupied = occupied.length ? occupied[occupied.length - 1] : -1;
              const hasSlots = occupied.length > 0;

              return (
                <tr key={day}>
                  <th scope="row" className="admin-activity-details__day">{day}</th>
                  {!hasSlots ? (
                    <td className="is-day-off" colSpan={periods.length}>
                      <span className="admin-activity-details__day-off-label">Free</span>
                    </td>
                  ) : (
                    periods.map((period, index) => {
                      const periodSlots = slots.filter((slot) =>
                        slot.day === day
                        && slot.startTime === period.start
                        && slot.endTime === period.end
                      );
                      const isGap = periodSlots.length === 0 && index < lastOccupied;
                      return (
                        <td
                          key={`${period.start}-${period.end}`}
                          className={periodSlots.length ? 'is-booked' : isGap ? 'is-gap' : ''}
                        >
                          {periodSlots.length ? (
                            periodSlots.map((slot, slotIndex) => (
                              <div
                                className="admin-activity-details__slot"
                                key={`${slot.courseCode || 'slot'}-${slot.groupNumber || ''}-${slotIndex}`}
                              >
                                <strong>{slot.courseCode || '—'}</strong>
                                <span>{formatComponent(slot.componentType)}</span>
                                {slot.groupNumber && <span>Group {slot.groupNumber}</span>}
                                {formatRoom(slot.room) && <span>{formatRoom(slot.room)}</span>}
                                {slot.instructor && <span>{slot.instructor}</span>}
                              </div>
                            ))
                          ) : null}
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
      <p className="admin-activity-details__calendar-legend">
        Yellow cells = classes · darker yellow = free gap · white = day off
      </p>
    </div>
  );
}

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return parts.length === 1
    ? parts[0].charAt(0).toUpperCase()
    : `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

export default function ScheduleActivityDetails() {
  const { activityId } = useParams();
  const [activity, setActivity] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let currentRequest = true;
    const loadActivity = async () => {
      setLoading(true);
      setError('');
      try {
        const response = await activitylogService.getById(activityId);
        if (!response.data?._id) {
          throw new Error('The activity history response was invalid.');
        }
        if (currentRequest) setActivity(response.data);
      } catch (requestError) {
        if (currentRequest) {
          setError(
            requestError.response?.data?.message
            || requestError.message
            || 'Could not load activity history details.'
          );
        }
      } finally {
        if (currentRequest) setLoading(false);
      }
    };

    loadActivity();
    return () => {
      currentRequest = false;
    };
  }, [activityId, reloadKey]);

  const pageHeading = (
    <header className="profile-page__heading">
      <div className="profile-page__heading-row">
        <div className="profile-page__heading-copy">
          <p className="profile-page__eyebrow">Overview</p>
          <h2 className="profile-page__title">Schedule History Details</h2>
        </div>
      </div>
    </header>
  );

  if (loading) {
    return (
      <div className="profile-page admin-activity-details">
        {pageHeading}
        <div className="admin-users__loading">Loading activity details…</div>
      </div>
    );
  }

  if (error || !activity) {
    return (
      <div className="profile-page admin-activity-details">
        {pageHeading}
        <div className="admin-activity-history__error" role="alert">
          {error || 'Activity history record not found.'}
        </div>
        <button type="button" className="admin-users__clear" onClick={() => setReloadKey((key) => key + 1)}>
          Try Again
        </button>
      </div>
    );
  }

  const student = activity.studentId || {};
  const studentUser = student.user || {};
  const staff = activity.userId || {};
  const snapshot = activity.scheduleSnapshot;
  const slots = Array.isArray(snapshot?.slots) ? snapshot.slots : [];

  const detailItems = [
    { label: 'Student ID', value: student.studentId },
    { label: 'Staff Member', value: staff.fullName },
    { label: 'Staff Email', value: staff.email },
    { label: 'Role', value: formatRole(staff.role) },
    { label: 'Schedule Version', value: activity.scheduleVersion },
    { label: 'Action Date', value: formatDate(activity.actionDate) },
  ];

  return (
    <div className="profile-page admin-activity-details">
      {pageHeading}
      <article className="profile-dossier">
        <div className="profile-dossier__stripe" aria-hidden="true" />
        <div className="profile-dossier__header">
          <div className="profile-dossier__identity">
            <div className="profile-dossier__avatar" aria-hidden="true">
              {getInitials(studentUser.fullName)}
            </div>
            <div className="profile-dossier__identity-copy">
              <h3 className="profile-dossier__name">{studentUser.fullName || 'Unknown student'}</h3>
              <p className="profile-dossier__email">{studentUser.email || 'Student email unavailable'}</p>
            </div>
          </div>
          <div className="profile-dossier__chips">
            <ActionStatus action={activity.action} />
          </div>
        </div>
        <div className="profile-dossier__section">
          <h4 className="profile-dossier__section-title">Activity Details</h4>
          <dl className="profile-dossier__grid">
            {detailItems.map(({ label, value }) => (
              <div className="profile-dossier__field" key={label}>
                <dt className="profile-dossier__label">{label}</dt>
                <dd className="profile-dossier__value">{value ?? '—'}</dd>
              </div>
            ))}
            <div className="profile-dossier__field admin-activity-details__reason">
              <dt className="profile-dossier__label">Reopening Reason</dt>
              <dd className="profile-dossier__value">{activity.reopeningReason || '—'}</dd>
            </div>
          </dl>
        </div>
      </article>

      <article className="profile-dossier">
        <div className="profile-dossier__stripe" aria-hidden="true" />
        <div className="profile-dossier__section">
          <div className="admin-activity-details__schedule-heading">
            <div>
              <h4 className="profile-dossier__section-title">Schedule</h4>
              <p>
                {snapshot?.term || 'Academic term unavailable'}
                {snapshot?.studyGroup ? ` · Study Group ${snapshot.studyGroup}` : ''}
              </p>
            </div>
          </div>
          {snapshot?.isFallback && (
            <p className="admin-activity-details__fallback-note">
              This record predates saved schedule snapshots; showing the only retained schedule with this version from before the action.
            </p>
          )}
          {!snapshot ? (
            <p className="admin-activity-details__empty">
              No schedule snapshot is available for this history entry.
            </p>
          ) : slots.length === 0 ? (
            <p className="admin-activity-details__empty">
              No course slots were recorded for this schedule version.
            </p>
          ) : (
            <ScheduleCalendar slots={slots} />
          )}
        </div>
      </article>
    </div>
  );
}
