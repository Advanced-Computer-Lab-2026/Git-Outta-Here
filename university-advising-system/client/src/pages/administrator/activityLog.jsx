import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import activitylogService from '../../services/activitylogService';
import Filter from '../../components/common/Filter/Filter';
import SearchBar from '../../components/common/SearchBar/SearchBar';
import './adminStudents.css'; // Reusing your exact CSS

const displayDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
};

function DetailField({ label, value }) {
  return (
    <div className="admin-student-details__field">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

export default function ActivityLog() {
  const navigate = useNavigate();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [filters, setFilters] = useState({
    action: '',
    dateRange: 'all',
  });

  useEffect(() => {
    const fetchLogs = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await activitylogService.getAll();
        setLogs(res.data || []);
      } catch (err) {
        setError(err.response?.data?.message || 'Could not load activity history.');
      } finally {
        setLoading(false);
      }
    };
    fetchLogs();
  }, []);

  // Client-side filtering & search
  const filteredLogs = logs.filter((log) => {
    if (filters.action && log.action !== filters.action) return false;

    if (filters.dateRange !== 'all') {
      const logDate = new Date(log.actionDate);
      const diffDays = Math.ceil(Math.abs(new Date() - logDate) / (1000 * 60 * 60 * 24));
      if (filters.dateRange === 'today' && diffDays > 1) return false;
      if (filters.dateRange === 'week' && diffDays > 7) return false;
      if (filters.dateRange === 'month' && diffDays > 30) return false;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const studentId = log.studentId?.studentId?.toLowerCase() || '';
      const studentName = log.studentId?.user?.fullName?.toLowerCase() || '';
      const staffName = log.userId?.fullName?.toLowerCase() || '';
      const staffEmail = log.userId?.email?.toLowerCase() || '';
      return (
        studentId.includes(q) ||
        studentName.includes(q) ||
        staffName.includes(q) ||
        staffEmail.includes(q)
      );
    }
    return true;
  });

  if (loading) {
    return <div className="admin-student-details__state">Loading activity history…</div>;
  }

  if (error) {
    return (
      <div className="admin-student-details__state" role="alert">
        {error}
      </div>
    );
  }

  return (
    <div className="admin-student-details">
      {/* HEADING */}
      <header className="admin-students__heading" style={{ padding: 0 }}>
  
        <h2>Activity History</h2>
      </header>

      {/* FILTERS - Using the same grid layout as your filters */}
      <div
        className="admin-students__filters"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
          gap: '16px',
          marginBottom: '24px',
        }}
      >
        <div className="admin-students__search">
          <label>Search</label>
          <SearchBar
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Student ID, Staff Name, or Email"
          />
        </div>
        <Filter
          label="Action"
          options={[
            { label: 'All Actions', value: '' },
            { label: 'Processed', value: 'PROCESSED' },
            { label: 'Reopened', value: 'REOPENED' },
          ]}
          selected={filters.action}
          onChange={(val) => setFilters((prev) => ({ ...prev, action: val }))}
        />
        <Filter
          label="Date Range"
          options={[
            { label: 'All Time', value: 'all' },
            { label: 'Today', value: 'today' },
            { label: 'Last 7 Days', value: 'week' },
            { label: 'Last 30 Days', value: 'month' },
          ]}
          selected={filters.dateRange}
          onChange={(val) => setFilters((prev) => ({ ...prev, dateRange: val }))}
        />
      </div>

      {/* LIST OF LOGS */}
      {filteredLogs.length === 0 ? (
        <div className="admin-student-details__state">No activity records found.</div>
      ) : (
        filteredLogs.map((log) => (
          <section key={log._id} className="admin-student-details__card">
            {/* LEFT PANEL: LOG DETAILS */}
            <div className="admin-student-details__left">
              <div className="admin-student-details__hero">
                <div className="admin-student-details__hero-copy">
                  <h2>{log.action}</h2>
                  <p className="admin-student-details__email">
                    Version {log.scheduleVersion} • {displayDate(log.actionDate)}
                  </p>
                  <div className="admin-student-details__badges">
                    <span
                      className={`admin-student-details__badge ${
                        log.action === 'PROCESSED'
                          ? 'admin-student-details__badge--yellow'
                          : ''
                      }`}
                    >
                      {log.action}
                    </span>
                  </div>
                </div>
              </div>

              <section className="admin-student-details__section">
                <dl className="admin-student-details__grid">
                  <DetailField
                    label="Staff Member"
                    value={log.userId?.fullName || 'Unknown'}
                  />
                  <DetailField
                    label="Staff Email"
                    value={log.userId?.email || '—'}
                  />
                  <DetailField
                    label="Staff Role"
                    value={log.userId?.role || '—'}
                  />
                </dl>
              </section>

              {log.reopeningReason && (
                <section className="admin-student-details__advisor">
                  <h3>Reopening Reason</h3>
                  <p style={{ color: '#a12c2c', fontStyle: 'italic' }}>
                    "{log.reopeningReason}"
                  </p>
                </section>
              )}
            </div>

            {/* RIGHT PANEL: STUDENT DETAILS */}
            <section className="admin-student-details__schedule-panel">
              <h3>Affected Student</h3>
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '16px',
                  marginTop: '16px',
                }}
              >
                <div>
                  <div
                    style={{
                      fontSize: '12px',
                      color: '#737373',
                      fontWeight: 550,
                      marginBottom: '4px',
                    }}
                  >
                    Student Name
                  </div>
                  <div style={{ fontSize: '16px', fontWeight: 650 }}>
                    {log.studentId?.user?.fullName || 'Unknown Student'}
                  </div>
                </div>
                <div>
                  <div
                    style={{
                      fontSize: '12px',
                      color: '#737373',
                      fontWeight: 550,
                      marginBottom: '4px',
                    }}
                  >
                    Student ID
                  </div>
                  <div style={{ fontSize: '14px', fontWeight: 550 }}>
                    {log.studentId?.studentId || '—'}
                  </div>
                </div>
                <button
                  onClick={() =>
                    navigate(`/coordinator/students/${log.studentId?._id}`)
                  }
                  style={{
                    marginTop: '12px',
                    padding: '10px 16px',
                    border: '1px solid #171717',
                    borderRadius: '11px',
                    background: '#171717',
                    color: '#fff',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  View Student Profile
                </button>
              </div>
            </section>
          </section>
        ))
      )}
    </div>
  );
}