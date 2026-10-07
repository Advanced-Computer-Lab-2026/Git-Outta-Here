import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { offeringService } from '../../services/offeringService';
import adminService from '../../services/adminService';
import Table from '../../components/common/Table/Table';
import Loading from '../../components/common/Loading/Loading';
import ErrorMessage from '../../components/common/ErrorMessage/ErrorMessage';
import StatusBadge from '../../components/common/StatusBadge/StatusBadge';
import OfferingFormPanel from '../../components/administrator/OfferingFormModal';
import AdminSidebar, { adminPageBackground } from '../../components/administrator/AdminSidebar';

export default function OfferingsPage() {
  const navigate = useNavigate();
  const [offerings, setOfferings] = useState([]);
  const [terms, setTerms] = useState([]);
  const [selectedTerm, setSelectedTerm] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Inline panel state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [courses, setCourses] = useState([]);

  const YELLOW = '#FFCB05';

  useEffect(() => {
    loadInitialData();
  }, []);

  const loadInitialData = async () => {
    try {
      setLoading(true);
      const [termsData, coursesData] = await Promise.all([
        adminService.getTerms(),
        adminService.getCourses(),
      ]);
      setTerms(termsData);
      setCourses(coursesData);

      // Load offerings for active term by default
      const activeTerm = termsData.find(t => t.status === 'ACTIVE');
      if (activeTerm) {
        setSelectedTerm(activeTerm._id);
        fetchOfferings(activeTerm._id);
      }
    } catch (err) {
      setError(err.message || 'Failed to load initial data.');
    } finally {
      setLoading(false);
    }
  };

  const fetchOfferings = async (termId) => {
    if (!termId) return;
    try {
      setLoading(true);
      const response = await offeringService.getByTerm(termId);
      const data = Array.isArray(response) ? response : (response?.data || []);
      setOfferings(data);
    } catch (err) {
      setError(err.message || 'Failed to load offerings.');
    } finally {
      setLoading(false);
    }
  };

  const availableInstructors = Array.from(new Set([
    'Dr. Ahmed Hassan',
    'Dr. Laila Mostafa',
    'Dr. Ahmed',
    'Dr. Sara',
    'Dr. Mohamed',
    'Dr. Khaled',
    'Prof. Albus Dumbledore',
    'Prof. Minerva McGonagall',
    'Prof. Severus Snape',
    ...offerings.flatMap(o => Array.isArray(o.instructors) ? o.instructors : [])
  ])).filter(Boolean);

  const handleCreateOffering = async (formData) => {
    try {
      setError(null);
      const payload = {
        courseId: formData.courseId || formData.course,
        termId: formData.termId || formData.term,
        instructors: Array.isArray(formData.instructors)
          ? formData.instructors.map(s => String(s).trim()).filter(Boolean)
          : [],
        eligibleGroups: (formData.eligibleGroups || []).map(g => ({
          major: String(g.major || 'CS').trim().toUpperCase(),
          semester: Number(g.semester) || 1
        })),
        publicationStatus: formData.publicationStatus || 'draft',
        slots: Array.isArray(formData.slots) ? formData.slots : []
      };

      console.log('Submitting offering payload to POST /api/offerings:', payload);
      const response = await offeringService.create(payload);
      const created = response?.data || response;
      const createdId = created?._id || created?.id;

      setIsModalOpen(false);

      if (createdId) {
        navigate(`/admin/offerings/${createdId}`);
      } else {
        fetchOfferings(selectedTerm);
      }
    } catch (err) {
      console.error('Save offering HTTP error:', err);
      const details = err.response?.data?.details;
      const message = err.response?.data?.message || err.message || 'Failed to create offering.';
      const fullError = Array.isArray(details) && details.length > 0
        ? `${message}\n• ${details.join('\n• ')}`
        : message;

      console.error('Backend validation error details:', details || message);
      setError(fullError);
      alert(fullError);
    }
  };

  const filteredOfferings = (Array.isArray(offerings) ? offerings : []).filter(off => {
    const search = searchTerm.toLowerCase().trim();
    if (!search) return true;
    const courseCode = (off.course?.courseCode || off.course?.code || '').toLowerCase();
    const courseName = (off.course?.courseName || off.course?.name || '').toLowerCase();
    const instructors = Array.isArray(off.instructors) ? off.instructors.join(' ').toLowerCase() : '';
    const status = (off.publicationStatus || '').toLowerCase();
    return (
      courseCode.includes(search) ||
      courseName.includes(search) ||
      instructors.includes(search) ||
      status.includes(search)
    );
  });

  const columns = [
    {
      title: 'Course Code',
      key: 'course',
      render: (val) => val?.courseCode || val?.code || 'N/A'
    },
    {
      title: 'Course Name',
      key: 'course',
      render: (val) => val?.courseName || val?.name || 'N/A'
    },
    { title: 'Instructors', key: 'instructors', render: (val) => val?.join(', ') },
    { title: 'Status', key: 'publicationStatus', render: (val) => <StatusBadge status={val} /> },
    {
      title: 'Actions',
      key: 'actions',
      render: (_, row) => (
        <button
          type="button"
          onClick={() => navigate(`/admin/offerings/${row._id}`)}
          style={{
            padding: '0.35rem 0.85rem',
            borderRadius: '50px',
            border: '1px solid #F59E0B',
            background: '#FEF3C7',
            color: '#92400E',
            fontWeight: 600,
            fontSize: '0.8rem',
            cursor: 'pointer',
            boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
            transition: 'background-color 0.2s',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = '#FDE68A'; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = '#FEF3C7'; }}
        >
          View Details
        </button>
      ),
    },
  ];

  return (
    <div style={{ ...adminPageBackground, minHeight: '100vh', padding: 24, display: 'flex', gap: 24, alignItems: 'flex-start' }}>
      <AdminSidebar />

      <main style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <h1 style={{ margin: 0, fontSize: '2rem', fontWeight: 600, color: '#000000' }}>Course Offerings</h1>
            <p style={{ color: '#64748b', margin: '0.25rem 0 0 0' }}>Manage course offerings, instructors, and their slots for the academic term.</p>
          </div>
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            style={{
              height: 36,
              padding: '0 20px',
              borderRadius: '50px',
              border: 'none',
              cursor: 'pointer',
              background: YELLOW,
              color: '#000000',
              fontWeight: 600,
              fontSize: 14,
              boxShadow: '0px 4px 6px rgba(251, 191, 36, 0.4)',
            }}
          >
            + Create Course Offering
          </button>
        </header>

        {error && <ErrorMessage message={error} />}

        <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', background: '#fffbe6', padding: '1rem', borderRadius: '16px', border: '1px solid #FFCB05', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', flex: 1 }}>
            <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Academic Term</label>
            <select
              value={selectedTerm}
              onChange={(e) => {
                setSelectedTerm(e.target.value);
                fetchOfferings(e.target.value);
              }}
              style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid #cbd5e1' }}
            >
              <option value="">Select Term</option>
              {terms.map(t => <option key={t._id} value={t._id}>{t.name}</option>)}
            </select>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', flex: 2 }}>
            <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Search</label>
            <input
              type="text"
              placeholder="Search by course code, name, or instructor..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid #cbd5e1' }}
            >
            </input>
          </div>
        </div>

        {/* Inline create/edit panel — pushes the list down when open */}
        <OfferingFormPanel
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onSubmit={handleCreateOffering}
          courses={courses}
          terms={terms}
          instructorsList={availableInstructors}
        />

        {loading && offerings.length === 0 ? (
          <Loading />
        ) : (
          <div style={{ background: '#fff', borderRadius: '16px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)', overflow: 'hidden' }}>
            <Table columns={columns} data={filteredOfferings} keyField="_id" />
          </div>
        )}
      </main>
    </div>
  );
}
