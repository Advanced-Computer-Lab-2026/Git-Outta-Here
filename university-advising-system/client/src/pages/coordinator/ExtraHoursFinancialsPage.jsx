import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import SearchBar from '../../components/common/SearchBar/SearchBar';
import Filter from '../../components/common/Filter/Filter';
import StatusBadge from '../../components/common/StatusBadge/StatusBadge';
import Table from '../../components/common/Table/Table';
import { extraHoursService } from '../../services/extraHoursService'; 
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

      {/* Notice we use the exact admin class + our compact modifier */}
      <div className="admin-students__filters financials-compact">
        
        {/* The label is back! */}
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
          onRowClick={(row) => navigate(`/admin/students/${row.student?._id}`)} 
        />
      )}
    </div>
  );
}