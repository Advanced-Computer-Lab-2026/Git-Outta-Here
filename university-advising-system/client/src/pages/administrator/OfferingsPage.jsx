import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { offeringService } from '../../services/offeringService';
import adminService from '../../services/adminService';
import Table from '../../components/common/Table/Table';
import Loading from '../../components/common/Loading/Loading';
import StatusBadge from '../../components/common/StatusBadge/StatusBadge';
import OfferingFormModal from '../../components/administrator/OfferingFormModal';
import './adminOfferings.css';

export default function OfferingsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const isCreatePage = location.pathname === '/admin/offerings/new';
  const [offerings, setOfferings] = useState([]);
  const [terms, setTerms] = useState([]);
  const [selectedTerm, setSelectedTerm] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [courses, setCourses] = useState([]);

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
      setSelectedTerm('');
      await fetchOfferings('');
    } catch (err) {
      setError(err.message || 'Failed to load initial data.');
    } finally {
      setLoading(false);
    }
  };

  const fetchOfferings = async (termId) => {
    try {
      setLoading(true);
      setError(null);
      setOfferings([]);
      const response = termId
        ? await offeringService.getByTerm(termId)
        : await offeringService.getAll();
      const data = Array.isArray(response) ? response : (response?.data || []);
      setOfferings(data);
    } catch (err) {
      setError(err.message || 'Failed to load offerings.');
    } finally {
      setLoading(false);
    }
  };

  const clearFilters = () => {
    setSearchTerm('');
    setSelectedTerm('');
    fetchOfferings('');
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
      throw new Error(fullError);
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
    { title: 'Academic Term', key: 'term', render: (val) => val?.name || 'N/A' },
    { title: 'Status', key: 'publicationStatus', render: (val) => <StatusBadge status={val} /> },
  ];

  return (
    <div className="admin-offerings">
        <header className="admin-offerings__heading">
          <div>
            <p className="admin-offerings__eyebrow">Scheduling</p>
            <h2>{isCreatePage ? 'Create Course Offering' : 'Course Offerings'}</h2>
            <span>
              {isCreatePage
                ? 'Create a course offering and define its term, instructors, and eligible student groups.'
                : 'Manage courses, instructors, and available slots for each academic term.'}
            </span>
          </div>
            {!isCreatePage && (
              <button type="button" className="admin-offerings__create" onClick={() => navigate('/admin/offerings/new')}>
                Create Course Offering
              </button>
            )}
          </header>

          {error && (
          <div className="admin-offerings__error" role="alert">
            {error}
          </div>
        )}

        {!isCreatePage && <section className="admin-offerings__filters" aria-label="Course offering filters">
          <div className="admin-offerings__filter-field admin-offerings__filter-field--search">
            <label htmlFor="offering-search">Search Offerings</label>
            <input
              id="offering-search"
              type="text"
              placeholder="Search by course code, name, instructor, or status"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <div className="admin-offerings__filter-field">
            <label htmlFor="offering-term-filter">Academic Term:</label>
            <select
              id="offering-term-filter"
              value={selectedTerm}
              onChange={(e) => {
                setSelectedTerm(e.target.value);
                fetchOfferings(e.target.value);
              }}
            >
              <option value="">Select Term</option>
              {terms.map(t => <option key={t._id} value={t._id}>{t.name}</option>)}
            </select>
          </div>
          <button type="button" className="admin-offerings__clear" onClick={clearFilters}>
            Clear Filters
          </button>
        </section>}

        {isCreatePage && (
          <OfferingFormModal
            isOpen
            presentation="page"
            onClose={() => navigate('/admin/offerings')}
            onSubmit={handleCreateOffering}
            courses={courses}
            terms={terms}
            instructorsList={availableInstructors}
          />
        )}

        {!isCreatePage && loading && offerings.length === 0 ? (
          <div className="admin-offerings__state"><Loading /></div>
        ) : !isCreatePage && (
          <Table
            columns={columns}
            data={filteredOfferings}
            keyField="_id"
            className="admin-offerings__table"
            onRowClick={(offering) => navigate(`/admin/offerings/${offering._id}`)}
          />
        )}
    </div>
  );
}
