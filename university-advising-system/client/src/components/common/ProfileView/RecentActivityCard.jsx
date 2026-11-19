import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import activitylogService from '../../../services/activitylogService';
import './RecentActivityCard.css';

const MAX_ROWS = 5;

// Same wording and date format as the Activity History page.
const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
};

function formatAction(action) {
  return action === 'PROCESSED' ? 'Processed' : 'Reopened';
}

/**
 * "Recent Activity" card for the coordinator and administrator profiles.
 * Shows the latest five schedule activity entries. "View all" opens the Activity History page
 * for the same role, and a row opens that entry's details.
 */
export default function RecentActivityCard({ basePath }) {
  const navigate = useNavigate();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let isCurrent = true;

    activitylogService
      .getAll()
      .then((response) => {
        if (!isCurrent) return;
        const list = Array.isArray(response?.data) ? response.data : [];
        // The server returns newest first; keep the first five.
        setLogs(list.slice(0, MAX_ROWS));
      })
      .catch((err) => {
        if (isCurrent) setError(err.response?.data?.message || 'Could not load recent activity.');
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, []);

  const openEntry = (id) => {
    if (id) navigate(`${basePath}/activity/${id}`);
  };

  return (
    <section className="act-card" aria-label="Recent Activity">
      <div className="act-card__head">
        <h3 className="act-card__title">Recent Activity</h3>
        {!loading && !error && (
          <Link className="act-card__view-all" to={`${basePath}/activity`}>
            View all
          </Link>
        )}
      </div>

      {error ? (
        <p className="act-card__state act-card__state--error" role="alert">{error}</p>
      ) : loading ? (
        <p className="act-card__state">Loading activity...</p>
      ) : logs.length === 0 ? (
        <p className="act-card__state">No schedule activity has been recorded yet.</p>
      ) : (
        <div className="act-card__scroll">
          <table className="act-card__table">
            <thead>
              <tr>
                <th scope="col">Student</th>
                <th scope="col">Student ID</th>
                <th scope="col">Staff Member</th>
                <th scope="col">Action</th>
                <th scope="col">Action Date</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr
                  key={log._id}
                  className="is-clickable"
                  tabIndex={0}
                  aria-label={`View activity for ${log.studentId?.user?.fullName || 'student'}`}
                  onClick={(event) => {
                    if (event.target.closest('a, button')) return;
                    openEntry(log._id);
                  }}
                  onKeyDown={(event) => {
                    if (event.target !== event.currentTarget) return;
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      openEntry(log._id);
                    }
                  }}
                >
                  <td>{log.studentId?.user?.fullName || 'Unknown student'}</td>
                  <td>{log.studentId?.studentId || '—'}</td>
                  <td>{log.userId?.fullName || 'Unknown'}</td>
                  <td>{formatAction(log.action)}</td>
                  <td>{formatDate(log.actionDate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
