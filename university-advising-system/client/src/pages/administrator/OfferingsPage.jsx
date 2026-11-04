import React, { useState, useEffect, useContext } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { offeringService } from '../../services/offeringService';
import adminService from '../../services/adminService';
import Table from '../../components/common/Table/Table';
import Loading from '../../components/common/Loading/Loading';
import StatusBadge from '../../components/common/StatusBadge/StatusBadge';
import OfferingFormModal from '../../components/administrator/OfferingFormModal';
import { AuthContext } from '../../context/AuthContext';
import './adminOfferings.css';

export default function OfferingsPage() {
  const { user } = useContext(AuthContext);
  const navigate = useNavigate();
  const location = useLocation();
  const { id: offeringId } = useParams();
  const isCreatePage = location.pathname === '/admin/offerings/new';
  const isEditPage = location.pathname.endsWith('/edit');
  const isFormPage = isCreatePage || isEditPage;

  const [offerings, setOfferings] = useState([]);
  const [currentTerm, setCurrentTerm] = useState(null);
  const [terms, setTerms] = useState([]);
  const [courses, setCourses] = useState([]);
  const [editingOffering, setEditingOffering] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [publicationFilter, setPublicationFilter] = useState('all'); // 'all' | 'published' | 'draft'
  const [offeringToDelete, setOfferingToDelete] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    loadInitialData();
  }, []);

  const loadInitialData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [termsData, coursesData, activeTerm, offeringData] = await Promise.all([
        adminService.getTerms(),
        adminService.getCourses(),
        adminService.getCurrentTerm(),
        isEditPage ? offeringService.getById(offeringId) : Promise.resolve(null),
      ]);

      setTerms(termsData || []);
      setCourses(coursesData || []);

      // Determine current term (active term or first active term in list)
      const resolvedTerm =
        activeTerm ||
        (Array.isArray(termsData) ? termsData.find((t) => t.status === 'ACTIVE') || termsData[0] : null);

      setCurrentTerm(resolvedTerm);
      setEditingOffering(offeringData?.data || offeringData);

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

  const handleUpdateOffering = async (formData) => {
    try {
      const payload = {
        instructors: (formData.instructors || []).map((name) => String(name).trim()).filter(Boolean),
        eligibleGroups: (formData.eligibleGroups || []).map((group) => ({
          major: String(group.major || 'CS').trim().toUpperCase(),
          semester: Number(group.semester) || 1,
        })),
        publicationStatus: formData.publicationStatus || 'draft',
      };

      await offeringService.update(offeringId, payload);
      navigate(`/admin/offerings/${offeringId}`, { replace: true });
    } catch (err) {
      const details = err.response?.data?.details;
      const message = err.response?.data?.message || err.message || 'Failed to update offering.';
      const fullError = Array.isArray(details) && details.length > 0
        ? `${message}\n• ${details.join('\n• ')}`
        : message;
      setError(fullError);
      throw new Error(fullError);
    }
  };

  const handleDeleteOffering = async () => {
    if (!offeringToDelete) return;
    try {
      setDeleting(true);
      setDeleteError('');
      await offeringService.delete(offeringToDelete._id);
      setOfferings((previous) => previous.filter((offering) => offering._id !== offeringToDelete._id));
      setNotice('Course offering deleted.');
      setOfferingToDelete(null);
    } catch (err) {
      const details = err.response?.data?.details;
      const message = err.response?.data?.message || err.message || 'Could not delete this course offering.';
      setDeleteError(Array.isArray(details) && details.length > 0
        ? `${message}\n• ${details.join('\n• ')}`
        : message);
    } finally {
      setDeleting(false);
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
    {
      title: 'Actions',
      key: 'actions',
      nowrap: true,
      render: (_, offering) => user?.role === 'administrator' ? (
        <div className="admin-offerings__row-actions">
          <button
            type="button"
            className="admin-offerings__small-button"
            onClick={() => navigate(`/admin/offerings/${offering._id}/edit`)}
          >
            Edit
          </button>
          <button
            type="button"
            className="admin-offerings__small-button is-danger"
            onClick={() => {
              setDeleteError('');
              setNotice('');
              setOfferingToDelete(offering);
            }}
          >
            Delete
          </button>
        </div>
      ) : null
    },
  ];

  return (
    <div className="admin-offerings">
      <header className="admin-offerings__heading">
        <div>
          <h2>{isCreatePage ? 'Create Course Offering' : isEditPage ? 'Edit Course Offering' : 'Course Offerings'}</h2>
        </div>
        {!isFormPage && (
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
      {notice && <div className="admin-offerings__notice" role="status">{notice}</div>}

      {!isFormPage && (
        <section className="admin-offerings__filters" aria-label="Course offering filters">
          <div className="admin-offerings__filter-field admin-offerings__filter-field--search">
            <label htmlFor="offering-search">Search Offerings</label>
            <input
              id="offering-search"
              type="search"
              placeholder="Search by course code, name, or instructor"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <div className="admin-offerings__filter-field">
            <span className="admin-offerings__filter-label">Publication Status:</span>
            <div className="admin-offerings__status-btn-group" role="group" aria-label="Filter by publication status">
              <button
                type="button"
                className={`admin-offerings__status-btn ${publicationFilter === 'all' ? 'is-active' : ''}`}
                aria-pressed={publicationFilter === 'all'}
                onClick={() => setPublicationFilter('all')}
              >
                All
              </button>
              <button
                type="button"
                className={`admin-offerings__status-btn ${publicationFilter === 'published' ? 'is-active' : ''}`}
                aria-pressed={publicationFilter === 'published'}
                onClick={() => setPublicationFilter('published')}
              >
                Published
              </button>
              <button
                type="button"
                className={`admin-offerings__status-btn ${publicationFilter === 'draft' ? 'is-active' : ''}`}
                aria-pressed={publicationFilter === 'draft'}
                onClick={() => setPublicationFilter('draft')}
              >
                Draft
              </button>
            </div>
          </div>

          <button type="button" className="admin-offerings__clear" onClick={clearFilters}>
            Clear Filters
          </button>
        </section>
      )}

      {isFormPage && (
        <OfferingFormModal
          isOpen
          presentation="page"
          onClose={() => navigate(isEditPage ? `/admin/offerings/${offeringId}` : '/admin/offerings')}
          onSubmit={isEditPage ? handleUpdateOffering : handleCreateOffering}
          courses={courses}
          terms={terms}
          currentTerm={currentTerm}
          instructorsList={availableInstructors}
          initialData={isEditPage
            ? editingOffering || {}
            : currentTerm ? { term: currentTerm._id, termId: currentTerm._id } : {}}
        />
      )}

      {!isFormPage && loading && offerings.length === 0 ? (
        <div className="admin-offerings__state">
          <Loading />
        </div>
      ) : (
        !isFormPage && (
          <Table
            columns={columns}
            data={filteredOfferings}
            keyField="_id"
            className="admin-offerings__table"
            onRowClick={(offering) => navigate(`/admin/offerings/${offering._id}`)}
          />
        )
      )}
      {offeringToDelete && (
        <div
          className="admin-offering-confirm__backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !deleting) setOfferingToDelete(null);
          }}
        >
          <section
            className="admin-offering-confirm"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="offering-delete-title"
            aria-describedby="offering-delete-description"
          >
            <div className="admin-offering-confirm__icon" aria-hidden="true">!</div>
            <p className="admin-offering-confirm__eyebrow">Course Offering</p>
            <h2 id="offering-delete-title">Delete this course offering?</h2>
            <p id="offering-delete-description">
              {offeringToDelete.course?.courseCode || offeringToDelete.course?.code || 'This offering'} will be permanently removed. This action cannot be undone.
            </p>
            {deleteError && <p className="admin-offering-confirm__error" role="alert">{deleteError}</p>}
            <div className="admin-offering-confirm__actions">
              <button
                type="button"
                className="admin-offerings__secondary"
                onClick={() => setOfferingToDelete(null)}
                disabled={deleting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-offerings__danger"
                onClick={handleDeleteOffering}
                disabled={deleting}
              >
                {deleting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
