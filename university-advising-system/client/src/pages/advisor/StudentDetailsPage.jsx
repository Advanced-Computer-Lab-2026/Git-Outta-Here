import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { studentService } from '../../services/studentService';
import StatusBadge from '../../components/common/StatusBadge/StatusBadge';

export default function StudentDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [student, setStudent] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchDetails = async () => {
      try {
        const data = await studentService.getStudentDetails(id);
        setStudent(data);
      } catch (err) {
        console.error('Error loading details:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchDetails();
  }, [id]);

  if (loading) return <div style={{ padding: '2rem', textAlign: 'center' }}>Loading...</div>;
  if (!student) return <div style={{ padding: '2rem', textAlign: 'center' }}>Student not found.</div>;

  return (
    <div style={{ padding: '2rem', maxWidth: '800px', margin: '0 auto' }}>
      <h2 style={{ color: '#1e3a8a', marginBottom: '1.5rem' }}>Student Advising Details</h2>
      <div style={{
        background: '#fff',
        padding: '2rem',
        borderRadius: '8px',
        border: '1px solid #e2e8f0',
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gap: '1.5rem'
      }}>
        <div>
          <label style={{ color: '#64748b', fontSize: '0.85rem', display: 'block' }}>Full Name</label>
          <div style={{ fontSize: '1.1rem', fontWeight: '500', marginBottom: '1rem' }}>{student.fullName}</div>

          <label style={{ color: '#64748b', fontSize: '0.85rem', display: 'block' }}>GUC Email</label>
          <div style={{ fontSize: '1rem', marginBottom: '1rem' }}>{student.gucEmail}</div>

          <label style={{ color: '#64748b', fontSize: '0.85rem', display: 'block' }}>Student ID</label>
          <div style={{ fontSize: '1rem', marginBottom: '1rem' }}>{student.studentId}</div>

          <label style={{ color: '#64748b', fontSize: '0.85rem', display: 'block' }}>Academic Standing</label>
          <div style={{ fontSize: '1rem', marginBottom: '1rem' }}>{student.academicStanding}</div>
        
          <label style={{ color: '#64748b', fontSize: '0.85rem', display: 'block' }}>GPA</label>
          <div style={{ fontSize: '1rem', marginBottom: '1rem' }}>{student.gpa}</div>
          
          <label style={{ color: '#64748b', fontSize: '0.85rem', display: 'block' }}>Student Type</label>
          <div style={{ fontSize: '1rem', marginBottom: '1rem' }}>{student.studentType}</div>
          
          <label style={{ color: '#64748b', fontSize: '0.85rem', display: 'block' }}>Enrollment Status</label>
          <div style={{ fontSize: '1rem', marginBottom: '1rem' }}>{student.enrollmentStatus}</div>
        </div>
        <div>
          <label style={{ color: '#64748b', fontSize: '0.85rem', display: 'block' }}>Faculty</label>
          <div style={{ fontSize: '1rem', marginBottom: '1rem' }}>{student.faculty}</div>

          <label style={{ color: '#64748b', fontSize: '0.85rem', display: 'block' }}>Major</label>
          <div style={{ fontSize: '1rem', marginBottom: '1rem' }}>{student.major}</div>

          <label style={{ color: '#64748b', fontSize: '0.85rem', display: 'block' }}>Current Semester</label>
          <div style={{ fontSize: '1rem', marginBottom: '1rem' }}>{student.currentSemester}</div>

          <label style={{ color: '#64748b', fontSize: '0.85rem', display: 'block' }}>Advisor</label>
          <div style={{ fontSize: '1rem', marginBottom: '1rem' }}>{student.advisor?.name || student.advisor}</div>

          <label style={{ color: '#64748b', fontSize: '0.85rem', display: 'block' }}>Workflow Status</label>
          <div style={{ marginBottom: '1rem' }}>
            <StatusBadge status={student.workflowStatus || (student.studentType === 'NORMAL' ? 'Not Assigned' : 'Not Started')} />
          </div>

          <label style={{ color: '#64748b', fontSize: '0.85rem', display: 'block' }}>Blocking Step</label>
          <div style={{ fontSize: '1rem', marginBottom: '1rem' }}>{student.blockingStep || 'None'}</div>

          <label style={{ color: '#64748b', fontSize: '0.85rem', display: 'block' }}>Last Updated</label>
          <div style={{ fontSize: '1rem', marginBottom: '1rem' }}>
            {(student.statusUpdatedAt || student.updatedAt) && new Date(student.statusUpdatedAt || student.updatedAt).toLocaleString()}
          </div>
        </div>
      </div>
    </div>
  );
}
