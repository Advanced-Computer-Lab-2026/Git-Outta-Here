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

const parseWarning = (conf) => {
  const str = String(conf || '').trim();
  if (str.startsWith('Room Conflict:')) {
    return { type: 'Room Conflict', details: str.replace(/^Room Conflict:\s*/i, '') };
  }
  if (str.startsWith('Instructor Conflict:')) {
    return { type: 'Instructor Conflict', details: str.replace(/^Instructor Conflict:\s*/i, '') };
  }
  const roomMatch = str.match(/^(.+?)\s+&\s+(.+?)\s+·\s+Room\s+(\S+)\s*\((.+?)\)$/i);
  if (roomMatch) {
    return {
      type: 'Room Conflict',
      details: `Room ${roomMatch[3]} double-booked between ${roomMatch[1]} & ${roomMatch[2]} (${roomMatch[4]})`,
    };
  }
  const instMatch = str.match(/^(.+?)\s+&\s+(.+?)\s+·\s+(.+?)\s*\((.+?)\)$/i);
  if (instMatch) {
    return {
      type: 'Instructor Conflict',
      details: `${instMatch[3]} double-booked between ${instMatch[1]} & ${instMatch[2]} (${instMatch[4]})`,
    };
  }
  return { type: 'Schedule Warning', details: str };
};

