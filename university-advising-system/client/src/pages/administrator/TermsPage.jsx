import React, { useState, useEffect, useContext } from 'react';
import { termService } from '../../services/termService';
import Table from '../../components/common/Table/Table';
import Modal from '../../components/common/Modal/Modal';
import Button from '../../components/common/Button/Button';
import { AuthContext } from '../../context/AuthContext';

export default function TermsPage() {
  const { user, loading: authLoading } = useContext(AuthContext);
  const [terms, setTerms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalType, setModalType] = useState('create'); // 'create' | 'edit' | 'view'
  const [selectedTerm, setSelectedTerm] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    status: 'ACTIVE',
    termStart: '',
    termEnd: '',
    teachingStart: '',
    teachingEnd: '',
    advisingDeadline: '',
    scheduleSwapDeadline: '',
  });

  useEffect(() => {
    const fetchTerms = async () => {
      try {
        setLoading(true);
        const data = await termService.getAll();
        const termsData = Array.isArray(data) ? data : (data.data || []);
        setTerms(termsData);
      } catch (err) {
        setError('Failed to fetch academic terms. Please try again later.');
        console.error('Fetch error:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchTerms();
  }, []);

  const refreshTerms = async () => {
    try {
      const data = await termService.getAll();
      const termsData = Array.isArray(data) ? data : (data.data || []);
      setTerms(termsData);
    } catch (err) {
      console.error('Refresh error:', err);
    }
  };

  const handleViewClick = (term) => {
    setSelectedTerm(term);
    setModalType('view');
    setIsModalOpen(true);
  };

  const handleEditClick = (term) => {
    setSelectedTerm(term);
    setFormData({
      name: term.name || '',
      status: term.status || 'ACTIVE',
      termStart: term.termStart ? new Date(term.termStart).toISOString().split('T')[0] : '',
      termEnd: term.termEnd ? new Date(term.termEnd).toISOString().split('T')[0] : '',
      teachingStart: term.teachingStart ? new Date(term.teachingStart).toISOString().split('T')[0] : '',
      teachingEnd: term.teachingEnd ? new Date(term.teachingEnd).toISOString().split('T')[0] : '',
      advisingDeadline: term.advisingDeadline ? new Date(term.advisingDeadline).toISOString().split('T')[0] : '',
      scheduleSwapDeadline: term.scheduleSwapDeadline ? new Date(term.scheduleSwapDeadline).toISOString().split('T')[0] : '',
    });
    setModalType('edit');
    setIsModalOpen(true);
  };

  const handleCreateClick = () => {
    setSelectedTerm(null);
    setFormData({
      name: '',
      status: 'ACTIVE',
      termStart: '',
      termEnd: '',
      teachingStart: '',
      teachingEnd: '',
      advisingDeadline: '',
      scheduleSwapDeadline: '',
    });
    setModalType('create');
    setIsModalOpen(true);
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const { termStart, termEnd, teachingStart, teachingEnd, advisingDeadline, scheduleSwapDeadline } = formData;

    if (new Date(termStart) >= new Date(termEnd)) {
      alert('Term Start Date must be before Term End Date');
      return;
    }
    if (new Date(teachingStart) >= new Date(teachingEnd)) {
      alert('Teaching Start Date must be before Teaching End Date');
      return;
    }
    if (new Date(teachingStart) < new Date(termStart)) {
      alert('Teaching Start Date must be after (or equal to) Term Start Date');
      return;
    }
    if (new Date(teachingEnd) > new Date(termEnd)) {
      alert('Teaching End Date must be before (or equal to) Term End Date');
      return;
    }
    if (new Date(advisingDeadline) <= new Date(termStart)) {
      alert('Advising Deadline must be after Term Start Date');
      return;
    }
    if (new Date(scheduleSwapDeadline) <= new Date(termStart)) {
      alert('Schedule Swap Deadline must be after Term Start Date');
      return;
    }

    try {
      if (modalType === 'create') {
        await termService.createTerm(formData);
      } else if (modalType === 'edit') {
        await termService.updateTerm(selectedTerm._id, formData);
      }
      await refreshTerms();
      setIsModalOpen(false);
      alert(modalType === 'create' ? 'Term created successfully' : 'Term updated successfully');
    } catch (err) {
      console.error('Submit error:', err);
      alert('Failed to save term');
    }
  };

  const columns = [
    { key: 'name', title: 'Term Name' },
    { key: 'status', title: 'Status' },
    {
      key: 'termStart',
      title: 'Start Date',
      render: (val) => val ? new Date(val).toLocaleDateString() : 'N/A'
    },
    {
      key: 'termEnd',
      title: 'End Date',
      render: (val) => val ? new Date(val).toLocaleDateString() : 'N/A'
    },
    {
      key: 'actions',
      title: 'Actions',
      render: (_, row) => (
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <Button variant="outline" size="sm" onClick={() => handleViewClick(row)}>
            View
          </Button>
          <Button variant="outline" size="sm" onClick={() => handleEditClick(row)}>
            Edit
          </Button>
        </div>
      )
    }
  ];

  if (authLoading || loading) {
    return (
      <div className="page-container" style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>
        {authLoading ? 'Authenticating...' : 'Loading Academic Terms...'}
      </div>
    );
  }

  if (error) {
    return (
      <div className="page-container" style={{ padding: '2rem', textAlign: 'center', color: '#dc2626' }}>
        {error}
      </div>
    );
  }

  return (
    <div className="page-container" style={{ padding: '2rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <h2 style={{ margin: 0, color: '#1e3a8a' }}>Academic Terms Management</h2>
        {user?.role === 'administrator' && (
          <Button onClick={handleCreateClick} variant="primary">
            Create New Term
          </Button>
        )}
      </div>

      <Table
        columns={columns}
        data={terms}
        keyField="_id"
      />

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={
          modalType === 'create' ? 'Create New Academic Term' :
          modalType === 'edit' ? `Edit Term: ${selectedTerm?.name}` :
          `Term Details: ${selectedTerm?.name}`
        }
      >
        {modalType === 'view' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', fontWeight: '600' }}>Term Name</label>
                <div style={{ fontWeight: '500' }}>{selectedTerm?.name}</div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', fontWeight: '600' }}>Status</label>
                <div style={{ fontWeight: '500' }}>{selectedTerm?.status}</div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', fontWeight: '600' }}>Term Start Date</label>
                <div style={{ fontWeight: '500' }}>{selectedTerm?.termStart ? new Date(selectedTerm.termStart).toLocaleDateString() : 'N/A'}</div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', fontWeight: '600' }}>Term End Date</label>
                <div style={{ fontWeight: '500' }}>{selectedTerm?.termEnd ? new Date(selectedTerm.termEnd).toLocaleDateString() : 'N/A'}</div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', fontWeight: '600' }}>Teaching Start Date</label>
                <div style={{ fontWeight: '500' }}>{selectedTerm?.teachingStart ? new Date(selectedTerm.teachingStart).toLocaleDateString() : 'N/A'}</div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', fontWeight: '600' }}>Teaching End Date</label>
                <div style={{ fontWeight: '500' }}>{selectedTerm?.teachingEnd ? new Date(selectedTerm.teachingEnd).toLocaleDateString() : 'N/A'}</div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', fontWeight: '600' }}>Advising Deadline</label>
                <div style={{ fontWeight: '500' }}>{selectedTerm?.advisingDeadline ? new Date(selectedTerm.advisingDeadline).toLocaleDateString() : 'N/A'}</div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', fontWeight: '600' }}>Schedule Swap Deadline</label>
                <div style={{ fontWeight: '500' }}>{selectedTerm?.scheduleSwapDeadline ? new Date(selectedTerm.scheduleSwapDeadline).toLocaleDateString() : 'N/A'}</div>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.5rem' }}>
              <Button variant="outline" onClick={() => setIsModalOpen(false)}>
                Close
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div style={{ gridColumn: 'span 2' }}>
              <label htmlFor="name" style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', marginBottom: '0.25rem' }}>Term Name</label>
              <input
                id="name"
                name="name"
                value={formData.name}
                onChange={handleInputChange}
                style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                required
              />
            </div>
            <div>
              <label htmlFor="status" style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', marginBottom: '0.25rem' }}>Status</label>
              <select
                id="status"
                name="status"
                value={formData.status}
                onChange={handleInputChange}
                style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
              >
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </div>
            <div>
              <label htmlFor="termStart" style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', marginBottom: '0.25rem' }}>Term Start Date</label>
              <input
                id="termStart"
                type="date"
                name="termStart"
                value={formData.termStart}
                onChange={handleInputChange}
                style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                required
              />
            </div>
            <div>
              <label htmlFor="termEnd" style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', marginBottom: '0.25rem' }}>Term End Date</label>
              <input
                id="termEnd"
                type="date"
                name="termEnd"
                value={formData.termEnd}
                onChange={handleInputChange}
                style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                required
              />
            </div>
            <div>
              <label htmlFor="teachingStart" style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', marginBottom: '0.25rem' }}>Teaching Start Date</label>
              <input
                id="teachingStart"
                type="date"
                name="teachingStart"
                value={formData.teachingStart}
                onChange={handleInputChange}
                style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                required
              />
            </div>
            <div>
              <label htmlFor="teachingEnd" style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', marginBottom: '0.25rem' }}>Teaching End Date</label>
              <input
                id="teachingEnd"
                type="date"
                name="teachingEnd"
                value={formData.teachingEnd}
                onChange={handleInputChange}
                style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                required
              />
            </div>
            <div>
              <label htmlFor="advisingDeadline" style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', marginBottom: '0.25rem' }}>Advising Deadline</label>
              <input
                id="advisingDeadline"
                type="date"
                name="advisingDeadline"
                value={formData.advisingDeadline}
                onChange={handleInputChange}
                style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                required
              />
            </div>
            <div>
              <label htmlFor="scheduleSwapDeadline" style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', marginBottom: '0.25rem' }}>Schedule Swap Deadline</label>
              <input
                id="scheduleSwapDeadline"
                type="date"
                name="scheduleSwapDeadline"
                value={formData.scheduleSwapDeadline}
                onChange={handleInputChange}
                style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                required
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '1.5rem' }}>
            <Button variant="outline" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              {modalType === 'create' ? 'Create Term' : 'Save Changes'}
            </Button>
          </div>
        </form>
        )}
      </Modal>
    </div>
  );
}
