import React, { useState, useEffect, useContext } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { offeringService } from '../../services/offeringService';
import { courseService } from '../../services/courseService';
import adminService from '../../services/adminService';
import Table from '../../components/common/Table/Table';
import Loading from '../../components/common/Loading/Loading';
import Modal from '../../components/common/Modal/Modal';
import SearchBar from '../../components/common/SearchBar/SearchBar';
import OfferingFormModal from '../../components/administrator/OfferingFormModal';
import { AuthContext } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import './adminOfferings.css';
import './adminCourses.css';

export default function OfferingsPage() {
  const { user } = useContext(AuthContext);
  const { showSuccess } = useToast();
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [statusTogglingId, setStatusTogglingId] = useState(null);
  const [publishingAll, setPublishingAll] = useState(false);

  // Duplication Modal State
  const [isDuplicateModalOpen, setIsDuplicateModalOpen] = useState(false);
  const [sourceTermId, setSourceTermId] = useState('');
  const [targetTerm, setTargetTerm] = useState(null);
  const [duplicating, setDuplicating] = useState(false);
  const [duplicateError, setDuplicateError] = useState('');
  const [duplicateResults, setDuplicateResults] = useState(null);

  useEffect(() => {
    loadInitialData();
  }, []);

  // When navigating to /edit route, ensure offering details are loaded
  useEffect(() => {
    if (isEditPage && offeringId && (!editingOffering || String(editingOffering._id || editingOffering.id) !== String(offeringId))) {
      offeringService.getById(offeringId)
        .then((res) => {
          setEditingOffering(res?.data || res);
        })
        .catch((err) => {
          setError(err.message || 'Failed to load course offering details.');
        });
    }
  }, [isEditPage, offeringId, editingOffering]);

  // React to URL ?termId= changes
  useEffect(() => {
    if (terms.length > 0 && !isFormPage) {
      const queryParams = new URLSearchParams(location.search);
      const queryTermId = queryParams.get('termId');
      if (queryTermId && queryTermId !== currentTerm?._id) {
        const found = terms.find((t) => String(t._id || t.id) === String(queryTermId));
        if (found) {
          setCurrentTerm(found);
          fetchOfferings(found._id);
        }
      }
    }
  }, [location.search, terms, isFormPage]);

  const loadInitialData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [termsData, coursesRes, activeTerm, offeringData] = await Promise.all([
        adminService.getTerms(),
        courseService.getAll({ includeInactive: true }),
        adminService.getCurrentTerm(),
        isEditPage ? offeringService.getById(offeringId) : Promise.resolve(null),
      ]);

      const loadedTerms = Array.isArray(termsData) ? termsData : [];
      setTerms(loadedTerms);

      let loadedCourses = [];
      if (Array.isArray(coursesRes?.data)) loadedCourses = coursesRes.data;
      else if (Array.isArray(coursesRes)) loadedCourses = coursesRes;
      else if (Array.isArray(coursesRes?.courses)) loadedCourses = coursesRes.courses;
      setCourses(loadedCourses);

      // Check URL query param for termId first!
      const queryParams = new URLSearchParams(location.search);
      const queryTermId = queryParams.get('termId');
      let resolvedTerm = null;
      if (queryTermId) {
        resolvedTerm = loadedTerms.find((t) => String(t._id || t.id) === String(queryTermId)) || null;
      }
      if (!resolvedTerm) {
        resolvedTerm =
          activeTerm ||
          (loadedTerms.find((t) => t.status === 'ACTIVE') || loadedTerms[0] || null);
      }

      setCurrentTerm(resolvedTerm);
      setTargetTerm(resolvedTerm);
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

  const handleTermChange = (termId) => {
    const found = terms.find((t) => String(t._id || t.id) === String(termId));
    if (found) {
      setCurrentTerm(found);
      setTargetTerm(found);
      navigate(`/admin/offerings?termId=${found._id}`, { replace: true });
      fetchOfferings(found._id);
    }
  };

  const handleQuickToggleStatus = async (offering) => {
    const nextStatus = offering.publicationStatus === 'published' ? 'draft' : 'published';
    setStatusTogglingId(offering._id);
    setError(null);
    try {
      await offeringService.toggleStatus(offering._id, nextStatus);
      showSuccess(`Offering marked as ${nextStatus}.`);
      if (currentTerm?._id) {
        await fetchOfferings(currentTerm._id);
      }
    } catch (err) {
      const message = err.response?.data?.message || err.message || 'Failed to update publication status.';
      const details = err.response?.data?.details;
      const fullMsg = Array.isArray(details) && details.length > 0 ? `${message}\n• ${details.join('\n• ')}` : message;
      setError(fullMsg);
    } finally {
      setStatusTogglingId(null);
    }
  };

  const handlePublishAllDrafts = async () => {
    const draftOfferings = (offerings || []).filter((o) => (o.publicationStatus || 'draft') === 'draft');
    if (!draftOfferings.length) return;
    if (!window.confirm(`Publish all ${draftOfferings.length} draft course offerings for ${currentTerm?.name || 'this term'}?`)) {
      return;
    }
    setPublishingAll(true);
    setError(null);
    let successCount = 0;
    const errors = [];
    for (const off of draftOfferings) {
      try {
        await offeringService.toggleStatus(off._id, 'published');
        successCount++;
      } catch (err) {
        const msg = err.response?.data?.message || err.message;
        errors.push(`${off.course?.courseCode || 'Offering'}: ${msg}`);
      }
    }
    setPublishingAll(false);
    if (successCount > 0) {
      showSuccess(`Published ${successCount} course offerings.`);
    }
    if (errors.length > 0) {
      setError(`Some offerings could not be published:\n• ${errors.join('\n• ')}`);
    }
    if (currentTerm?._id) {
      fetchOfferings(currentTerm._id);
    }
  };

  const handleDuplicateSubmit = async (e) => {
    e.preventDefault();
    const resolvedTarget = targetTerm || currentTerm;
    if (!resolvedTarget?._id) {
      setDuplicateError('Target term is required.');
      return;
    }
    const source = terms.find((t) => t._id === sourceTermId);
    if (!source) {
      setDuplicateError('Please select a valid source term.');
      return;
    }
    const match = source.name?.trim().match(/^(Winter|Spring|Summer)\s+(\d{4})$/i);
    if (!match) {
      setDuplicateError(`Invalid source term name "${source.name}". Expected format: Season YYYY (e.g. Winter 2026).`);
      return;
    }

    setDuplicating(true);
    setDuplicateError('');
    try {
      const result = await offeringService.duplicate({
        sourceSeason: match[1],
        sourceYear: match[2],
        targetTermId: resolvedTarget._id,
      });
      const data = result?.data || result;
      setDuplicateResults(data);
      showSuccess('Duplication process completed.');
      if (resolvedTarget._id === currentTerm?._id) {
        await fetchOfferings(resolvedTarget._id);
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Could not duplicate offerings.';
      setDuplicateError(msg);
    } finally {
      setDuplicating(false);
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
      showSuccess('Course offering updated successfully.');
      navigate(`/admin/offerings/${offeringId}`);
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
      showSuccess('Course offering deleted.');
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

  // Table columns: code, name, status, and action buttons
  const columns = [
    {
      title: 'Course Code',
      key: 'courseCode',
      render: (_, off) => <span className="admin-offerings__course-code">{off.course?.courseCode || off.course?.code || '—'}</span>
    },
    {
      title: 'Course Name',
      key: 'courseName',
      render: (_, off) => <span className="admin-offerings__course-name">{off.course?.courseName || off.course?.name || '—'}</span>
    },
    {
      title: 'Status',
      key: 'publicationStatus',
      render: (_, off) => {
        const isPublished = off.publicationStatus === 'published';
        return (
          <span className={`admin-offerings__status-text ${isPublished ? 'is-published' : 'is-draft'}`}>
            <span className="admin-offerings__status-dot" aria-hidden="true" />
            {isPublished ? 'Published' : 'Draft'}
          </span>
        );
      }
    },
    {
      title: 'Actions',
      key: 'actions',
      nowrap: true,
      align: 'center',
      render: (_, offering) => user?.role === 'administrator' ? (
        <div className="admin-offerings__row-actions">
          <button
            type="button"
            className={`admin-offerings__small-button ${offering.publicationStatus === 'published' ? 'is-unpublish' : 'is-publish'}`}
            onClick={(e) => {
              e.stopPropagation();
              handleQuickToggleStatus(offering);
            }}
            disabled={statusTogglingId === offering._id}
          >
            {statusTogglingId === offering._id ? '…' : (offering.publicationStatus === 'published' ? 'Unpublish' : 'Publish')}
          </button>
        </div>
      ) : null
    },
  ];

  return (
    <div className="admin-offerings">
      <header className="admin-offerings__heading">
        <div>
          <p className="admin-offerings__eyebrow">Academic</p>
          <h2>
            {isCreatePage ? 'Create Course Offering' : isEditPage ? 'Edit Course Offering' : (
              currentTerm ? `Course Offerings · ${currentTerm.name}` : 'Course Offerings'
            )}
          </h2>
        </div>
        {!isFormPage && user?.role === 'administrator' && (
          <div className="admin-offerings__heading-actions">
            <button
              type="button"
              className="admin-offerings__secondary-action"
              onClick={() => {
                setDuplicateError('');
                setDuplicateResults(null);
                setSourceTermId('');
                setTargetTerm(currentTerm);
                setIsDuplicateModalOpen(true);
              }}
            >
              Duplicate Offerings
            </button>
            <button
              type="button"
              className="admin-offerings__create"
              onClick={() => navigate(`/admin/offerings/new${currentTerm?._id ? `?termId=${currentTerm._id}` : ''}`)}
            >
              Create Offering
            </button>
          </div>
        )}
      </header>

      {error && (
        <div className="admin-offerings__error" role="alert">
          {error}
        </div>
      )}

      {!isFormPage && (
        <section className="admin-offerings__filters" aria-label="Course offering filters">
          <div className="admin-offerings__search">
            <label htmlFor="offering-search">Search Offerings</label>
            <SearchBar
              id="offering-search"
              value={searchTerm}
              onChange={setSearchTerm}
              placeholder="Search by course code, name, or instructor"
            />
          </div>

          <div className="admin-offerings__filter-field admin-offerings__filter-field--term">
            <label htmlFor="offering-term-select">Academic Term</label>
            <select
              id="offering-term-select"
              value={currentTerm?._id || ''}
              onChange={(e) => handleTermChange(e.target.value)}
              className="admin-offerings__term-select"
            >
              {terms.map((t) => (
                <option key={t._id} value={t._id}>
                  {t.name} {t.status === 'ACTIVE' ? '(Active)' : ''}
                </option>
              ))}
            </select>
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
        isEditPage && !editingOffering ? (
          <div className="admin-offerings__state" style={{ minHeight: '320px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Loading message="Loading offering details…" />
          </div>
        ) : (
          <OfferingFormModal
            isOpen
            presentation="page"
            isEditing={isEditPage}
            onClose={() => {
              if (isEditPage && offeringId) {
                navigate(`/admin/offerings/${offeringId}`);
              } else {
                const queryParams = new URLSearchParams(location.search);
                if (queryParams.get('from') === 'courses') {
                  navigate('/admin/courses');
                } else if (currentTerm?._id) {
                  navigate(`/admin/offerings?termId=${currentTerm._id}`);
                } else {
                  navigate('/admin/offerings');
                }
              }
            }}
            onSubmit={isEditPage ? handleUpdateOffering : handleCreateOffering}
            courses={courses}
            terms={terms}
            currentTerm={currentTerm}
            instructorsList={availableInstructors}
            initialData={isEditPage
              ? editingOffering || {}
              : {
                  term: currentTerm?._id,
                  termId: currentTerm?._id,
                  ...(new URLSearchParams(location.search).get('courseId') ? {
                    course: new URLSearchParams(location.search).get('courseId'),
                    courseId: new URLSearchParams(location.search).get('courseId'),
                  } : {})
                }}
          />
        )
      )}

      {!isFormPage && loading && offerings.length === 0 ? (
        <div className="admin-offerings__state">
          <Loading />
        </div>
      ) : (
        !isFormPage && (
          filteredOfferings.length === 0 ? (
            <div className="admin-offerings__empty-state">
              <h3>No Course Offerings Found</h3>
              <p>
                {searchTerm || publicationFilter !== 'all'
                  ? 'No course offerings match your filter criteria.'
                  : `There are no course offerings configured for ${currentTerm?.name || 'this term'} yet.`}
              </p>
            </div>
          ) : (
            <Table
              columns={columns}
              data={filteredOfferings}
              keyField="_id"
              className="admin-offerings__table"
              onRowClick={(offering) => navigate(`/admin/offerings/${offering._id}`)}
            />
          )
        )
      )}

      {/* Duplicate Offerings Modal (Req 24) */}
      {isDuplicateModalOpen && (
        <Modal
          isOpen={isDuplicateModalOpen}
          onClose={() => {
            if (!duplicating) {
              setIsDuplicateModalOpen(false);
              setDuplicateResults(null);
              setDuplicateError('');
            }
          }}
          title={duplicateResults ? 'Duplication Results' : `Duplicate Offerings into ${targetTerm?.name || currentTerm?.name || 'Target Term'}`}
          className="admin-offerings__duplicate-modal"
        >
          {duplicateResults ? (
            <div className="admin-offerings__dup-results">
              <div className="admin-offerings__dup-section">
                <h4 className="admin-offerings__dup-title is-success">
                  Created Draft Offerings ({duplicateResults.created?.length || 0})
                </h4>
                <div className="admin-offerings__dup-list">
                  {duplicateResults.created?.length > 0 ? (
                    duplicateResults.created.map((c, i) => (
                      <span key={i} className="admin-offerings__dup-chip is-success">{c}</span>
                    ))
                  ) : (
                    <p className="admin-offerings__dup-empty">No new offerings created.</p>
                  )}
                </div>
              </div>

              {duplicateResults.skipped?.length > 0 && (
                <div className="admin-offerings__dup-section">
                  <h4 className="admin-offerings__dup-title is-warning">
                    Skipped (Already Offered) ({duplicateResults.skipped.length})
                  </h4>
                  <div className="admin-offerings__dup-list">
                    {duplicateResults.skipped.map((c, i) => (
                      <span key={i} className="admin-offerings__dup-chip is-warning">{c}</span>
                    ))}
                  </div>
                </div>
              )}

              {duplicateResults.conflicts?.length > 0 && (
                <div className="admin-offerings__dup-section">
                  <h4 className="admin-offerings__dup-title is-danger">
                    Flagged Conflicts ({duplicateResults.conflicts.length})
                  </h4>
                  <ul className="admin-offerings__dup-conflicts">
                    {duplicateResults.conflicts.map((conf, i) => (
                      <li key={i}>{conf}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="admin-offerings__dup-actions">
                <button
                  type="button"
                  className="admin-offerings__primary"
                  onClick={() => {
                    setIsDuplicateModalOpen(false);
                    setDuplicateResults(null);
                    if (targetTerm?._id) {
                      setCurrentTerm(targetTerm);
                      navigate(`/admin/offerings?termId=${targetTerm._id}`, { replace: true });
                      fetchOfferings(targetTerm._id);
                    }
                  }}
                >
                  Review Offerings in {targetTerm?.name || 'Target Term'}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleDuplicateSubmit} className="admin-offerings__dup-form">
              <p className="admin-offerings__dup-desc">
                Copies all offered courses, instructors, eligible groups, and lecture/tutorial/lab slots from a previous term as <strong>unpublished drafts</strong> into the target term. Existing offerings in the target term will be skipped.
              </p>

              <div className="admin-offerings__dup-fields">
                <div className="admin-offerings__filter-field">
                  <label htmlFor="dup-source-term">Source Academic Term</label>
                  <select
                    id="dup-source-term"
                    value={sourceTermId}
                    onChange={(e) => setSourceTermId(e.target.value)}
                    required
                  >
                    <option value="">Select a previous term...</option>
                    {terms
                      .filter((t) => t._id !== (targetTerm?._id || currentTerm?._id))
                      .map((t) => (
                        <option key={t._id} value={t._id}>{t.name}</option>
                      ))}
                  </select>
                </div>

                <div className="admin-offerings__filter-field">
                  <label htmlFor="dup-target-term">Target Academic Term</label>
                  <select
                    id="dup-target-term"
                    value={targetTerm?._id || currentTerm?._id || ''}
                    onChange={(e) => {
                      const t = terms.find((term) => term._id === e.target.value);
                      if (t) setTargetTerm(t);
                    }}
                    required
                  >
                    {terms.map((t) => (
                      <option key={t._id} value={t._id}>
                        {t.name} {t.status === 'ACTIVE' ? '(Active)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {duplicateError && (
                <div className="admin-offerings__error" role="alert">
                  {duplicateError}
                </div>
              )}

              <div className="admin-offerings__dup-actions">
                <button
                  type="button"
                  className="admin-offerings__secondary"
                  onClick={() => setIsDuplicateModalOpen(false)}
                  disabled={duplicating}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="admin-offerings__create"
                  disabled={duplicating || !sourceTermId}
                >
                  {duplicating ? 'Duplicating…' : 'Confirm Duplicate'}
                </button>
              </div>
            </form>
          )}
        </Modal>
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
