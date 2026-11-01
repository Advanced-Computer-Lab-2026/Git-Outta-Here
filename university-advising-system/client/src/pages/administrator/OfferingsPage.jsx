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
  const [currentTerm, setCurrentTerm] = useState(null);
  const [terms, setTerms] = useState([]);
  const [courses, setCourses] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [publicationFilter, setPublicationFilter] = useState('all'); // 'all' | 'published' | 'draft'
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    loadInitialData();
  }, []);

  const loadInitialData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [termsData, coursesData, activeTerm] = await Promise.all([
        adminService.getTerms(),
        adminService.getCourses(),
        adminService.getCurrentTerm(),
      ]);

      setTerms(termsData || []);
      setCourses(coursesData || []);

      // Determine current term (active term or first active term in list)
      const resolvedTerm =
        activeTerm ||
        (Array.isArray(termsData) ? termsData.find((t) => t.status === 'ACTIVE') || termsData[0] : null);

      setCurrentTerm(resolvedTerm);

      if (resolvedTerm?._id) {
        await fetchOfferings(resolvedTerm._id);
      } else {
        await fetchOfferings('');
      }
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
    setPublicationFilter('all');
    if (currentTerm?._id) {
      fetchOfferings(currentTerm._id);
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
    ...offerings.flatMap((o) => (Array.isArray(o.instructors) ? o.instructors : []))
  ])).filter(Boolean);

  const handleCreateOffering = async (formData) => {
    try {
      setError(null);
      const payload = {
        courseId: formData.courseId || formData.course,
        termId: formData.termId || formData.term || currentTerm?._id,
        instructors: Array.isArray(formData.instructors)
          ? formData.instructors.map((s) => String(s).trim()).filter(Boolean)
          : [],
        eligibleGroups: (formData.eligibleGroups || []).map((g) => ({
          major: String(g.major || 'CS').trim().toUpperCase(),
          semester: Number(g.semester) || 1
        })),
        publicationStatus: formData.publicationStatus || 'draft',
        slots: Array.isArray(formData.slots) ? formData.slots : []
      };

      const response = await offeringService.create(payload);
      const created = response?.data || response;
      const createdId = created?._id || created?.id;

      if (createdId) {
        navigate(`/admin/offerings/${createdId}`);
      } else if (currentTerm?._id) {
        fetchOfferings(currentTerm._id);
      }
    } catch (err) {
      console.error('Save offering HTTP error:', err);
      const details = err.response?.data?.details;
      const message = err.response?.data?.message || err.message || 'Failed to create offering.';
      const fullError = Array.isArray(details) && details.length > 0
        ? `${message}\n• ${details.join('\n• ')}`
        : message;

      setError(fullError);
      throw new Error(fullError);
    }
  };

  // Filter offerings by publicationStatus button filter and search input
  const filteredOfferings = (Array.isArray(offerings) ? offerings : []).filter((off) => {
    // 1. Publication status filter
    const status = (off.publicationStatus || 'draft').toLowerCase();
    if (publicationFilter === 'published' && status !== 'published') {
      return false;
    }
    if (publicationFilter === 'draft' && status === 'published') {
      return false;
    }

    // 2. Search query filter (only course code, name, instructors, status)
    const search = searchTerm.toLowerCase().trim();
    if (!search) return true;

    const courseCode = (off.course?.courseCode || off.course?.code || '').toLowerCase();
    const courseName = (off.course?.courseName || off.course?.name || '').toLowerCase();
    const instructors = Array.isArray(off.instructors) ? off.instructors.join(' ').toLowerCase() : '';

    return (
      courseCode.includes(search) ||
      courseName.includes(search) ||
      instructors.includes(search) ||
      status.includes(search)
    );
  });

  // Table columns (Academic Term removed!)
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
    {
      title: 'Instructors',
      key: 'instructors',
      render: (val) => (Array.isArray(val) && val.length > 0 ? val.join(', ') : 'None assigned')
    },
    {
      title: 'Status',
      key: 'publicationStatus',
      render: (val) => <StatusBadge status={val} />
    },
  ];

  return (
    <div className="admin-offerings">
      <header className="admin-offerings__heading">
        <div>
          <p className="admin-offerings__eyebrow">
            Scheduling {currentTerm ? `• ${currentTerm.name} (Current Term)` : ''}
          </p>
          <h2>{isCreatePage ? 'Create Course Offering' : 'Course Offerings'}</h2>
          <span>
            {isCreatePage
              ? 'Create a course offering and define its instructors and eligible student groups.'
              : `Manage courses, instructors, and available slots for ${currentTerm?.name || 'the current academic term'}.`}
          </span>
        </div>
        {!isCreatePage && (
          <button
            type="button"
            className="admin-offerings__create"
            onClick={() => navigate('/admin/offerings/new')}
          >
            Create Course Offering
          </button>
        )}
      </header>

      {error && (
        <div className="admin-offerings__error" role="alert">
          {error}
        </div>
      )}

      {!isCreatePage && (
        <section className="admin-offerings__filters" aria-label="Course offering filters">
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
            <label>Publication Status</label>
            <div className="admin-offerings__status-btn-group" role="group" aria-label="Filter by publication status">
              <button
                type="button"
                className={`admin-offerings__status-btn ${publicationFilter === 'all' ? 'is-active' : ''}`}
                onClick={() => setPublicationFilter('all')}
              >
                All
              </button>
              <button
                type="button"
                className={`admin-offerings__status-btn ${publicationFilter === 'published' ? 'is-active' : ''}`}
                onClick={() => setPublicationFilter('published')}
              >
                Published
              </button>
              <button
                type="button"
                className={`admin-offerings__status-btn ${publicationFilter === 'draft' ? 'is-active' : ''}`}
                onClick={() => setPublicationFilter('draft')}
              >
                Not Published
              </button>
            </div>
          </div>

          <button type="button" className="admin-offerings__clear" onClick={clearFilters}>
            Clear Filters
          </button>
        </section>
      )}

      {isCreatePage && (
        <OfferingFormModal
          isOpen
          presentation="page"
          onClose={() => navigate('/admin/offerings')}
          onSubmit={handleCreateOffering}
          courses={courses}
          terms={terms}
          currentTerm={currentTerm}
          instructorsList={availableInstructors}
          initialData={currentTerm ? { term: currentTerm._id, termId: currentTerm._id } : {}}
        />
      )}

      {!isCreatePage && loading && offerings.length === 0 ? (
        <div className="admin-offerings__state">
          <Loading />
        </div>
      ) : (
        !isCreatePage && (
          <Table
            columns={columns}
            data={filteredOfferings}
            keyField="_id"
            className="admin-offerings__table"
            onRowClick={(offering) => navigate(`/admin/offerings/${offering._id}`)}
          />
        )
      )}
    </div>
  );
}
