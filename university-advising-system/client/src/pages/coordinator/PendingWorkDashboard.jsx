import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import Filter from '../../components/common/Filter/Filter';
import StatusBadge from '../../components/common/StatusBadge/StatusBadge'; 
import { studentService } from '../../services/studentService';

export default function CoordinatorDashboard() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [groupBy, setGroupBy] = useState('requestType');
  const navigate = useNavigate();
  
  useEffect(() => {
    const fetchPendingRequests = async () => {
      setLoading(true);
      setListError('');
      try {
        const [
          swapRes, exitExamRes, extraHoursRes, mandatoryRes, slotChangeRes
        ] = await Promise.all([
          studentService.getPendingSwapRequests(),
          studentService.getPendingExitExamRequests(),
          studentService.getPendingExtraHoursRequests(),
          studentService.getPendingMandatoryRemovals(),
          studentService.getPendingSlotChanges()
        ]);

        // FIXED: Safely extract the array from the Axios response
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
      let key = 'Unknown';
      
      if (groupBy === 'requestType') key = req._requestType;
      if (groupBy === 'advisor') key = req.advisor?.user?.fullName || 'Unassigned';

      if (!acc[key]) acc[key] = [];
      acc[key].push(req);
      return acc;
    }, {});
  }, [requests, groupBy]);

  const handleRowClick = (req) => {
    // FIXED: Check both 'student' and 'requester' fields
    const studentObj = req.student || req.requester;
    const studentId = studentObj?._id || studentObj;
    
    if (studentId) {
      navigate(`/coordinator/students/${studentId}`);
    }
  };

  return (
    <div style={{ padding: '2rem', background: '#FFFFFF' }}>
      <h2 style={{ color: '#1e3a8a', marginBottom: '1.5rem' }}>Pending-Work Dashboard</h2>

      {/* Filter Bar */}
      <div style={{ display: 'flex', gap: '1rem', marginBottom: '2rem' }}>
        <Filter 
          label="Group By" 
          options={[
            { label: 'Request Type', value: 'requestType' },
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
        <p>Loading pending requests...</p>
      ) : Object.keys(groups).length === 0 ? (
        <p style={{ color: '#64748b' }}>No pending requests at the moment. Great job!</p>
      ) : (
        Object.entries(groups).map(([groupName, groupRequests]) => (
          <div key={groupName} style={{ marginBottom: '2.5rem' }}>
            
            {/* The Group Header */}
            <div style={{ 
              backgroundColor: '#f1f5f9', 
              padding: '1rem', 
              borderRadius: '8px 8px 0 0',
              borderBottom: '2px solid #cbd5e1'
            }}>
              <h3 style={{ margin: 0, color: '#1e3a8a' }}>
                {groupName} <span style={{ fontSize: '0.9rem', color: '#64748b' }}>({groupRequests.length} Requests)</span>
              </h3>
            </div>

            {/* The Table for this specific group */}
            <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #e2e8f0' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafc', textAlign: 'left' }}>
                  <th style={{ padding: '12px' }}>Student Name</th>
                  <th style={{ padding: '12px' }}>Student ID</th>
                  <th style={{ padding: '12px' }}>Request Details</th>
                  <th style={{ padding: '12px' }}>Status</th>
                  <th style={{ padding: '12px' }}>Submitted</th>
                </tr>
              </thead>
              <tbody>
                {groupRequests.map((req) => {
                  // FIXED: Safely find the student object (Swap uses 'requester', others use 'student')
                  const studentObj = req.student || req.requester;
                  
                  const studentName = studentObj?.user?.fullName || 'Unknown Student';
                  const studentId = studentObj?.studentId || '—';
                  
                  // FIXED: Extract specific details with correct property names
                  let details = 'Pending action';
                  if (req._requestType === 'Group Swap') {
                    details = `Desired Groups: ${req.desiredGroups?.join(', ') || 'None'}`;
                  }
                  if (req._requestType === 'Extra Hours') {
                    details = `${req.requestedCreditHours || 0} Extra Hours`;
                  }
                  if (req._requestType === 'Slot Change') {
                    details = `${req.courseCode || 'Course'} - ${req.componentType || 'Component'}`;
                  }
                  if (req._requestType === 'Mandatory Removal') {
                    details = `Remove: ${req.course?.courseCode || 'Course'}`;
                  }
                  if (req._requestType === 'Exit Exam') {
                    details = `Exam for: ${req.courseCode || 'Course'}`;
                  }

                  return (
                    <tr 
                      key={req._id} 
                      onClick={() => handleRowClick(req)}
                      style={{ 
                        borderTop: '1px solid #e2e8f0',
                        cursor: 'pointer',
                        transition: 'background-color 0.15s ease',
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f8fafc'}
                      onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                    >
                      <td style={{ padding: '12px', fontWeight: '500' }}>{studentName}</td>
                      <td style={{ padding: '12px' }}>{studentId}</td>
                      <td style={{ padding: '12px', color: '#475569' }}>{details}</td>
                      <td style={{ padding: '12px' }}><StatusBadge status={req.status || 'PENDING'} /></td>
                      <td style={{ padding: '12px', color: '#64748b' }}>
                        {new Date(req.createdAt).toLocaleDateString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))
      )}
    </div>
  );
}