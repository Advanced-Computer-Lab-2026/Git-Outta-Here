import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { studentService } from '../../services/studentService';
import activitylogService from '../../services/activitylogService';
import Table from '../../components/common/Table/Table';
import '../../components/common/StudentFilters/StudentsPageStyles.css';
import './adminStudentDetails.css';
import './StudentScheduleHistoryPage.css';

function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatRole(role) {
  if (!role) return '—';
  return `${role.charAt(0).toUpperCase()}${role.slice(1).toLowerCase()}`;
}

// Requirement 123: processing and reopening history for one student.
export default function StudentScheduleHistoryPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [student, setStudent] = useState(null);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let isCurrent = true;
    setLoading(true);
    setError('');

    Promise.all([
      studentService.getStudentDetails(id),
      activitylogService.getByStudentId(encodeURIComponent(id)),
    ])
      .then(([studentData, logResponse]) => {
        if (!isCurrent) return;
        setStudent(studentData);
        const rawLogs = Array.isArray(logResponse?.data) ? logResponse.data : [];
        setLogs(
          [...rawLogs].sort(
            (a, b) => new Date(b.actionDate || 0).getTime() - new Date(a.actionDate || 0).getTime()
          )
        );
      })
      .catch((err) => {
        if (isCurrent) {
          setError(err.response?.data?.message || 'Could not load scheduling history.');
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [id]);

  const columns = [
    {
      key: 'actionDate',
      title: 'Date',
      nowrap: true,
      render: (value) => formatDateTime(value),
    },
    {
      key: 'action',
      title: 'Event',
      render: (value) => (value === 'PROCESSED' ? 'Processed' : 'Reopened'),
    },
    {
      key: 'scheduleVersion',
      title: 'Version',
      render: (value) => (value != null ? `Version ${value}` : '—'),
    },
    {
      key: 'userId',
      title: 'By',
      render: (value) => (
        <div className="admin-student-history__by">
          <strong>{value?.fullName || 'Unknown'}</strong>
          <span>{formatRole(value?.role)}</span>
        </div>
      ),
    },
    {
      key: 'userEmail',
      title: 'Email',
      render: (_, row) => row.userId?.email || '—',
    },
    {
      key: 'reopeningReason',
      title: 'Reason',
      render: (value) => value || '—',
    },
  ];

  const studentName = student?.fullName || '';
  const studentId = student?.studentId || id;

  return (
    <section className="admin-student-history">
      <div className="admin-student-history__head">
        <div className="admin-student-history__copy">
          <h2>Scheduling history</h2>
          {!loading && !error && (
            <p>{[studentName, studentId].filter(Boolean).join(' · ')}</p>
          )}
        </div>
        <button
          type="button"
          className="admin-student-history__back"
          onClick={() => navigate(`/admin/students/${encodeURIComponent(id)}`)}
        >
          Back to student
        </button>
      </div>

      {loading ? (
        <div className="admin-student-history__state">Loading scheduling history…</div>
      ) : error ? (
        <div className="admin-student-history__state is-error" role="alert">{error}</div>
      ) : (
        <Table
          columns={columns}
          data={logs}
          keyField="_id"
          className="admin-student-history__table sf-table"
          emptyMessage="No schedule processing or reopening actions recorded yet."
        />
      )}
    </section>
  );
}
