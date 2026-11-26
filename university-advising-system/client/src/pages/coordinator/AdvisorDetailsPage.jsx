import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import coordinatorService from '../../services/coordinatorService';
import Table from '../../components/common/Table/Table';
import StatusText, { workflowStatusTone } from '../../components/common/StatusText/StatusText';
import { useActiveTermName } from '../../components/common/ProfileView/AccountProfileView';
import { formatStudentType } from '../../utils/formatUtils';
import '../../components/common/ProfileView/AccountProfileView.css';
import '../administrator/adminStudentDetails.css';

// Advisor details (Req. 11, 12, 14): the same account card as the advisor's own profile page, with the
// students assigned to this advisor under it.

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

function displayDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function AdvisorDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const termName = useActiveTermName();

  const [advisor, setAdvisor] = useState(null);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let isCurrent = true;
    setLoading(true);
    setError('');
    Promise.all([coordinatorService.getAdvisors(), coordinatorService.getStudents()])
      .then(([advisorList, studentList]) => {
        if (!isCurrent) return;
        const found = advisorList.find((item) => String(item._id) === String(id));
        if (!found) {
          setError('Advisor not found.');
          return;
        }
        setAdvisor(found);
        // The students list names the advisor by full name.
        // Deactivated student accounts are not listed for the coordinator.
        setStudents(studentList.filter((student) => student.advisor === found.user?.fullName
          && String(student.accountStatus || '').toUpperCase() !== 'INACTIVE'));
      })
      .catch((err) => {
        if (isCurrent) setError(err.response?.data?.message || 'Could not load this advisor. Please try again.');
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [id]);

  if (loading) {
    return (
      <section className="acct-page">
        <div className="acct-skeleton administrator-student-details-page__div-1" aria-busy="true"/>
      </section>
    );
  }

  if (error || !advisor) {
    return (
      <section className="acct-page">
        <div className="acct-error" role="alert">{error || 'Advisor not found.'}</div>
      </section>
    );
  }

  const isActive = advisor.status === 'ACTIVE' && advisor.user?.status === 'ACTIVE';

  const columns = [
    { key: 'fullName', title: 'Full Name' },
    { key: 'gucEmail', title: 'Email' },
    { key: 'studentId', title: 'Student ID' },
    { key: 'studentType', title: 'Student Type', render: (value) => formatStudentType(value) },
    {
      key: 'workflowStatus',
      title: 'Workflow Status',
      render: (value) => (value ? <StatusText tone={workflowStatusTone(value)}>{value}</StatusText> : '—'),
    },
  ];

  return (
    <section className="acct-page">
      <article className="acct-card">
        <div className="acct-identity acct-identity--in-card">
          <div className="acct-identity__avatar" aria-hidden="true">
            {getInitials(advisor.user?.fullName)}
          </div>
          <div className="acct-identity__copy admin-student-details__identity-copy">
            <div className="admin-student-details__name-row">
              <h3 className="acct-identity__name">{advisor.user?.fullName || '—'}</h3>
              <span className={`acct-status ${isActive ? 'acct-status--active' : 'acct-status--danger'}`}>
                <span className="acct-status__dot" aria-hidden="true"/>
                {isActive ? 'Active' : 'Inactive'}
              </span>
            </div>
            <p className="acct-identity__meta">{advisor.user?.email || '—'}</p>
          </div>
        </div>

        <div className="acct-tabs" role="tablist" aria-label="Advisor sections">
          <button type="button" role="tab" aria-selected="true" aria-controls="acct-tabpanel" className="acct-tab is-active">
            Account details
          </button>
        </div>

        <div id="acct-tabpanel" role="tabpanel" className="acct-panel">
          <dl className="acct-grid">
            <div className="acct-field">
              <dt className="acct-label">Role</dt>
              <dd className="acct-value">Advisor</dd>
            </div>
            <div className="acct-field">
              <dt className="acct-label">Current term</dt>
              <dd className="acct-value">{termName || '—'}</dd>
            </div>
            <div className="acct-field">
              <dt className="acct-label">Member since</dt>
              <dd className="acct-value">{displayDate(advisor.user?.createdAt || advisor.createdAt)}</dd>
            </div>
          </dl>
        </div>
      </article>

      <Table
        columns={columns}
        data={students}
        keyField="_id"
        onRowClick={(row) => navigate(`/coordinator/students/${encodeURIComponent(row._id || row.studentId)}`)}
        emptyMessage="No students are currently assigned to this advisor."
      />
    </section>
  );
}
