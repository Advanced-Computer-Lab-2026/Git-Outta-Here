import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import coordinatorService from '../../services/coordinatorService';
import adminService from '../../services/adminService';
import { AdminCard, PageHeading, Notice, StateBlock } from '../../components/administrator/ui';
import CoordinatorLayout from '../../components/coordinator/CoordinatorLayout';
import InteractiveLoadingScreen from '../../components/common/LoadingScreen/InteractiveLoadingScreen';
import './coordinatorDashboard.css';

const formatCount = (value) => (
  typeof value === 'number' ? value.toLocaleString('en-US') : '—'
);

function OverviewCard({ title, total, action, onClick }) {
  return (
    <div className="admin-dashboard-overview-card">
      <h2>{title}</h2>
      <p className="admin-dashboard-overview-card__total">{formatCount(total)}</p>
      <button type="button" className="btn btn--accent admin-dashboard-column__action" onClick={onClick}>
        {action}
      </button>
    </div>
  );
}

function SummaryCard({ term, onManage, students, advisors, navigate }) {
  return (
    <AdminCard className="admin-dashboard-term">
      <div className="admin-dashboard-term__main">
        <h2>Current academic term</h2>
        <p className="admin-dashboard-term__value">
          {term ? term.name : 'No active term'}
        </p>
        <button type="button" className="btn btn--accent admin-dashboard-column__action" onClick={onManage}>
          Manage Term
        </button>
      </div>
      <div className="admin-dashboard-term__overview">
        <OverviewCard
          title="Students"
          total={students.length}
          action="View Students"
          onClick={() => navigate('/coordinator/students')}
        />
        <OverviewCard
          title="Advisors"
          total={advisors.length}
          action="View Advisors"
          onClick={() => navigate('/coordinator/advisors')}
        />
        <OverviewCard
          title="Graduation Plans"
          total="—"
          action="View Plans"
          onClick={() => navigate('/coordinator/graduation-plans')}
        />
      </div>
    </AdminCard>
  );
}

export default function CoordinatorDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [advisors, setAdvisors] = useState([]);
  const [students, setStudents] = useState([]);
  const [term, setTerm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showLoader, setShowLoader] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setShowLoader(true);
      setError(null);
      const results = await Promise.allSettled([
        coordinatorService.getStudents(),
        coordinatorService.getAdvisors(),
        adminService.getCurrentTerm(),
      ]);

      if (cancelled) return;

      const [studentResult, advisorResult, termResult] = results;
      const failures = [];

      if (studentResult.status === 'fulfilled') setStudents(studentResult.value);
      else failures.push('students');
      if (advisorResult.status === 'fulfilled') setAdvisors(advisorResult.value);
      else failures.push('advisors');
      if (termResult.status === 'fulfilled') setTerm(termResult.value);

      if (failures.length) setError(`Could not load ${failures.join(', ')}.`);
      setLoading(false);
    };

    load();
    return () => { cancelled = true; };
  }, []);

  const firstName = user?.name?.trim().split(/\s+/)[0] || 'Coordinator';

  if (showLoader) {
    return (
      <CoordinatorLayout>
        <div className="admin-dashboard">
          <InteractiveLoadingScreen
            isReady={!loading}
            onSkip={() => setShowLoader(false)}
            label="Loading dashboard…"
          />
        </div>
      </CoordinatorLayout>
    );
  }

  return (
    <CoordinatorLayout>
      <div className="admin-dashboard">
        <PageHeading eyebrow="Overview" title={`Welcome back, ${firstName}`} />

        {error && <Notice variant="warning">{error}</Notice>}

        {loading ? (
          <StateBlock>Loading dashboard…</StateBlock>
        ) : (
          <div className="admin-dashboard__content">
            <SummaryCard
              term={term}
              onManage={() => navigate('/coordinator/requests')}
              students={students}
              advisors={advisors}
              navigate={navigate}
            />
          </div>
        )}
      </div>
    </CoordinatorLayout>
  );
}