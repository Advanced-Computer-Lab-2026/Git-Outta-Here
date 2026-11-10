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

  useEffect(() => {
    if (!studentId) return undefined;
    let isCurrent = true;
    setLoading(true);
    setError('');
    activitylogService
      .getByStudentId(encodeURIComponent(studentId))
      .then((res) => {
        if (isCurrent) setLogs(res.data || []);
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

  return (
    <div style={{ display: 'grid', gap: 10 }}>
      {logs.map((log) => (
        <div
          key={log._id}
          style={{
            border: '1px solid #e5e5e5',
            borderRadius: 10,
            padding: '10px 14px',
            background: '#fff',
            fontSize: 13.5,
            lineHeight: 1.5,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <strong>
              {log.action === 'PROCESSED' ? 'Processed' : 'Reopened'} · Version {log.scheduleVersion}
            </strong>
            <span style={{ color: '#737373' }}>{formatDateTime(log.actionDate)}</span>
          </div>
          <div>
            Student ID: <strong>{log.studentId?.studentId || '—'}</strong>
          </div>
          <div>
            By <strong>{log.userId?.fullName || 'Unknown'}</strong> ({log.userId?.role || '—'}) ·{' '}
            {log.userId?.email || '—'}
          </div>
          {log.reopeningReason && (
            <div style={{ color: '#a12c2c', fontStyle: 'italic' }}>Reason: “{log.reopeningReason}”</div>
          )}
        </div>
      ))}
    </div>
  );
}