export default function OfferingsPage() {
  const { user } = useContext(AuthContext);
  const { showSuccess, showError } = useToast();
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

  // Duplication Modal State
  const [isDuplicateModalOpen, setIsDuplicateModalOpen] = useState(false);
  const [sourceTermId, setSourceTermId] = useState('');
  const [targetTermId, setTargetTermId] = useState('');
  const [duplicating, setDuplicating] = useState(false);
  const [duplicateError, setDuplicateError] = useState('');
  const [duplicateResults, setDuplicateResults] = useState(null);

  // Conflicts & Publishing Guard State
  const [publishGuardOffering, setPublishGuardOffering] = useState(null);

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
      navigate(`/admin/offerings?termId=${found._id}`, { replace: true });
      fetchOfferings(found._id);
    }
  };

  const handleQuickToggleStatus = async (offering) => {
    const nextStatus = offering.publicationStatus === 'published' ? 'draft' : 'published';
    if (nextStatus === 'draft') {
      const hasAssigned =
        (offering.slots && offering.slots.some((s) => Number(s.assignedCount || 0) > 0)) ||
        Number(offering.summary?.totalAssigned || 0) > 0;
      if (hasAssigned) {
        showError('Cannot unpublish: Students are assigned to slots. Unassign students first.');
        return;
      }
    }
    if (nextStatus === 'published' && Array.isArray(offering.conflicts) && offering.conflicts.length > 0) {
      setPublishGuardOffering(offering);
      return;
    }
    await executeToggleStatus(offering, nextStatus);
  };

  const executeToggleStatus = async (offering, nextStatus) => {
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
      showError(message);
    } finally {
      setStatusTogglingId(null);
    }
  };

  const handleDuplicateSubmit = async (e) => {
    e.preventDefault();
    const effectiveTargetId = targetTermId || currentTerm?._id;
    if (!effectiveTargetId) {
      setDuplicateError('Target term is required.');
      return;
    }
    const source = terms.find((t) => t._id === sourceTermId);
    if (!source) {
      setDuplicateError('Please select a source term.');
      return;
    }
    if (source._id === effectiveTargetId) {
      setDuplicateError('Target term cannot be the same as the source term.');
      return;
    }

    setDuplicating(true);
    setDuplicateError('');
    try {
      const match = source.name?.trim().match(/^(Winter|Spring|Summer)\s+(\d{4})$/i);
      const payload = {
        sourceTermId: source._id,
        targetTermId: effectiveTargetId,
      };
      if (match) {
        payload.sourceSeason = match[1];
        payload.sourceYear = match[2];
      }

      const result = await offeringService.duplicate(payload);
      const data = result?.data || result;
      if (!data.created?.length && !data.skipped?.length) {
        setDuplicateError(data.message || `No offerings found in ${source.name}.`);
        return;
      }
      setDuplicateResults(data);
      const createdCount = data.created?.length || 0;
      showSuccess(`Duplication completed. ${createdCount} course offering${createdCount === 1 ? '' : 's'} copied as drafts.`);
      if (effectiveTargetId === currentTerm?._id) {
        await fetchOfferings(currentTerm._id);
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
        const hasConflicts = Array.isArray(off.conflicts) && off.conflicts.length > 0;
        return (
          <span
            className={`admin-offerings__status-text ${isPublished ? 'is-published' : 'is-draft'} ${hasConflicts ? 'is-conflict' : ''}`}
            title={hasConflicts ? `Schedule Conflicts (${off.conflicts.length}):\n${off.conflicts.join('\n')}` : undefined}
          >
            <span className="admin-offerings__status-dot" aria-hidden="true" />
            {hasConflicts ? 'Conflict' : (isPublished ? 'Published' : 'Draft')}
          </span>
        );
      }
    },
    {
      title: 'Actions',
      key: 'actions',
      nowrap: true,
      render: (_, offering) => user?.role === 'administrator' ? (
        <div className="admin-offerings__row-actions">
          <button
            type="button"
            className={`btn btn--accent admin-offerings__small-button ${offering.publicationStatus === 'published' ? 'is-unpublish' : 'is-publish'}`}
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
              className="btn btn--secondary admin-offerings__secondary-action"
              onClick={() => {
                setDuplicateError('');
                setDuplicateResults(null);
                setSourceTermId('');
                setTargetTermId(currentTerm?._id || '');
                setIsDuplicateModalOpen(true);
              }}
            >
              Duplicate Offerings
            </button>
            <button
              type="button"
              className="btn btn--accent admin-offerings__create"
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
              rowClassName={(offering) => Array.isArray(offering.conflicts) && offering.conflicts.length > 0 ? 'is-conflicted-row' : ''}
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
          title={
            duplicateResults
              ? 'Duplication Results'
              : `Duplicate Offerings into ${terms.find((t) => t._id === (targetTermId || currentTerm?._id))?.name || currentTerm?.name || 'Term'}`
          }
          className="admin-offerings__duplicate-modal"
        >
          {duplicateResults ? (
            <div className="admin-offerings__dup-results">
              <div className="admin-offerings__dup-summary">
                <div className="admin-offerings__dup-stat is-success">
                  <strong>{duplicateResults.created?.length || 0}</strong>
                  <span>Created</span>
                </div>
                <div className="admin-offerings__dup-stat is-neutral">
                  <strong>{duplicateResults.skipped?.length || 0}</strong>
                  <span>Skipped</span>
                </div>
                <div className={`admin-offerings__dup-stat ${duplicateResults.conflicts?.length > 0 ? 'is-danger' : 'is-neutral'}`}>
                  <strong>{Array.from(new Set(duplicateResults.conflicts || [])).length}</strong>
                  <span>Warnings</span>
                </div>
              </div>

              {duplicateResults.created?.length > 0 && (
                <div className="admin-offerings__dup-section">
                  <h4 className="admin-offerings__dup-title">Created Drafts</h4>
                  <div className="admin-offerings__dup-table">
                    {duplicateResults.created.map((code) => {
                      const info = courses.find((c) => (c.courseCode || c.code) === code);
                      return (
                        <div key={code} className="admin-offerings__dup-row">
                          <span className="admin-offerings__dup-code">{code}</span>
                          <span className="admin-offerings__dup-name">{info?.courseName || info?.name || ''}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {duplicateResults.skipped?.length > 0 && (
                <div className="admin-offerings__dup-section">
                  <h4 className="admin-offerings__dup-title">Skipped</h4>
                  <div className="admin-offerings__dup-table">
                    {duplicateResults.skipped.map((code) => {
                      const info = courses.find((c) => (c.courseCode || c.code) === code);
                      return (
                        <div key={code} className="admin-offerings__dup-row">
                          <span className="admin-offerings__dup-code">{code}</span>
                          <span className="admin-offerings__dup-name">{info?.courseName || info?.name || ''}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {duplicateResults.conflicts?.length > 0 && (
                <div className="admin-offerings__dup-section">
                  <h4 className="admin-offerings__dup-title is-danger">
                    Schedule Warnings ({Array.from(new Set(duplicateResults.conflicts)).length})
                  </h4>
                  <div className="admin-offerings__dup-conflicts">
                    {Array.from(new Set(duplicateResults.conflicts)).map((conf, i) => {
                      const parsed = parseWarning(conf);
                      return (
                        <div key={i} className="admin-offerings__dup-conflict-item">
                          <span className="admin-offerings__dup-conflict-badge">{parsed.type}</span>
                          <span className="admin-offerings__dup-conflict-text">{parsed.details}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="admin-offerings__dup-actions">
                <button
                  type="button"
                  className="admin-offerings__primary"
                  onClick={() => {
                    const effectiveTarget = targetTermId || currentTerm?._id;
                    setIsDuplicateModalOpen(false);
                    setDuplicateResults(null);
                    if (effectiveTarget && effectiveTarget !== currentTerm?._id) {
                      handleTermChange(effectiveTarget);
                    } else if (effectiveTarget) {
                      fetchOfferings(effectiveTarget);
                    }
                  }}
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleDuplicateSubmit} className="admin-offerings__dup-form">
              <p className="admin-offerings__dup-desc">
                Copy course offerings and slot structures from another term into this term as unpublished drafts.
                Enrolled students and assigned counts are reset, and existing offerings are skipped.
              </p>

              <div className="admin-offerings__filter-field">
                <label htmlFor="dup-source-term">Copy From Term (Source)</label>
                <select
                  id="dup-source-term"
                  value={sourceTermId}
                  onChange={(e) => setSourceTermId(e.target.value)}
                  disabled={duplicating}
                  required
                >
                  <option value="">Select source term...</option>
                  {terms
                    .filter((t) => t._id !== (targetTermId || currentTerm?._id))
                    .map((t) => (
                      <option key={t._id} value={t._id}>{t.name}</option>
                    ))}
                </select>
              </div>

              <div className="admin-offerings__filter-field">
                <label htmlFor="dup-target-term">Target Term (Destination)</label>
                <select
                  id="dup-target-term"
                  value={targetTermId || currentTerm?._id || ''}
                  onChange={(e) => setTargetTermId(e.target.value)}
                  disabled={duplicating}
                  required
                >
                  {terms.map((t) => (
                    <option key={t._id} value={t._id}>{t.name}</option>
                  ))}
                </select>
              </div>

              {duplicating && (
                <div className="admin-offerings__dup-loading" role="status" aria-live="polite">
                  <div className="admin-offerings__dup-loading-spinner" aria-hidden="true" />
                  <div className="admin-offerings__dup-loading-content">
                    <h4 className="admin-offerings__dup-loading-title">Duplicating Course Offerings…</h4>
                    <p className="admin-offerings__dup-loading-desc">
                      Copying offerings from{' '}
                      <strong>{terms.find((t) => t._id === sourceTermId)?.name || 'source term'}</strong> into{' '}
                      <strong>{terms.find((t) => t._id === (targetTermId || currentTerm?._id))?.name || 'target term'}</strong>. Please wait…
                    </p>
                  </div>
                </div>
              )}

              {duplicateError && (
                <div className="admin-offerings__error" role="alert">
                  {duplicateError}
                </div>
              )}

              <div className="admin-offerings__dup-actions">
                <button
                  type="button"
                  className="btn btn--secondary admin-offerings__secondary"
                  onClick={() => setIsDuplicateModalOpen(false)}
                  disabled={duplicating}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`btn btn--accent admin-offerings__create ${duplicating ? 'is-loading' : ''}`}
                  disabled={duplicating || !sourceTermId}
                >
                  {duplicating ? (
                    <>
                      <span className="admin-offerings__btn-spinner" aria-hidden="true" />
                      <span>Duplicating…</span>
                    </>
                  ) : (
                    'Duplicate'
                  )}
                </button>
              </div>
            </form>
          )}
        </Modal>
      )}

      {/* Single Offering Publishing Guard Modal */}
      {publishGuardOffering && (
        <Modal
          isOpen={!!publishGuardOffering}
          onClose={() => setPublishGuardOffering(null)}
          title="Publishing Guard · Timetable Conflicts"
          className="admin-offerings__guard-modal"
        >
          <div className="admin-offerings__guard-body">
            <div className="admin-offerings__guard-alert">
              <div>
                <strong className="admin-offerings__guard-alert-title">Unresolved Schedule Conflicts</strong>
                <p className="admin-offerings__guard-alert-desc">
                  <strong>{publishGuardOffering.course?.courseCode}</strong> has{' '}
                  {publishGuardOffering.conflicts?.length}{' '}
                  {publishGuardOffering.conflicts?.length === 1 ? 'timetable clash' : 'timetable clashes'} in{' '}
                  {currentTerm?.name || 'this term'}. Publishing it will expose conflicting slots to students.
                </p>
              </div>
            </div>

            <div className="admin-offerings__dup-conflicts" style={{ maxHeight: '220px', margin: '14px 0' }}>
              {(publishGuardOffering.conflicts || []).map((warning, idx) => {
                const { type, details } = parseWarning(warning);
                return (
                  <div key={idx} className="admin-offerings__dup-conflict-item">
                    <span className="admin-offerings__dup-conflict-badge">{type}</span>
                    <span className="admin-offerings__dup-conflict-text">{details}</span>
                  </div>
                );
              })}
            </div>

            <p className="admin-offerings__guard-question">
              Are you sure you want to proceed with publishing despite these conflicts?
            </p>

            <div className="admin-offerings__guard-actions">
              <button
                type="button"
                className="admin-offerings__guard-btn is-cancel"
                onClick={() => setPublishGuardOffering(null)}
                disabled={statusTogglingId === publishGuardOffering._id}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-offerings__guard-btn is-proceed"
                onClick={async () => {
                  const off = publishGuardOffering;
                  setPublishGuardOffering(null);
                  await executeToggleStatus(off, 'published');
                }}
                disabled={statusTogglingId === publishGuardOffering._id}
              >
                Publish Anyway
              </button>
            </div>
          </div>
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
                className="btn btn--secondary admin-offerings__secondary"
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
