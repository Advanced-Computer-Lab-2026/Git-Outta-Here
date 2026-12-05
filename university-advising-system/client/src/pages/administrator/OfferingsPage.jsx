import React, { useState, useEffect, useContext } from 'react';
import Dropdown from '../../components/common/Dropdown/Dropdown';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { offeringService } from '../../services/offeringService';
import { courseService } from '../../services/courseService';
import adminService from '../../services/adminService';
import { userService } from '../../services/userService';
import Table from '../../components/common/Table/Table';
import Loading from '../../components/common/Loading/Loading';
import Modal from '../../components/common/Modal/Modal';
import SearchBar from '../../components/common/SearchBar/SearchBar';
import Filter from '../../components/common/Filter/Filter';
import ConfirmDialog from '../../components/common/ConfirmDialog/ConfirmDialog';
import MessageSlot from '../../components/common/Toast/MessageSlot';
import { PenIcon, TrashIcon, CreateIcon, DuplicateIcon } from '../../components/common/Icons/Icons';
import DeadlineNotice from '../../components/common/DeadlineNotice/DeadlineNotice';
import OfferingFormModal from '../../components/administrator/OfferingFormModal';
import { summerService } from '../../services/summerService';
import { isSummerTerm, summerPhaseText, votingStateOf } from '../../utils/summerFormat';
import { AuthContext } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import './adminOfferings.css';
import './adminCourses.css';

import './OfferingsPage.css';
import './offeringsTheme.css';
import { useSessionState } from '../../hooks/useSessionState';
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

