import React, { useEffect, useState } from 'react';
import activitylogService from '../../../services/activitylogService';

import './ScheduleHistory.css';
const formatDateTime = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString();
};

// Requirement 123: schedule processing & reopening history for ONE selected student.
// Each entry: student ID, action, schedule version, staff full name / GUC email / role,
// date & time, and reopening reason when applicable.
export default function ScheduleHistory({ studentId }) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    if (!studentId) return undefined;
    let isCurrent = true;
    setLoading(true);
    setError('');
    setShowAll(false);
    activitylogService
      .getByStudentId(encodeURIComponent(studentId))
      .then((res) => {
        if (!isCurrent) return;
        const rawLogs = Array.isArray(res.data) ? res.data : [];
        const sorted = [...rawLogs].sort(
          (a, b) => new Date(b.actionDate || 0).getTime() - new Date(a.actionDate || 0).getTime()
        );
        setLogs(sorted);
      })
      .catch((err) => {
        if (isCurrent) setError(err.response?.data?.message || 'Could not load schedule history.');
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [studentId]);

  if (loading) return <div className="schedule-history__div-1">Loading schedule history…</div>;
  if (error) return <div className="schedule-history__div-2">{error}</div>;
  if (logs.length === 0) {
    return <div className="schedule-history__div-1">No schedule processing or reopening actions recorded yet.</div>;
  }

  const visibleLogs = showAll ? logs : logs.slice(0, 1);

  return (
    <div className="schedule-history__div-3">
      <div className="schedule-history__div-4">
        {visibleLogs.map((log, index) => (
          <div
            key={log._id || `${log.action}-${log.actionDate}-${index}`}
            className="schedule-history__div-5" style={{ '--background': index === 0 ? '#faf9f5' : '#ffffff' }}
          >
            <div className="schedule-history__div-6">
              <strong className="schedule-history__strong-1">
                {log.action === 'PROCESSED' ? 'Processed' : 'Reopened'} · Version {log.scheduleVersion}
              </strong>
              <span className="schedule-history__span-1">{formatDateTime(log.actionDate)}</span>
            </div>
            <div className="schedule-history__div-7">
              Student ID: <strong>{log.studentId?.studentId || '—'}</strong>
            </div>
            <div className="schedule-history__div-8">
              By <strong>{log.userId?.fullName || 'Unknown'}</strong> ({log.userId?.role || '—'}) ·{' '}
              {log.userId?.email || '—'}
            </div>
            {log.reopeningReason && (
              <div className="schedule-history__div-9">
                Reason: “{log.reopeningReason}”
              </div>
            )}
          </div>
        ))}
      </div>

      {logs.length > 1 && (
        <div>
          <button
            type="button"
            onClick={() => setShowAll((prev) => !prev)}
            className="schedule-history__button-1"
          >
            {showAll ? 'Show less' : 'Show all'}
          </button>
        </div>
      )}
    </div>
  );
}
