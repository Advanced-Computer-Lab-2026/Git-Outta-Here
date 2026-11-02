import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';  // <-- Changed from Link to useNavigate
import Filter from '../../components/common/Filter/Filter';
import StatusBadge from '../../components/common/StatusBadge/StatusBadge'; 
import { studentService } from '../../services/studentService';

export default function CoordinatorDashboard() {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [groupBy, setGroupBy] = useState('studentType');
  const navigate = useNavigate(); // <-- Added for row click navigation
  
  useEffect(() => {
    const fetchStudents = async () => {
      setLoading(true);
      setListError('');
      try {
        const data = await studentService.getAll();
        const studentsArray = Array.isArray(data) ? data : (data?.data || []);
        setStudents(studentsArray);
      } catch (err) {
        console.error('Error fetching students for dashboard:', err);
        setListError(err.response?.data?.message || 'Failed to load dashboard data.');
      } finally {
        setLoading(false);
      }
    };

    fetchStudents();
  }, []);

  const groups = useMemo(() => {
    if (!students.length) return {};

    return students.reduce((acc, student) => {
      let key = 'Unknown';
      if (groupBy === 'studentType') key = student.studentType || 'Unknown';
      if (groupBy === 'requestType') key = student.workflowStatus || 'Unknown';
      if (groupBy === 'advisor') key = student.advisor || 'Unassigned';

      if (!acc[key]) acc[key] = [];
      acc[key].push(student);
      return acc;
    }, {});
  }, [students, groupBy]);

  const handleRowClick = (studentId) => {
    navigate(`/coordinator/students/${studentId}`);
  };

  return (
    <div style={{ padding: '2rem', background: '#FFFFFF' }}>
      <h2 style={{ color: '#1e3a8a' }}>Pending-Work Dashboard</h2>

      {/* Filter Bar */}
      <div style={{ display: 'flex', gap: '1rem', marginBottom: '2rem' }}>
        <Filter 
          label="Group By" 
          options={[
            { label: 'Student Type', value: 'studentType' },
            { label: 'Workflow Status', value: 'requestType' },
            { label: 'Advisor', value: 'advisor' },
          ]}
          selected={groupBy}
          onChange={(val) => setGroupBy(val)}
        />
      </div>

      {/* --- THE RENDER LOGIC --- */}
      {listError ? (
        <div style={{ color: '#ef4444', padding: '1rem', background: '#fee2e2', borderRadius: '8px' }}>
          {listError}
        </div>
      ) : loading ? (
        <p>Loading dashboard...</p>
      ) : Object.keys(groups).length === 0 ? (
        <p style={{ color: '#64748b' }}>No students found in the system.</p>
      ) : (
        Object.entries(groups).map(([groupName, groupStudents]) => (
          <div key={groupName} style={{ marginBottom: '2.5rem' }}>
            
            {/* The Group Header */}
            <div style={{ 
              backgroundColor: '#f1f5f9', 
              padding: '1rem', 
              borderRadius: '8px 8px 0 0',
              borderBottom: '2px solid #cbd5e1'
            }}>
              <h3 style={{ margin: 0, color: '#1e3a8a' }}>
                {groupName} <span style={{ fontSize: '0.9rem', color: '#64748b' }}>({groupStudents.length} Students)</span>
              </h3>
            </div>

            {/* The Table for this specific group */}
            <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #e2e8f0' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafc', textAlign: 'left' }}>
                  <th style={{ padding: '12px' }}>Student Name</th>
                  <th style={{ padding: '12px' }}>Student ID</th>
                  <th style={{ padding: '12px' }}>Workflow Status</th>
                  <th style={{ padding: '12px' }}>Blocking Step</th>
                  <th style={{ padding: '12px' }}>requests</th>
                </tr>
              </thead>
              <tbody>
                {groupStudents.map((student) => (
                  <tr 
                    key={student._id || student.studentId} 
                    onClick={() => handleRowClick(student._id || student.studentId)}
                    style={{ 
                      borderTop: '1px solid #e2e8f0',
                      cursor: 'pointer',
                      transition: 'background-color 0.15s ease',
                    }}
                    // Inline hover effect using React state is tricky in a plain table, 
                    // so we use standard CSS via onMouseEnter/Leave for robustness here:
                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f8fafc'}
                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                  >
                    <td style={{ padding: '12px', fontWeight: '500' }}>{student.fullName}</td>
                    <td style={{ padding: '12px' }}>{student.studentId}</td>
                    <td style={{ padding: '12px' }}><StatusBadge status={student.workflowStatus} /></td>
                    <td style={{ padding: '12px', color: student.blockingStep ? '#b91c1c' : '#64748b' }}>
                      {student.blockingStep || 'None'}
                    </td>
                     <td style={{ padding: '12px' }}>dummy</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))
      )}
    </div>
  );
}