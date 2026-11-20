import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import adminService from '../../services/adminService';
import { AdminCard, PillButton, PageHeading, Notice, StateBlock } from '../../components/administrator/ui';
import './adminDashboard.css';

const formatCount = (value) => (
  typeof value === 'number' ? value.toLocaleString('en-US') : '—'
);

const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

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

function CurrentTermCard({ term, onManage, students, courses, offerings, navigate }) {
  return (
    <AdminCard className="admin-dashboard-term">
      <div className="admin-dashboard-term__main">
        <h2>Current academic term</h2>
        {term ? (
          <>
            <p className="admin-dashboard-term__value">{term.name}</p>
          </>
        ) : (
          <>
            <p className="admin-dashboard-term__value">No active term</p>
          </>
        )}
        <button type="button" className="btn btn--accent admin-dashboard-column__action" onClick={onManage}>
          Manage Term
        </button>
      </div>
      <div className="admin-dashboard-term__overview">
        <OverviewCard
          title="Students"
          total={students.length}
          action="View Students"
          onClick={() => navigate('/admin/students')}
        />
        <OverviewCard
          title="Courses"
          total={courses.length}
          action="View Courses"
          onClick={() => navigate('/admin/courses')}
        />
        <OverviewCard
          title="Course offerings"
          total={offerings.length}
          action="View Offerings"
          onClick={() => navigate('/admin/offerings')}
        />
      </div>
    </AdminCard>
  );
}

export default function AdminDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [students, setStudents] = useState([]);
  const [courses, setCourses] = useState([]);
  const [offerings, setOfferings] = useState([]);
  const [term, setTerm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setError(null);
      const results = await Promise.allSettled([
        adminService.getStudents(),
        adminService.getCourses({ includeInactive: true }),
        adminService.getCurrentTerm(),
      ]);

      if (cancelled) return;

      const [studentResult, courseResult, termResult] = results;
      const failures = [];

      if (studentResult.status === 'fulfilled') setStudents(studentResult.value);
      else failures.push('students');
      if (courseResult.status === 'fulfilled') setCourses(courseResult.value);
      else failures.push('courses');
      if (termResult.status === 'fulfilled') setTerm(termResult.value);
      else failures.push('current term');

      if (termResult.status === 'fulfilled' && termResult.value?._id) {
        try {
          const termOfferings = await adminService.getCourseOfferings(termResult.value._id);
          if (!cancelled) setOfferings(termOfferings);
        } catch {
          failures.push('course offerings');
        }
      }

      if (cancelled) return;
      if (failures.length) setError(`Could not load ${failures.join(', ')}.`);
      setLoading(false);
    };

    load();
    return () => { cancelled = true; };
  }, []);

  const firstName = user?.name?.trim().split(/\s+/)[0] || 'Admin';

  return (
    <div className="admin-dashboard">
      <PageHeading eyebrow="Overview" title={`Welcome back, ${firstName}`} />

      {error && <Notice variant="warning">{error}</Notice>}

      {loading ? (
        <StateBlock>Loading dashboard…</StateBlock>
      ) : (
        <div className="admin-dashboard__content">
          <CurrentTermCard
            term={term}
            onManage={() => navigate('/admin/academic-terms')}
            students={students}
            courses={courses}
            offerings={offerings}
            navigate={navigate}
          />
        </div>
      )}
    </div>
  );
}
