import React, { useEffect, useState } from 'react';
import activitylogService from '../../../services/activitylogService';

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

  if (loading) return <div style={{ color: '#737373', fontSize: 14 }}>Loading schedule history…</div>;
  if (error) return <div style={{ color: '#a12c2c', fontSize: 14 }}>{error}</div>;
  if (logs.length === 0) {
    return <div style={{ color: '#737373', fontSize: 14 }}>No schedule processing or reopening actions recorded yet.</div>;
  }

  const visibleLogs = showAll ? logs : logs.slice(0, 1);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'grid', gap: 10 }}>
        {visibleLogs.map((log, index) => (
          <div
            key={log._id || `${log.action}-${log.actionDate}-${index}`}
            style={{
              border: '1px solid #e8e6e0',
              borderRadius: 12,
              padding: '14px 16px',
              background: index === 0 ? '#faf9f5' : '#ffffff',
              fontSize: 13.5,
              lineHeight: 1.55,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <strong style={{ color: '#171717' }}>
                {log.action === 'PROCESSED' ? 'Processed' : 'Reopened'} · Version {log.scheduleVersion}
              </strong>
              <span style={{ color: '#737373', fontSize: 12.5 }}>{formatDateTime(log.actionDate)}</span>
            </div>
            <div style={{ color: '#393939', marginTop: 4 }}>
              Student ID: <strong>{log.studentId?.studentId || '—'}</strong>
            </div>
            <div style={{ color: '#393939' }}>
              By <strong>{log.userId?.fullName || 'Unknown'}</strong> ({log.userId?.role || '—'}) ·{' '}
              {log.userId?.email || '—'}
            </div>
            {log.reopeningReason && (
              <div style={{ color: '#a12c2c', fontStyle: 'italic', marginTop: 4 }}>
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
            style={{
              padding: '8px 14px',
              border: '1px solid #e8e6e0',
              borderRadius: 10,
              background: '#faf9f5',
              color: '#171717',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {showAll ? 'Show less' : 'Show all'}
          </button>
        </div>
      )}
    </div>
  );
}
