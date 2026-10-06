import React, { useState, useEffect } from 'react';
import adminService from '../../services/adminService';
import Table from '../common/Table/Table';
import StatusBadge from '../common/StatusBadge/StatusBadge';
import Loading from '../common/Loading/Loading';
import ErrorMessage from '../common/ErrorMessage/ErrorMessage';

export default function CourseOfferingManagement() {
  const [offerings, setOfferings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const loadOfferings = async () => {
      try {
        setLoading(true);
        // First, get the current active term to fetch its offerings
        const term = await adminService.getCurrentTerm();
        if (!term) {
          setError('No active academic term found to load offerings.');
          setLoading(false);
          return;
        }
        const data = await adminService.getCourseOfferings(term._id);
        setOfferings(data);
      } catch (err) {
        setError(err.message || 'Failed to load course offerings.');
      } finally {
        setLoading(false);
      }
    };

    loadOfferings();
  }, []);

  const columns = [
    {
      title: 'Course',
      key: 'courseId',
      render: (val, row) => row.course?.name || row.courseId || 'N/A'
    },
    {
      title: 'Section',
      key: 'section',
      render: (val) => val || 'N/A'
    },
    {
      title: 'Instructor',
      key: 'instructor',
      render: (val) => val || 'Unassigned'
    },
    {
      title: 'Status',
      key: 'status',
      render: (val) => <StatusBadge status={val} />
    },
    {
      title: 'Quota',
      key: 'quota',
      render: (val, row) => `${row.enrolled || 0}/${val || 0}`
    },
  ];

  if (loading) return <Loading />;
  if (error) return <ErrorMessage message={error} />;

  return (
    <div style={{ padding: '1.5rem', background: '#fff', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
      <h3 style={{ marginBottom: '1rem', fontFamily: 'system-ui, sans-serif' }}>Term Course Offerings & Quotas</h3>
      <Table columns={columns} data={offerings} />
    </div>
  );
}
