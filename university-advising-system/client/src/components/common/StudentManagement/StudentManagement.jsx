import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { studentService } from '../../../services/studentService';
import Table from '../Table/Table';
import SearchBar from '../SearchBar/SearchBar';
import Filter from '../Filter/Filter';
import StatusBadge from '../StatusBadge/StatusBadge';

export default function StudentManagement({ role }) {
  const [students, setStudents] = useState([]);
  const [advisors, setAdvisors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filters, setFilters] = useState({
    studentType: '',
    assignedAdvisor: '',
    major: '',
    currentSemester: '',
    workflowStatus: '',
    academicStanding: '',
    blockingStep: '',
    accountStatus: '',
  });

  const loadStudents = useCallback(async (query = null, filterParams = null) => {
    setLoading(true);
    try {
      let data;
      if (query) {
        data = await studentService.search(query);
      } else if (filterParams && Object.values(filterParams).some(v => v !== '')) {
        data = await studentService.filter(filterParams);
      } else {
        data = await studentService.getAll();
      }
      setStudents(data);
    } catch (err) {
      console.error('Error loading students:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initData = async () => {
      try {
        const [studentData, advisorData] = await Promise.all([
          loadStudents(),
          studentService.getAllAdvisors()
        ]);
        console.log('Advisor Data received:', advisorData);
        setAdvisors(advisorData || []);
      } catch (err) {
        console.error('Error initializing data:', err);
      }
    };
    initData();
  }, [loadStudents]);

  const handleSearch = (query) => {
    setSearchQuery(query);
    loadStudents(query);
  };

  const handleFilterChange = (key, value) => {
    const newFilters = { ...filters, [key]: value };
    setFilters(newFilters);
    loadStudents(null, newFilters);
  };

  const columns = [
    {
      key: 'fullName',
      title: 'Full Name',
      render: (val) => <span style={{ fontWeight: '500' }}>{val}</span>
    },
    { key: 'gucEmail', title: 'Email' },
    { key: 'studentId', title: 'Student ID' },
    { key: 'studentType', title: 'Student Type' },
    { key: 'major', title: 'Major' },
    { key: 'currentSemester', title: 'Current Semester' },
    { key: 'advisor', title: 'Assigned Advisor', render: (val) => val || 'Not Assigned' },
    { key: 'workflowStatus', title: 'Workflow Status', render: (val) => <StatusBadge status={val} /> },
    { key: 'blockingStep', title: 'Blocking Step' },
    {
      key: 'lastUpdate',
      title: 'Last Update',
      render: (val) => val ? new Date(val).toLocaleDateString() : 'N/A'
    },
    {
      key: 'actions',
      title: 'Actions',
      render: (_, row) => (
        <Link
          to={`/${role === 'administrator' ? 'admin' : role }/students/${row._id}`}
          style={{
            padding: '0.3rem 0.7rem',
            fontSize: '0.8rem',
            borderRadius: '4px',
            background: '#1e3a8a',
            color: '#fff',
            textDecoration: 'none',
            fontWeight: '500',
            display: 'inline-block'
          }}
        >
          View Details
        </Link>
      )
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
          onChange={handleSearch}
          placeholder="Search ID, Name, or Email..."
        />

        <Filter
          label="Type"
          options={[
            { label: 'All', value: '' },
            { label: 'Normal', value: 'NORMAL' },
            { label: 'Advising', value: 'ADVISING' }
          ]}
          selected={filters.studentType}
          onChange={(val) => handleFilterChange('studentType', val)}
        />

        <Filter
          label="Advisor"
          options={[
            { label: 'All', value: '' },
            ...advisors.map(a => ({ label: a.user?.fullName || 'Unknown Advisor', value: a._id }))
          ]}
          selected={filters.assignedAdvisor}
          onChange={(val) => handleFilterChange('assignedAdvisor', val)}
        />

        <Filter
          label="Major"
          options={[
            { label: 'All', value: '' },
            { label: 'MET', value: 'MET' },
            { label: 'DMET', value: 'DMET' }
          ]}
          selected={filters.major}
          onChange={(val) => handleFilterChange('major', val)}
        />

        <Filter
          label="Status"
          options={[
            { label: 'All', value: '' },
            { label: 'Schedule Assigned', value: 'Schedule Assigned' },
            { label: 'Pending Approval', value: 'Pending Approval' },
            { label: 'Swap Completed', value: 'Swap Completed' },
          ]}
          selected={filters.workflowStatus}
          onChange={(val) => handleFilterChange('workflowStatus', val)}
        />

        <Filter
          label="Standing"
          options={[
            { label: 'All', value: '' },
            { label: 'Good Standing', value: 'Good Standing' },
            { label: 'Warning', value: 'Warning' },
            { label: 'Probation', value: 'Probation' },
          ]}
          selected={filters.academicStanding}
          onChange={(val) => handleFilterChange('academicStanding', val)}
        />

        <Filter
          label="Blocking Step"
          options={[
            { label: 'All', value: '' },
            { label: 'None', value: 'None' },
            { label: 'Advisor Approval', value: 'Advisor Approval' },
            { label: 'Payment', value: 'Payment' },
          ]}
          selected={filters.blockingStep}
          onChange={(val) => handleFilterChange('blockingStep', val)}
        />

        <Filter
          label="Account"
          options={[
            { label: 'All', value: '' },
            { label: 'Active', value: 'Active' },
            { label: 'Inactive', value: 'Inactive' },
            { label: 'Suspended', value: 'Suspended' },
          ]}
          selected={filters.accountStatus}
          onChange={(val) => handleFilterChange('accountStatus', val)}
        />
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>Loading students...</div>
      ) : (
        <Table columns={columns} data={students} keyField="studentId" />
      )}
    </div>
  );
}
