import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import Table from '../Table/Table';
import SearchBar from '../SearchBar/SearchBar';
import Filter from '../Filter/Filter';
import StatusBadge from '../StatusBadge/StatusBadge';

// Mock data for demonstration - in real app this would come from an API
const MOCK_STUDENTS = [
  {
    id: '20210001',
    fullName: 'Ahmed Ali',
    email: 'ahmed.ali@guc.edu',
    studentType: 'Normal',
    major: 'Computer Science',
    semester: '5',
    advisor: 'Dr. Sarah Smith',
    workflowStatus: 'Schedule Assigned',
    blockingStep: 'None',
    lastUpdate: '2023-10-01T10:00:00Z',
  },
  {
    id: '20210002',
    fullName: 'Mona Hassan',
    email: 'mona.hassan@guc.edu',
    studentType: 'Advising',
    major: 'Electrical Engineering',
    semester: '3',
    advisor: 'Dr. John Doe',
    workflowStatus: 'Pending Approval',
    blockingStep: 'Advisor Review',
    lastUpdate: '2023-10-02T14:30:00Z',
  },
  {
    id: '20210003',
    fullName: 'Omar Khalid',
    email: 'omar.khalid@guc.edu',
    studentType: 'Normal',
    major: 'Computer Science',
    semester: '7',
    advisor: 'Dr. Sarah Smith',
    workflowStatus: 'Swap Completed',
    blockingStep: 'None',
    lastUpdate: '2023-09-28T09:15:00Z',
  },
];

export default function StudentManagement({ role }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filters, setFilters] = useState({
    studentType: '',
    advisor: '',
    major: '',
    semester: '',
    status: '',
  });

  const handleFilterChange = (key, value) => {
    setFilters(prev => ({ ...prev, [key]: value }));
  };

  const filteredStudents = useMemo(() => {
    return MOCK_STUDENTS.filter(student => {
      const matchesSearch =
        student.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        student.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        student.email.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesType = !filters.studentType || student.studentType === filters.studentType;
      const matchesAdvisor = !filters.advisor || student.advisor === filters.advisor;
      const matchesMajor = !filters.major || student.major === filters.major;
      const matchesSemester = !filters.semester || student.semester === filters.semester;
      const matchesStatus = !filters.status || student.workflowStatus === filters.status;

      return matchesSearch && matchesType && matchesAdvisor && matchesMajor && matchesSemester && matchesStatus;
    });
  }, [searchQuery, filters]);

  const columns = [
    {
      key: 'fullName',
      title: 'Full Name',
      render: (val, row) => <Link to={`/${role}/students/${row.id}`} style={{ color: '#1e3a8a', fontWeight: '500', textDecoration: 'none' }}>{val}</Link>
    },
    { key: 'email', title: 'GUC Email' },
    { key: 'id', title: 'Student ID' },
    { key: 'studentType', title: 'Student Type' },
    { key: 'major', title: 'Major' },
    { key: 'semester', title: 'Current Semester' },
    { key: 'advisor', title: 'Assigned Advisor', render: (val) => val || 'N/A' },
    { key: 'workflowStatus', title: 'Workflow Status', render: (val) => <StatusBadge status={val} /> },
    { key: 'blockingStep', title: 'Blocking Step' },
    {
      key: 'lastUpdate',
      title: 'Last Update',
      render: (val) => new Date(val).toLocaleDateString()
    },
  ];

  return (
    <div style={{ padding: '2rem', maxWidth: '1200px', margin: '0 auto' }}>
      <h2 style={{ color: '#1e3a8a', marginBottom: '1.5rem' }}>GUC Student Directory</h2>

      <div style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: '1rem',
        marginBottom: '1.5rem',
        alignItems: 'center',
        background: '#f8fafc',
        padding: '1rem',
        borderRadius: '8px',
        border: '1px solid #e2e8f0'
      }}>
        <SearchBar
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search ID, Name, or Email..."
        />

        <Filter
          label="Type"
          options={[{ label: 'Normal', value: 'Normal' }, { label: 'Advising', value: 'Advising' }]}
          selected={filters.studentType}
          onChange={(val) => handleFilterChange('studentType', val)}
        />

        <Filter
          label="Major"
          options={[{ label: 'CS', value: 'Computer Science' }, { label: 'EE', value: 'Electrical Engineering' }]}
          selected={filters.major}
          onChange={(val) => handleFilterChange('major', val)}
        />

        <Filter
          label="Status"
          options={[
            { label: 'Schedule Assigned', value: 'Schedule Assigned' },
            { label: 'Pending Approval', value: 'Pending Approval' },
            { label: 'Swap Completed', value: 'Swap Completed' },
          ]}
          selected={filters.status}
          onChange={(val) => handleFilterChange('status', val)}
        />
      </div>

      <Table columns={columns} data={filteredStudents} keyField="id" />
    </div>
  );
}