// "Prof. Albus Dumbledore" and "Albus Dumbledore" are the same person.
const stripTitle = (name) =>
  String(name || '').replace(/^(dr|prof|eng|ms|mr|mrs)\.?\s+/i, '').trim().toLowerCase();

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
  // The term picked in the dropdown, kept for this tab so coming back from an offering shows the same term.
  const [savedTermId, setSavedTermId] = useSessionState('admin:offerings:term', '');
  const [terms, setTerms] = useState([]);
  const [courses, setCourses] = useState([]);
  const [nonInstructorNames, setNonInstructorNames] = useState([]); // administrators and coordinators
  const [editingOffering, setEditingOffering] = useState(null);
  const [searchTerm, setSearchTerm] = useSessionState('admin:offerings:search', '');
  const [publicationFilter, setPublicationFilter] = useSessionState('admin:offerings:publication', 'all'); // 'all' | 'published' | 'draft'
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

  // Req. 131: votes and eligibility of a Summer term's offerings, keyed by offering id.
  const [summerResults, setSummerResults] = useState({});

  useEffect(() => {
    loadInitialData();
  }, []);

  useEffect(() => {
    setSummerResults({});
    if (!isSummerTerm(currentTerm)) return undefined;
    let stale = false;
    summerService.getResults(currentTerm._id)
      .then((data) => {
        if (!stale) setSummerResults(Object.fromEntries((data?.offerings || []).map((o) => [String(o.id), o])));
      })
      .catch((err) => {
        if (!stale) setError(err.response?.data?.message || 'Failed to load the Summer votes.');
      });
    return () => { stale = true; };
  }, [currentTerm, offerings]);

  // Administrators and coordinators never teach, so they are left out of the instructor list.
  useEffect(() => {
    userService
      .getAllUsers()
      .then((users) => {
        const names = (Array.isArray(users) ? users : [])
          .filter((u) => ['ADMINISTRATOR', 'COORDINATOR'].includes(String(u.role || '').toUpperCase()))
          .map((u) => stripTitle(u.fullName))
          .filter(Boolean);
        setNonInstructorNames(names);
      })
      .catch(() => {});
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

      // Check URL query param for termId first, then the term last picked in this tab.
      const queryParams = new URLSearchParams(location.search);
      const queryTermId = queryParams.get('termId') || savedTermId;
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
      setSavedTermId(String(found._id));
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
        showError(
          `${offering.course?.courseCode || 'This offering'} has students assigned to its slots. Move or remove those assignments first, then unpublish it.`,
          'Cannot unpublish'
        );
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
      showSuccess(
        nextStatus === 'published'
          ? `${offering.course?.courseCode || 'The offering'} now appears in schedule creation, graduation planning and slot-change requests.`
          : `${offering.course?.courseCode || 'The offering'} is a draft again and is hidden from schedule creation, graduation planning and slot-change requests.`,
        nextStatus === 'published' ? 'Offering published' : 'Offering unpublished'
      );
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
    const effectiveTargetId = targetTermId;
    if (!effectiveTargetId) {
      setDuplicateError('Please select a target term.');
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
      const skippedCount = data.skipped?.length || 0;
      const conflictCount = data.conflicts?.length || 0;
      const targetName = terms.find((t) => t._id === effectiveTargetId)?.name || 'the target term';
      showSuccess(
        `${createdCount} offering${createdCount === 1 ? '' : 's'} from ${source.name} ${createdCount === 1 ? 'was' : 'were'} copied to ${targetName} as drafts.`
          + (skippedCount ? ` ${skippedCount} already existed there and ${skippedCount === 1 ? 'was' : 'were'} skipped.` : '')
          + (conflictCount ? ` ${conflictCount} timetable conflict${conflictCount === 1 ? '' : 's'} need${conflictCount === 1 ? 's' : ''} review.` : '')
          + ' Review and publish them before scheduling uses them.',
        'Offerings duplicated'
      );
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
    'Prof. Severus Snape',
    ...offerings.flatMap((o) => (Array.isArray(o.instructors) ? o.instructors : []))
  ]))
    .filter(Boolean)
    .filter((name) => !nonInstructorNames.includes(stripTitle(name)));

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

      showSuccess(
        `${created?.course?.courseCode || 'The offering'} is saved as a draft in ${currentTerm?.name || 'the term'}. Add its slots, then publish it.`,
        'Offering created'
      );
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
      showSuccess('The instructors, eligible groups and publication status were saved.', 'Offering updated');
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
      showSuccess(
        `${offeringToDelete.course?.courseCode || 'The offering'} and its slots were removed from ${currentTerm?.name || 'the term'}.`,
        'Offering deleted'
      );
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

  const votingState = votingStateOf(currentTerm);
  const isSummer = Boolean(votingState);
  // Req. 130: the offerings of a Summer term are its voting list, fixed once voting starts.
  const listLocked = isSummer && votingState !== 'UPCOMING';

  const explainLockedList = (title) => showError(
    `The ${currentTerm?.name} voting list is locked because voting has started. Courses can no longer be added or removed.`,
    title
  );

  // What the Status column says about an offering; the status filter follows the same answer.
  const statusOf = (off) => {
    if (off.publicationStatus === 'cancelled') return { key: 'cancelled', label: 'Cancelled', tone: 'is-conflict' };
    if (Array.isArray(off.conflicts) && off.conflicts.length > 0) return { key: 'conflict', label: 'Conflict', tone: 'is-conflict' };
    if (off.publicationStatus === 'published') return { key: 'published', label: 'Published', tone: 'is-published' };
    // Req. 131: below the minimum votes once voting has ended.
    if (summerResults[String(off._id)]?.eligibleToOffer === false) {
      return { key: 'ineligible', label: 'Ineligible to Offer', tone: 'is-conflict' };
    }
    return { key: 'draft', label: 'Draft', tone: 'is-draft' };
  };

  // Filter offerings by publicationStatus button filter and search input
  const filteredOfferings = (Array.isArray(offerings) ? offerings : []).filter((off) => {
    // 1. Publication status filter, on what the Status column shows
    const status = (off.publicationStatus || 'draft').toLowerCase();
    if (publicationFilter !== 'all' && statusOf(off).key !== publicationFilter) return false;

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

  const isAdmin = user?.role === 'administrator';

  const hasAssignedStudents = (offering) =>
    (offering.slots && offering.slots.some((slot) => Number(slot.assignedCount || 0) > 0)) ||
    Number(offering.summary?.totalAssigned || 0) > 0;

  const requestDelete = (offering) => {
    if (listLocked) {
      explainLockedList('Cannot delete offering');
      return;
    }
    if (hasAssignedStudents(offering)) {
      showError(
        `${offering.course?.courseCode || 'This offering'} has students assigned to its slots. Move or remove those assignments first, then delete it.`,
        'Cannot delete offering'
      );
      return;
    }
    setDeleteError('');
    setOfferingToDelete(offering);
  };

  // Req. 23: code, name, instructors and publication status; Req. 25-27 actions on the row.
  const columns = [
    {
      title: 'Course Code',
      key: 'courseCode',
      nowrap: true,
      render: (_, off) => off.course?.courseCode || off.course?.code || '—',
    },
    {
      title: 'Course Name',
      key: 'courseName',
      render: (_, off) => off.course?.courseName || off.course?.name || '—',
    },
    {
      title: 'Instructors',
      key: 'instructors',
      render: (_, off) => (Array.isArray(off.instructors) && off.instructors.length > 0 ? off.instructors.join(', ') : '—'),
    },
    // Req. 131: vote counts appear once voting has ended.
    ...(isSummer ? [{
      title: 'Votes',
      key: 'votes',
      nowrap: true,
      render: (_, off) => {
        const result = summerResults[String(off._id)];
        if (votingState !== 'CLOSED') return votingState === 'OPEN' ? 'After deadline' : '—';
        return result ? `${result.votes} of ${currentTerm.summer.minVotes}` : '—';
      },
    }] : []),
    {
      title: 'Status',
      key: 'publicationStatus',
      nowrap: true,
      render: (_, off) => {
        const { key, label, tone } = statusOf(off);
        return (
          <span
            className={`offering-status ${tone}`}
            title={key === 'conflict' ? `Schedule Conflicts (${off.conflicts.length}):\n${off.conflicts.join('\n')}` : undefined}
          >
            <span aria-hidden="true" />
            {label}
          </span>
        );
      },
    },
    {
      title: 'Actions',
      key: 'actions',
      nowrap: true,
      render: (_, offering) => {
        if (!isAdmin) return null;
        const code = offering.course?.courseCode || offering.course?.code || 'offering';
        return (
          <div className="offering-row-actions">
            <button
              type="button"
              className="icon-btn"
              title="Edit"
              aria-label={`Edit ${code}`}
              onClick={() => navigate(`/admin/offerings/${offering._id}/edit`)}
            >
              <PenIcon />
            </button>
            <button
              type="button"
              className="icon-btn is-danger"
              title="Delete"
              aria-label={`Delete ${code}`}
              onClick={() => requestDelete(offering)}
            >
              <TrashIcon />
            </button>
          </div>
        );
      },
    },
  ];

  const hasFilters = Boolean(searchTerm.trim() || publicationFilter !== 'all');
  const openDuplicate = () => {
    if (listLocked) {
      explainLockedList('Cannot duplicate offerings');
      return;
    }
    setDuplicateError('');
    setDuplicateResults(null);
    setSourceTermId(''); // the source is always chosen
    setTargetTermId(currentTerm?._id || ''); // the target is the term selected in the filter
    setIsDuplicateModalOpen(true);
  };
  const termOptions = terms.map((t) => ({ label: `${t.name}${t.status === 'ACTIVE' ? ' (Active)' : ''}`, value: t._id }));
  const STATUS_OPTIONS = [
    { label: 'All', value: 'all' },
    { label: 'Published', value: 'published' },
    { label: 'Draft', value: 'draft' },
    { label: 'Conflict', value: 'conflict' },
    ...(isSummer ? [
      { label: 'Ineligible to Offer', value: 'ineligible' },
      { label: 'Cancelled', value: 'cancelled' },
    ] : []),
  ];

  return (
    <div className="offerings-list">
      {error && (
        <div className="offering-state is-error" role="alert">
          <p>{error}</p>
        </div>
      )}

      {!isFormPage && <DeadlineNotice>{summerPhaseText(currentTerm)}</DeadlineNotice>}

      {!isFormPage && (
        <div className="filter-bar" aria-label="Course offering filters">
          <div className="filter-bar__field filter-bar__field--grow">
            <label htmlFor="offering-search">Search Offerings</label>
            <SearchBar
              id="offering-search"
              value={searchTerm}
              onChange={setSearchTerm}
              placeholder="Course code, name, or instructor"
            />
          </div>
          <Filter
            className="filter-bar__field filter-bar__field--wide"
            label="Term"
            options={termOptions}
            selected={currentTerm?._id || ''}
            onChange={handleTermChange}
          />
          <Filter
            className="filter-bar__field filter-bar__field--fixed"
            label="Status"
            options={STATUS_OPTIONS}
            selected={publicationFilter}
            onChange={setPublicationFilter}
          />
          {isAdmin && (
            <div className="filter-bar__actions">
              <button
                type="button"
                className="icon-btn filter-bar__icon-btn"
                title="Create offering"
                aria-label="Create course offering"
                onClick={() => (listLocked
                  ? explainLockedList('Cannot create offering')
                  : navigate(`/admin/offerings/new${currentTerm?._id ? `?termId=${currentTerm._id}` : ''}`))}
              >
                <CreateIcon />
              </button>
              <button
                type="button"
                className="icon-btn filter-bar__icon-btn"
                title="Duplicate offerings from another term"
                aria-label="Duplicate course offerings from another term"
                onClick={openDuplicate}
              >
                <DuplicateIcon />
              </button>
            </div>
          )}
        </div>
      )}

      {!isFormPage && hasFilters && (
        <div className="active-filters" aria-label="Active filters">
          {searchTerm.trim() && (
            <span className="active-filters__chip">
              Search: {searchTerm.trim()}
              <button type="button" aria-label="Remove search filter" onClick={() => setSearchTerm('')}>×</button>
            </span>
          )}
          {publicationFilter !== 'all' && (
            <span className="active-filters__chip">
              Status: {STATUS_OPTIONS.find((option) => option.value === publicationFilter)?.label || publicationFilter}
              <button type="button" aria-label="Remove status filter" onClick={() => setPublicationFilter('all')}>×</button>
            </span>
          )}
          <button type="button" className="active-filters__clear" onClick={() => { setSearchTerm(''); setPublicationFilter('all'); }}>
            Clear All
          </button>
        </div>
      )}

      {isFormPage && (
        isEditPage && !editingOffering ? (
          <div className="offering-state">Loading offering details…</div>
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
            excludedInstructorNames={nonInstructorNames}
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

      {!isFormPage && <MessageSlot inline />}

      {!isFormPage && (loading && offerings.length === 0 ? (
        <div className="offering-state">Loading course offerings…</div>
      ) : filteredOfferings.length === 0 ? (
        <div className="offering-state">
          <p>
            {hasFilters
              ? 'No course offerings match these filters.'
              : `There are no course offerings for ${currentTerm?.name || 'this term'} yet.`}
          </p>
          {!hasFilters && isAdmin && !listLocked && (
            <button type="button" className="btn btn--primary offering-state__action" onClick={openDuplicate}>
              Duplicate from a previous term
            </button>
          )}
        </div>
      ) : (
        <Table
          columns={columns}
          data={filteredOfferings}
          keyField="_id"
          className="offerings-table"
          onRowClick={(offering) => navigate(`/admin/offerings/${offering._id}`)}
        />
      ))}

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
              : (terms.find((t) => t._id === targetTermId) ? `Duplicate Offerings into ${terms.find((t) => t._id === targetTermId).name}` : 'Duplicate Offerings')
          }
          className={`admin-offerings__duplicate-modal${duplicateResults ? '' : ' is-form'}`}
        >
          {duplicateResults ? (
            <div className="admin-offerings__dup-results">
              {duplicateResults.created?.length > 0 && (
                <div className="admin-offerings__dup-section">
                  <h4 className="admin-offerings__dup-title">Created Drafts ({duplicateResults.created.length})</h4>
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
                  <h4 className="admin-offerings__dup-title">Skipped ({duplicateResults.skipped.length})</h4>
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
                  className="offering-btn offering-btn--primary"
                  onClick={() => {
                    const effectiveTarget = targetTermId;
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
            <form onSubmit={handleDuplicateSubmit} className="admin-offerings__dup-form offering-dup-form">
              <p className="admin-offerings__dup-desc">
                Copies offerings and slots as drafts. Enrollments are reset and existing offerings are skipped.
              </p>

              <div className="admin-offerings__filter-field">
                <label htmlFor="dup-source-term">Copy From Term</label>
                <Dropdown
                  id="dup-source-term"
                  ariaLabel="Copy From Term"
                  options={terms.filter((t) => t._id !== targetTermId).map((t) => ({ value: String(t._id), label: t.name }))}
                  value={String(sourceTermId || '')}
                  placeholder="Select source term"
                  noun="terms"
                  onChange={setSourceTermId}
                  disabled={duplicating}
                />
              </div>

              {duplicating && (
                <div className="admin-offerings__dup-loading" role="status" aria-live="polite">
                  <div className="admin-offerings__dup-loading-spinner" aria-hidden="true"/>
                  <div className="admin-offerings__dup-loading-content">
                    <h4 className="admin-offerings__dup-loading-title">Duplicating Course Offerings…</h4>
                    <p className="admin-offerings__dup-loading-desc">
                      Copying offerings from{' '}
                      <strong>{terms.find((t) => t._id === sourceTermId)?.name || 'source term'}</strong> into{' '}
                      <strong>{terms.find((t) => t._id === targetTermId)?.name || 'target term'}</strong>. Please wait…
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
                  className="offering-btn offering-btn--cancel"
                  onClick={() => setIsDuplicateModalOpen(false)}
                  disabled={duplicating}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="offering-btn offering-btn--primary"
                  disabled={duplicating || !sourceTermId || !targetTermId}
                >
                  {duplicating ? (
                    <>
                      <span className="admin-offerings__btn-spinner" aria-hidden="true"/>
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

      {/* Publishing guard: an offering with timetable clashes needs a second confirmation */}
      {publishGuardOffering && (
        <ConfirmDialog
          idPrefix="offering-guard"
          eyebrow="Course Offerings"
          title="Publish despite timetable conflicts?"
          description={`${publishGuardOffering.course?.courseCode || 'This offering'} has ${publishGuardOffering.conflicts?.length} timetable ${publishGuardOffering.conflicts?.length === 1 ? 'clash' : 'clashes'} in ${currentTerm?.name || 'this term'}. Publishing it will expose the conflicting slots to students.`}
          tone="danger"
          confirmLabel="Publish Anyway"
          busy={statusTogglingId === publishGuardOffering._id}
          onCancel={() => setPublishGuardOffering(null)}
          onConfirm={async () => {
            const off = publishGuardOffering;
            setPublishGuardOffering(null);
            await executeToggleStatus(off, 'published');
          }}
        >
          <ul className="confirm-dialog__list">
            {(publishGuardOffering.conflicts || []).map((warning, idx) => {
              const { type, details } = parseWarning(warning);
              return <li key={idx}><strong>{type}:</strong> {details}</li>;
            })}
          </ul>
        </ConfirmDialog>
      )}

      {offeringToDelete && (
        <ConfirmDialog
          idPrefix="offering-delete"
          eyebrow="Course Offerings"
          title="Delete this course offering?"
          description={`${offeringToDelete.course?.courseCode || offeringToDelete.course?.code || 'This offering'} and its slots will be permanently removed. This cannot be undone.`}
          tone="danger"
          confirmLabel={deleting ? 'Deleting…' : 'Delete'}
          error={deleteError}
          busy={deleting}
          onCancel={() => setOfferingToDelete(null)}
          onConfirm={handleDeleteOffering}
        />
      )}
    </div>
  );
}
