import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import Filter from '../../components/common/Filter/Filter';
import StatusBadge from '../../components/common/StatusBadge/StatusBadge';
import Table from '../../components/common/Table/Table';
import { studentService } from '../../services/studentService';
import { formatStudentType } from '../../utils/formatUtils';
import '../administrator/adminStudents.css'; 
import './ExtraHoursFinancialsPage.css'; 

export default function PendingWorkDashboard() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [groupBy, setGroupBy] = useState('studentType');
  const navigate = useNavigate();
  
  useEffect(() => {
    const fetchPendingRequests = async () => {
      setLoading(true);
      setListError('');
      try {
        const [swapRes, exitExamRes, extraHoursRes, mandatoryRes, slotChangeRes] = await Promise.all([
          studentService.getPendingSwapRequests(),
          studentService.getPendingExitExamRequests(),
          studentService.getPendingExtraHoursRequests(),
          studentService.getPendingMandatoryRemovals(),
          studentService.getPendingSlotChanges()
        ]);

        const getArray = (res) => {
          if (Array.isArray(res?.data?.data)) return res.data.data;
          if (Array.isArray(res?.data)) return res.data;
          return [];
        };

        const combined = [
          ...getArray(swapRes).map(r => ({ ...r, _requestType: 'Group Swap' })),
          ...getArray(exitExamRes).map(r => ({ ...r, _requestType: 'Exit Exam' })),
          ...getArray(extraHoursRes).map(r => ({ ...r, _requestType: 'Extra Hours' })),
          ...getArray(mandatoryRes).map(r => ({ ...r, _requestType: 'Mandatory Removal' })),
          ...getArray(slotChangeRes).map(r => ({ ...r, _requestType: 'Slot Change' }))
        ];

        setRequests(combined);
      } catch (err) {
        console.error('Error fetching pending requests:', err);
        setListError(err.response?.data?.message || 'Failed to load pending requests.');
      } finally {
        setLoading(false);
      }
    };

    fetchPendingRequests();
  }, []);

  const groups = useMemo(() => {
    if (!requests.length) return {};

    return requests.reduce((acc, req) => {
      const studentObj = req.student || req.requester;
      let key = 'Unknown';
      
      if (groupBy === 'studentType') {
        key = formatStudentType(studentObj?.studentType || 'ADVISING');
      }
      if (groupBy === 'requestType') {
        key = req._requestType;
      }
      if (groupBy === 'advisor') {
        key = req.advisor?.user?.fullName || studentObj?.advisor?.user?.fullName || 'Unassigned';
      }

      if (!acc[key]) acc[key] = [];
      acc[key].push(req);
      return acc;
    }, {});
  }, [requests, groupBy]);

  const handleRowClick = (req) => {
    const studentObj = req.student || req.requester;
    const studentId = studentObj?._id || studentObj;
    
    if (studentId) {
      navigate(`/coordinator/students/${studentId}`);
    }
  };

  const columns = [
    { 
      key: 'studentName', 
      title: 'Student Name', 
      render: (_, row) => {
        const studentObj = row.student || row.requester;
        return <span style={{ fontWeight: 500, color: '#171717' }}>{studentObj?.user?.fullName || 'Unknown Student'}</span>;
      }
    },
    { 
      key: 'studentId', 
      title: 'Student ID', 
      render: (_, row) => {
        const studentObj = row.student || row.requester;
        return <span style={{ color: '#475569' }}>{studentObj?.studentId || '—'}</span>;
      }
    },
    { 
      key: 'details', 
      title: 'Request Details', 
      render: (_, row) => {
        let details = 'Pending action';
        if (row._requestType === 'Group Swap') details = `Desired Groups: ${row.desiredGroups?.join(', ') || 'None'}`;
        if (row._requestType === 'Extra Hours') details = `${row.requestedCreditHours || 0} Extra Hours`;
        if (row._requestType === 'Slot Change') details = `${row.courseCode || 'Course'} - ${row.componentType || 'Component'}`;
        if (row._requestType === 'Mandatory Removal') details = `Remove: ${row.course?.courseCode || 'Course'}`;
        if (row._requestType === 'Exit Exam') details = `Exam for: ${row.courseCode || 'Course'}`;
        return <span style={{ color: '#475569' }}>{details}</span>;
      }
    },
    { 
      key: 'status', 
      title: 'Status', 
      render: (val) => <StatusBadge status={val || 'PENDING'} /> 
    },
    { 
      key: 'createdAt', 
      title: 'Submitted', 
      render: (val) => <span style={{ color: '#64748b' }}>{new Date(val).toLocaleDateString()}</span> 
    },
  ];

  return (
    <div className="admin-students">
      <header className="admin-students__heading">
        <p>Coordinator</p>
        <h2>Pending-Work Dashboard</h2>
      </header>

      {/* Filter Bar */}
      <div 
        className="admin-students__filters" 
        style={{ 
          display: 'flex', 
          alignItems: 'center', 
          padding: '16px',
          marginBottom: '2rem',
          height: '4.5rem',
          width: 'fit-content' 
        }}
      >
        {/* Force the label to not wrap and take up natural space */}
        <div style={{ whiteSpace: 'nowrap' }}>
          <Filter 
            label="Group By" 
            options={[
              { label: 'Student Type', value: 'studentType' },
              { label: 'Request Type', value: 'requestType' },
              { label: 'Advisor', value: 'advisor' },
            ]}
            selected={groupBy}
            onChange={(val) => setGroupBy(val)}
          />
        </div>
      </div>

      {/* --- THE RENDER LOGIC --- */}
      {listError ? (
        <div className="admin-students__error" role="alert">
          {listError}
        </div>
      ) : loading ? (
        <div className="admin-students__loading">
          Loading pending requests...
        </div>
      ) : Object.keys(groups).length === 0 ? (
        <div className="admin-students__loading">
          No pending requests at the moment. Great job!
        </div>
      ) : (
        Object.entries(groups).map(([groupName, groupRequests]) => (
          <div key={groupName} style={{ marginBottom: '2.5rem' }}>
            
            {/* The Group Header (No Blue) */}
            <div style={{ 
              backgroundColor: '#f1f5f9', 
              padding: '1rem 1.5rem', 
              borderRadius: '8px 8px 0 0',
              borderBottom: '2px solid #cbd5e1',
              display: 'flex',
              alignItems: 'center',
              gap: '12px'
            }}>
              <h3 style={{ margin: 0, color: '#171717', fontSize: '1.1rem', fontWeight: 600 }}>
                {groupName}
              </h3>
              <span style={{ 
                background: '#e2e8f0', 
                color: '#475569', 
                padding: '2px 10px', 
                borderRadius: '12px', 
                fontSize: '0.85rem', 
                fontWeight: 600 
              }}>
                {groupRequests.length} {groupRequests.length === 1 ? 'Request' : 'Requests'}
              </span>
            </div>

            {/* The Table */}
            <Table
              columns={columns}
              data={groupRequests}
              keyField="_id"
              className="admin-students__table"
              onRowClick={handleRowClick}
            />
          </div>
        ))
      )}
    </div>
  );
}