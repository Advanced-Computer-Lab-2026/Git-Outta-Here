import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { getAuthToken } from '../../services/authStorage';
import { advisorService } from '../../services/advisorService';
import { studentService } from '../../services/studentService';
import { useToast } from '../../context/ToastContext';
import {
  formatAcademicStanding,
  formatStudentType,
} from '../../utils/formatUtils';
import { ProfileView } from '../../components/common/ProfileView/ProfileView';
import '../../components/common/StudentDetails/StudentDetailsView.css';
import '../../components/common/ExtraHours/extraHours.css';
import '../../components/administrator/ui/adminUI.css';
import '../administrator/adminStudents.css';

const displayValue = (value) => {
  if (value === null || value === undefined || value === '') return '—';
  return value;
};

const displayDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString();
};

const formatWorkflow = (value) => {
  if (value == null || value === '') return 'Not Started';
  return String(value);
};

export default function StudentDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showSuccess } = useToast();

  const [student, setStudent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [advisingStatus, setAdvisingStatus] = useState(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusError, setStatusError] = useState('');
  const [canBuildSchedule, setCanBuildSchedule] = useState(false);

  const studentKey = useMemo(
    () => student?.studentId || student?.studentID || id,
    [student, id]
  );

  const loadAdvisingStatusData = useCallback(async () => {
    setStatusLoading(true);
    setStatusError('');
    try {
      const statusData = await studentService.getAdvisingStatus(id);
      setAdvisingStatus(statusData);
    } catch (err) {
      setStatusError(err.response?.data?.message || err.message || 'Could not load advising status.');
    } finally {
      setStatusLoading(false);
    }
  }, [id]);

  useEffect(() => {
    const fetchDetails = async () => {
      try {
        setLoading(true);
        setError('');
        const token = getAuthToken();
        const response = await fetch(`/api/advisors/advising-students/${id}`, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(result.message || 'Student not found.');
        }
        const studentData = result.data;
        setStudent(studentData);

        try {
          const mine = await advisorService.getAdvisorStudents();
          const myList = Array.isArray(mine) ? mine : [];
          const sid = String(studentData.studentId || studentData.studentID || id);
          const mongo = String(studentData.mongoId || studentData._id || '');
          const owned = myList.some((s) => {
            const sSid = String(s.studentId || s.studentID || s.id || '');
            const sMongo = String(s._id || s.mongoId || '');
            return (sid && sSid === sid) || (mongo && sMongo === mongo);
          });
          setCanBuildSchedule(owned);
        } catch {
          setCanBuildSchedule(false);
        }

        loadAdvisingStatusData();
      } catch (err) {
        setError(err.message || 'Student not found.');
      } finally {
        setLoading(false);
      }
    };

    if (id) fetchDetails();
  }, [id, loadAdvisingStatusData]);

  if (loading) return <div className="admin-students__loading">Loading student details...</div>;

  if (error || !student) {
    return (
      <div className="admin-students">
        <header className="admin-students__heading">
          <p>People</p>
          <h2>Student Details</h2>
        </header>
        <div className="admin-students__error" role="alert">{error || 'Student not found.'}</div>
      </div>
    );
  }

  const enrollmentStatus = student.enrollmentStatus || 'ACTIVE';
  const isActive = String(enrollmentStatus).toUpperCase() === 'ACTIVE';
  const header = {
    name: student.fullName || 'Unknown student',
    email: student.gucEmail || '—',
    status: {
      label: isActive ? 'Active' : String(enrollmentStatus).toUpperCase() === 'INACTIVE' ? 'Inactive' : enrollmentStatus,
      isActive,
    },
  };

  const advisorName = student.assignedAdvisor?.name || (typeof student.advisor === 'object' ? student.advisor?.name : student.advisor) || 'No advisor assigned';
  const advisorEmail = student.assignedAdvisor?.email || (typeof student.advisor === 'object' ? student.advisor?.email : '') || '—';

  const workflowFields = [
    { label: 'Workflow Status', value: displayValue(advisingStatus?.scheduleStatus || student.workflowStatus || 'Not Started') },
    { label: 'Blocking Step', value: displayValue(student.blockingStep || 'None') },
  ];

  const sections = [
    {
      key: 'academic',
      title: 'Academic Information',
      columns: 3,
      fields: [
        { label: 'Student ID', value: displayValue(student.studentId || student.studentID) },
        { label: 'Faculty', value: displayValue(student.faculty) },
        { label: 'Major', value: displayValue(student.major) },
        { label: 'Current Semester', value: student.currentSemester != null ? `Semester ${student.currentSemester}` : '—' },
        { label: 'Study Group', value: student.studyGroup != null ? `Group ${student.studyGroup}` : '—' },
        {
          label: 'Academic Standing',
          value: student.academicStanding ? formatAcademicStanding(student.academicStanding) : '—',
          tone: student.academicStanding === 'PROBATION' ? 'danger' : undefined,
        },
        { label: 'GPA', value: displayValue(student.gpa) },
        { label: 'Student Track', value: student.studentType ? formatStudentType(student.studentType) : 'Advising' },
        { label: 'Last Updated', value: displayDate(student.statusUpdatedAt || student.updatedAt || student.lastUpdated) },
      ],
    },
  ];

  if (statusLoading) {
    sections.push({
      key: 'advising-status',
      title: 'Advising & Workflow Status',
      columns: 3,
      fields: workflowFields,
      content: <div className="student-details__muted">Loading advising status…</div>,
    });
  } else if (statusError) {
    sections.push({
      key: 'advising-status',
      title: 'Advising & Workflow Status',
      columns: 3,
      fields: workflowFields,
      content: <div className="student-details__error">{statusError}</div>,
    });
  } else if (advisingStatus) {
    sections.push({
      key: 'advising-status',
      title: 'Advising & Workflow Status',
      columns: 3,
      fields: [
        { label: 'Advising Reason', value: displayValue(advisingStatus.advisingReason || 'No reason specified') },
        {
          label: 'Credit-Hour Allowance',
          value: advisingStatus.creditHourAllowance != null ? `${advisingStatus.creditHourAllowance} hours` : '—',
        },
        {
          label: 'Bachelor Project Eligibility',
          value: advisingStatus.bachelorProjectEligibility ? 'Eligible' : 'Not Eligible',
        },
        { label: 'Workflow Status', value: displayValue(advisingStatus.scheduleStatus || student.workflowStatus || 'Not Started') },
        { label: 'Blocking Step', value: displayValue(student.blockingStep || advisingStatus.blockingStep || 'None') },
      ],
    });
  } else {
    sections.push({
      key: 'advising-status',
      title: 'Advising & Workflow Status',
      columns: 3,
      fields: workflowFields,
    });
  }

  sections.push({
    key: 'advisor',
    title: 'Academic Advisor',
    columns: 3,
    fields: [
      { label: 'Assigned Advisor', value: displayValue(advisorName) },
      { label: 'Advisor Email', value: displayValue(advisorEmail) },
    ],
  });

  const actions = (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
      {canBuildSchedule && (
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => navigate(`/advisor/schedule-builder?studentId=${encodeURIComponent(studentKey)}`)}
        >
          Build schedule
        </button>
      )}
      <button
        type="button"
        className="btn btn--secondary"
        style={{ fontSize: 13, minHeight: 40, padding: '0 16px' }}
        onClick={() => navigate(`/advisor/students/${encodeURIComponent(studentKey)}/academic-records`)}
      >
        Academic records
      </button>
    </div>
  );

  return (
    <div className="admin-students">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
        <header className="admin-students__heading">
          <p>People</p>
          <h2>Student Details</h2>
        </header>
        {actions}
      </div>

      <ProfileView
        eyebrow=""
        title=""
        header={header}
        sections={sections}
        skeletonCols={3}
        loading={false}
        error=""
      />
    </div>
  );
}
