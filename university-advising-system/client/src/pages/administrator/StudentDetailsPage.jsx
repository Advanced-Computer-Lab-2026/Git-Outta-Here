import StatusBadge from '../../components/common/StatusBadge/StatusBadge';
import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { studentService } from '../../services/studentService';
import './adminStudents.css';

const displayValue = (value) => {
  if (value === null || value === undefined || value === '') return '—';
  return value;
};

const displayDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString();
};

function DetailField({ label, value }) {
  return (
    <div className="admin-student-details__field">
      <dt>{label}</dt>
      <dd>{displayValue(value)}</dd>
    </div>
  );
}

export default function StudentDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [student, setStudent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let isCurrent = true;

    const fetchDetails = async () => {
      setLoading(true);
      setError('');
      try {
        const data = await studentService.getStudentDetails(id);
        if (isCurrent) setStudent(data);
      } catch (err) {
        console.error('Error loading student details:', err);
        if (isCurrent) {
          setError(err.response?.data?.message || 'Could not load this student profile. Please try again.');
        }
      } finally {
        if (isCurrent) setLoading(false);
      }
    };

    fetchDetails();
    return () => {
      isCurrent = false;
    };
  }, [id]);

  if (loading) {
    return <div className="admin-student-details__state">Loading student profile…</div>;
  }

  if (error || !student) {
    return (
      <div className="admin-student-details__state" role="alert">
        {error || 'Student not found.'}
      </div>
    );
  }

  const advisor = typeof student.advisor === 'object' && student.advisor !== null
    ? student.advisor
    : { name: student.advisor || 'No advisor assigned' };

  return (
    <div className="admin-student-details">
      <section className="admin-student-details__hero">
        <div className="admin-student-details__avatar" aria-hidden="true">
          {(student.fullName || 'S').trim().charAt(0).toUpperCase()}
        </div>
        <div className="admin-student-details__hero-copy">
          <p className="admin-student-details__eyebrow">Student Profile</p>
          <h2>{displayValue(student.fullName)}</h2>
          <p className="admin-student-details__email">{displayValue(student.gucEmail)}</p>
          <div className="admin-student-details__badges">
            <span className="admin-student-details__badge admin-student-details__badge--yellow">
              {displayValue(student.studentType)}
            </span>
            <span className="admin-student-details__badge">
              {displayValue(student.enrollmentStatus)}
            </span>
            {student.workflowStatus && (
              <StatusBadge status={student.workflowStatus} />
            )}
          </div>
        </div>
        <button
          type="button"
          className="admin-student-details__schedule"
          onClick={() => navigate(`/admin/schedule/${encodeURIComponent(student.studentId)}`)}
          disabled={!student.studentId}
        >
          View Schedule
        </button>
      </section>

      <section className="admin-student-details__section">
        <h3>Student Information</h3>
        <dl className="admin-student-details__grid">
          <DetailField label="Student ID" value={student.studentId} />
          <DetailField label="Faculty" value={student.faculty} />
          <DetailField label="Major" value={student.major} />
          <DetailField label="Current Semester" value={student.currentSemester} />
          <DetailField label="Study Group" value={student.studyGroup} />
          <DetailField label="Academic Standing" value={student.academicStanding} />
          <DetailField label="GPA" value={student.gpa} />
          <DetailField label="Enrollment Status" value={student.enrollmentStatus} />
          <DetailField label="Workflow Status" value={student.workflowStatus || (student.studentType === 'NORMAL' ? 'Not Assigned' : 'Not Started')} />
          <DetailField label="Blocking Step" value={student.blockingStep || 'None'} />
          <DetailField label="Last Updated" value={displayDate(student.statusUpdatedAt || student.updatedAt)} />
        </dl>
      </section>

      {student.studentType === 'ADVISING' && (
        <section className="admin-student-details__advisor">
          <h3>Assigned Advisor</h3>
          <p>{displayValue(advisor.name)}</p>
          {advisor.email && <p>{advisor.email}</p>}
        </section>
      )}
    </div>
  );
}
