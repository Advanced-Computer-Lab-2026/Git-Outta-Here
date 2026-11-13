import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import SearchBar from '../../components/common/SearchBar/SearchBar';
import Filter from '../../components/common/Filter/Filter';
import StatusBadge from '../../components/common/StatusBadge/StatusBadge';
import Table from '../../components/common/Table/Table';
import Modal from '../../components/common/Modal/Modal';
import { extraHoursService } from '../../services/extraHoursService'; 
import { exportExtraHoursFinancialCsv } from '../../utils/extraHoursFinancialCsv';
import '../administrator/adminStudents.css'; 
import './ExtraHoursFinancialsPage.css'; 

export default function ExtraHoursFinancialsPage() {
  const navigate = useNavigate();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  
  const [filters, setFilters] = useState({
    settlementOption: '',
    status: '',
    dateRange: 'all',
  });

  const [selectedRecord, setSelectedRecord] = useState(null);

  // NEW: States for the Refund/Cancel Modals
  const [isConfirmingRefund, setIsConfirmingRefund] = useState(false);
  const [refundStatus, setRefundStatus] = useState('idle'); // 'idle' | 'loading' | 'success' | 'error'
  const [refundError, setRefundError] = useState('');

  const fetchRecords = async () => {
    setLoading(true);
    setError('');
    try {
      const responseData = await extraHoursService.getFinancialRecords();
      setRecords(responseData.data || []);
    } catch (err) {
      console.error('Failed to load financial records', err);
      setError(err.response?.data?.message || 'Failed to load financial records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, []);

  const handleClearFilters = () => {
    setFilters({ settlementOption: '', status: '', dateRange: 'all' });
    setSearchQuery('');
  };

  const filteredRecords = records.filter((rec) => {
    if (filters.settlementOption && rec.settlementOption !== filters.settlementOption) return false;
    if (filters.status && rec.settlementStatus !== filters.status) return false;
    
    if (filters.dateRange !== 'all') {
      const recordDate = new Date(rec.updatedAt || rec.createdAt);
      const diffDays = Math.ceil(Math.abs(new Date() - recordDate) / (1000 * 60 * 60 * 24));
      if (filters.dateRange === 'today' && diffDays > 1) return false;
      if (filters.dateRange === 'week' && diffDays > 7) return false;
      if (filters.dateRange === 'month' && diffDays > 30) return false;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const studentName = rec.student?.user?.fullName?.toLowerCase() || '';
      const studentId = rec.student?.studentId?.toLowerCase() || '';
      const reference = `REF-${rec._id.slice(-6).toUpperCase()}`.toLowerCase();
      return studentName.includes(q) || studentId.includes(q) || reference.includes(q);
    }
    
    return true;
  });

  const handleRefundSubmit = async () => {
    if (!selectedRecord) return;
    setRefundStatus('loading');
    setRefundError('');
    
    try {
      await extraHoursService.refundOrCancelRecord(selectedRecord._id);
      setRefundStatus('success');
      // Refresh the records in the background so the table updates
      fetchRecords(); 
    } catch (err) {
      console.error("REFUND ERROR LOG:", err.response); // <-- Look at the browser console for this!
      setRefundStatus('error');
      setRefundError(
        err.response?.data?.message || 
        err.response?.data?.error || 
        err.message || 
        "Failed to reverse the charge."
      );
    }
  };

  const closeRefundFlow = () => {
    setIsConfirmingRefund(false);
    setRefundStatus('idle');
    setRefundError('');
    // If we successfully refunded, close the details modal too
    if (refundStatus === 'success') {
      setSelectedRecord(null);
    }
  };

  const columns = [
    { 
      key: 'student', 
      title: 'Student', 
      render: (val) => (
        <div>
          <div style={{ fontWeight: 600 }}>{val?.user?.fullName || 'Unknown Student'}</div>
          <div style={{ fontSize: '12px', color: '#737373' }}>{val?.studentId || '—'}</div>
        </div>
      ) 
    },
    { 
      key: 'itemizedCost', 
      title: 'Amount', 
      render: (val) => `EGP ${val?.totalCost?.toLocaleString() || 0}` 
    },
    { 
      key: 'settlementOption', 
      title: 'Settlement Option' 
    },
    { 
      key: 'reference', 
      title: 'Reference', 
      render: (_, row) => `REF-${row._id.slice(-6).toUpperCase()}` 
    },
    { 
      key: 'updatedAt', 
      title: 'Relevant Date', 
      render: (val) => new Date(val).toLocaleDateString() 
    },
    { 
      key: 'settlementStatus', 
      title: 'Status', 
      render: (val) => <StatusBadge status={val} /> 
    },
  ];

  return (
    <div className="admin-students">
      <header className="admin-students__heading financials-heading">
        <div>
          <p>Financials</p>
          <h2>Extra-Hours Financial Records</h2>
        </div>
        <button
          type="button"
          className="financials-export-btn"
          onClick={() => exportExtraHoursFinancialCsv(filteredRecords)}
          disabled={loading || filteredRecords.length === 0}
          aria-label="Export filtered extra-hours financial records as CSV"
        >
          Export CSV
        </button>
      </header>

      <div className="admin-students__filters financials-compact">
        <div className="admin-students__search">
          <label htmlFor="financial-search">Search:</label>
          <SearchBar 
            id="financial-search"
            value={searchQuery} 
            onChange={setSearchQuery} 
            placeholder="Name, ID, or Reference..." 
          />
        </div>
        
        <Filter
          className="admin-students__type-filter"
          label="Settlement Option"
          options={[
            { label: 'All Options', value: '' },
            { label: 'Wallet', value: 'WALLET' },
            { label: 'Installment', value: 'INSTALLMENT' },
            { label: 'Pending', value: 'PENDING' },
          ]}
          selected={filters.settlementOption}
          onChange={(val) => setFilters({ ...filters, settlementOption: val })}
        />

        <Filter
          className="admin-students__type-filter"
          label="Status"
          options={[
            { label: 'All Statuses', value: '' },
            { label: 'Paid', value: 'PAID' },
            { label: 'Deferred', value: 'DEFERRED' },
            { label: 'Unsettled', value: 'UNSETTLED' },
          ]}
          selected={filters.status}
          onChange={(val) => setFilters({ ...filters, status: val })}
        />

        <Filter
          className="admin-students__type-filter"
          label="Date Range"
          options={[
            { label: 'All Time', value: 'all' },
            { label: 'Today', value: 'today' },
            { label: 'Last 7 Days', value: 'week' },
            { label: 'Last 30 Days', value: 'month' },
          ]}
          selected={filters.dateRange}
          onChange={(val) => setFilters({ ...filters, dateRange: val })}
        />

        <button className="financials-clear-btn" onClick={handleClearFilters}>
          Clear Filters
        </button>
      </div>

      {error ? (
        <div className="admin-students__error" role="alert">{error}</div>
      ) : loading ? (
        <div className="admin-students__loading">Loading financial records...</div>
      ) : filteredRecords.length === 0 ? (
        <div className="admin-students__loading">No financial records found matching your criteria.</div>
      ) : (
        <Table 
          columns={columns} 
          data={filteredRecords} 
          keyField="_id" 
          className="admin-students__table"
          onRowClick={(row) => setSelectedRecord(row)} 
        />
      )}

      {/* DETAILS MODAL (Req 101) */}
      <Modal 
        isOpen={!!selectedRecord && !isConfirmingRefund} 
        onClose={() => setSelectedRecord(null)} 
        title="Financial Record Details"
      >
        {selectedRecord && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
              <div>
                <div style={{ fontSize: '12px', color: '#737373', marginBottom: '4px' }}>Student</div>
                <div style={{ fontWeight: 600 }}>{selectedRecord.student?.user?.fullName}</div>
                <div style={{ fontSize: '14px', color: '#475569' }}>{selectedRecord.student?.studentId}</div>
              </div>
              <div>
                <div style={{ fontSize: '12px', color: '#737373', marginBottom: '4px' }}>Reference ID</div>
                <div style={{ fontWeight: 600, color: '#1e3a8a' }}>
                  REF-{selectedRecord._id.slice(-6).toUpperCase()}
                </div>
              </div>
            </div>

            <hr style={{ border: 'none', borderTop: '1px solid #e2e8f0', margin: 0 }} />

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
              <div>
                <div style={{ fontSize: '12px', color: '#737373', marginBottom: '4px' }}>Total Amount</div>
                <div style={{ fontWeight: 600, fontSize: '18px' }}>
                  EGP {selectedRecord.itemizedCost?.totalCost?.toLocaleString() || 0}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '12px', color: '#737373', marginBottom: '4px' }}>Requested Hours</div>
                <div style={{ fontWeight: 600 }}>{selectedRecord.requestedCreditHours || 0} Hours</div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
              <div>
                <div style={{ fontSize: '12px', color: '#737373', marginBottom: '4px' }}>Settlement Option</div>
                <div style={{ fontWeight: 600 }}>{selectedRecord.settlementOption}</div>
              </div>
              <div>
                <div style={{ fontSize: '12px', color: '#737373', marginBottom: '4px' }}>Status</div>
                <StatusBadge status={selectedRecord.settlementStatus} />
              </div>
            </div>

            <hr style={{ border: 'none', borderTop: '1px solid #e2e8f0', margin: 0 }} />

            <div>
              <div style={{ fontSize: '12px', color: '#737373', marginBottom: '4px' }}>Relevant Date</div>
              <div style={{ fontWeight: 500 }}>
                {new Date(selectedRecord.updatedAt || selectedRecord.createdAt).toLocaleString()}
              </div>
            </div>

            {selectedRecord.itemizedCost?.subtotals?.length > 0 && (
              <div style={{ marginTop: '8px' }}>
                <div style={{ fontSize: '12px', color: '#737373', marginBottom: '8px' }}>Itemized Breakdown</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {selectedRecord.itemizedCost.subtotals.map((sub, idx) => (
                    <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', background: '#f8fafc', borderRadius: '6px' }}>
                      <span>{sub.courseCode} ({sub.creditHours} hrs)</span>
                      <span style={{ fontWeight: 600 }}>EGP {sub.subtotal?.toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '24px', paddingTop: '16px', borderTop: '1px solid #e2e8f0' }}>
              
              {/* Refund Button */}
              {selectedRecord && (selectedRecord.settlementStatus === 'PAID' || selectedRecord.settlementStatus === 'DEFERRED') && (
                <button 
                  type="button"
                  onClick={() => setIsConfirmingRefund(true)}
                  style={{
                    padding: '10px 20px',
                    background: '#dc2626',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '8px',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  {selectedRecord.settlementStatus === 'PAID' ? 'Refund to Wallet' : 'Cancel Deferred Charge'}
                </button>
              )}

              <button 
                type="button" 
                onClick={() => setSelectedRecord(null)}
                style={{
                  padding: '10px 20px',
                  background: '#171717',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '8px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Close
              </button>
            </div>

          </div>
        )}
      </Modal>

      {/* NEW: REFUND CONFIRMATION & SUCCESS MODAL */}
      <Modal 
        isOpen={isConfirmingRefund} 
        onClose={refundStatus === 'loading' ? undefined : closeRefundFlow} 
        title={refundStatus === 'success' ? "Success" : "Confirm Reversal"}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          
          {refundStatus === 'idle' && (
            <>
              <p style={{ margin: 0, fontSize: '15px', color: '#171717' }}>
                Are you sure you want to {selectedRecord?.settlementStatus === 'PAID' ? 'refund this to the student\'s wallet' : 'cancel this deferred charge'}?
              </p>
              <p style={{ margin: 0, fontSize: '14px', color: '#b91c1c', fontWeight: 500 }}>
                This will also revoke the extra hours and remove the courses from the student's schedule. This action cannot be undone.
              </p>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '16px' }}>
                <button 
                  onClick={closeRefundFlow}
                  style={{ padding: '10px 20px', background: '#e2e8f0', color: '#171717', border: 'none', borderRadius: '8px', fontWeight: 600, cursor: 'pointer' }}
                >
                  Go Back
                </button>
                <button 
                  onClick={handleRefundSubmit}
                  style={{ padding: '10px 20px', background: '#dc2626', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 600, cursor: 'pointer' }}
                >
                  Yes, Confirm
                </button>
              </div>
            </>
          )}

          {refundStatus === 'loading' && (
            <div style={{ textAlign: 'center', padding: '24px 0', color: '#64748b' }}>
              Processing reversal...
            </div>
          )}

          {refundStatus === 'success' && (
            <>
              <div style={{ textAlign: 'center', padding: '16px 0', color: '#15803d', fontSize: '18px', fontWeight: 600 }}>
                ✓ Reversal Successful
              </div>
              <p style={{ margin: 0, textAlign: 'center', fontSize: '14px', color: '#475569' }}>
                The financial record has been updated and the schedule has been adjusted.
              </p>
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: '16px' }}>
                <button 
                  onClick={closeRefundFlow}
                  style={{ padding: '10px 24px', background: '#171717', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 600, cursor: 'pointer' }}
                >
                  Done
                </button>
              </div>
            </>
          )}

          {refundStatus === 'error' && (
            <>
              <div style={{ padding: '12px', background: '#fee2e2', color: '#b91c1c', borderRadius: '8px', fontSize: '14px' }}>
                {refundError}
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '16px' }}>
                <button 
                  onClick={closeRefundFlow}
                  style={{ padding: '10px 20px', background: '#e2e8f0', color: '#171717', border: 'none', borderRadius: '8px', fontWeight: 600, cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button 
                  onClick={handleRefundSubmit}
                  style={{ padding: '10px 20px', background: '#dc2626', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 600, cursor: 'pointer' }}
                >
                  Try Again
                </button>
              </div>
            </>
          )}

        </div>
      </Modal>
    </div>
  );
}