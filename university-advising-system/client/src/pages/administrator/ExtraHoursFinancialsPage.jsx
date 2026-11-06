import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import SearchBar from '../../components/common/SearchBar/SearchBar';
import Filter from '../../components/common/Filter/Filter';
import StatusBadge from '../../components/common/StatusBadge/StatusBadge';
import Table from '../../components/common/Table/Table';
import Modal from '../../components/common/Modal/Modal'; // Import your Modal component
import { extraHoursService } from '../../services/extraHoursService'; 
import './adminStudents.css'; 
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

  // NEW: State for the selected record to show in the modal
  const [selectedRecord, setSelectedRecord] = useState(null);

  useEffect(() => {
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
      <header className="admin-students__heading">
        <p>Financials</p>
        <h2>Extra-Hours Financial Records</h2>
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
          // NEW: Open the modal instead of navigating
          onRowClick={(row) => setSelectedRecord(row)} 
        />
      )}

      {/* NEW: DETAILS MODAL (Req 101) */}
      <Modal 
        isOpen={!!selectedRecord} 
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

            {/* Optional: If you have itemized subtotals, you can map them here */}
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

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '16px' }}>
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
    </div>
  );
}