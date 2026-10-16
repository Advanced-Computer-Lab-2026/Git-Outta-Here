import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { offeringService } from '../../services/offeringService';
import adminService from '../../services/adminService';
import Table from '../../components/common/Table/Table';
import StatusBadge from '../../components/common/StatusBadge/StatusBadge';
import Loading from '../../components/common/Loading/Loading';
import OfferingFormModal from '../../components/administrator/OfferingFormModal';
import SlotFormModal from '../../components/administrator/SlotFormModal';
import './adminOfferings.css';

export default function OfferingDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [offering, setOffering] = useState(null);
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Available courses and terms for editing
  const [courses, setCourses] = useState([]);
  const [terms, setTerms] = useState([]);

  // Modals
  const [isOfferingModalOpen, setIsOfferingModalOpen] = useState(false);
  const [isSlotModalOpen, setIsSlotModalOpen] = useState(false);
  const [slotEditingData, setSlotEditingData] = useState({});
  const [actionError, setActionError] = useState('');
  const [confirmation, setConfirmation] = useState(null);

  useEffect(() => {
    if (id) {
      loadData();
    }
  }, [id]);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);

      // Fetch offering details (which includes slots and summary)
      const res = await offeringService.getById(id);
      const offeringData = res?.data || res;

      if (!offeringData || (!offeringData._id && !offeringData.id)) {
        throw new Error('Course offering not found.');
      }

      setOffering(offeringData);
      setSlots(Array.isArray(offeringData.slots) ? offeringData.slots : []);

      // Pre-fetch courses and terms for the edit offering modal
      try {
        const [cData, tData] = await Promise.all([
          adminService.getCourses(),
          adminService.getTerms()
        ]);
        setCourses(cData || []);
        setTerms(tData || []);
      } catch (e) {
        console.warn('Failed to load courses/terms for edit form:', e);
      }
    } catch (err) {
      console.error('Failed to load offering details:', err);
      const msg = err.response?.data?.message || err.message || 'Failed to load course offering details.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!offering) return;
    const targetStatus = offering.publicationStatus === 'draft' ? 'published' : 'draft';
    try {
      await offeringService.toggleStatus(id, targetStatus);
      await loadData();
    } catch (err) {
      console.error('Failed to toggle status:', err);
      const details = err.response?.data?.details;
      const message = err.response?.data?.message || err.message || 'Operation failed.';
      const fullMsg = Array.isArray(details) && details.length > 0
        ? `${message}\n• ${details.join('\n• ')}`
        : message;
      setActionError(fullMsg);
    }
  };

  const handleDeleteOffering = async () => {
    try {
      await offeringService.delete(id);
      navigate('/admin/offerings');
    } catch (err) {
      console.error('Failed to delete offering:', err);
      const details = err.response?.data?.details;
      const message = err.response?.data?.message || err.message || 'Could not delete offering.';
      const fullMsg = Array.isArray(details) && details.length > 0
        ? `${message}\n• ${details.join('\n• ')}`
        : message;
      setActionError(fullMsg);
    }
  };

  const handleUpdateOffering = async (formData) => {
    try {
      const payload = {
        instructors: Array.isArray(formData.instructors)
          ? formData.instructors.map(s => String(s).trim()).filter(Boolean)
          : [],
        eligibleGroups: (formData.eligibleGroups || []).map(g => ({
          major: String(g.major || 'CS').trim().toUpperCase(),
          semester: Number(g.semester) || 1
        })),
        publicationStatus: formData.publicationStatus || 'draft'
      };

      await offeringService.update(id, payload);
      await loadData();
      setIsOfferingModalOpen(false);
    } catch (err) {
      console.error('Failed to update offering:', err);
      const details = err.response?.data?.details;
      const message = err.response?.data?.message || err.message || 'Failed to update offering.';
      const fullMsg = Array.isArray(details) && details.length > 0
        ? `${message}\n• ${details.join('\n• ')}`
        : message;
      setActionError(fullMsg);
      throw new Error(fullMsg);
    }
  };

  const handleAddSlot = async (slotData) => {
    try {
      await offeringService.createSlot(id, slotData);
      await loadData();
      setIsSlotModalOpen(false);
    } catch (err) {
      console.error('Failed to create slot:', err);
      const details = err.response?.data?.details;
      const message = err.response?.data?.message || err.message || 'Failed to create slot.';
      const fullMsg = Array.isArray(details) && details.length > 0
        ? `${message}\n• ${details.join('\n• ')}`
        : message;
      setActionError(fullMsg);
      throw new Error(fullMsg);
    }
  };

  const handleUpdateSlot = async (slotData) => {
    const slotId = slotEditingData._id || slotEditingData.id;
    try {
      await offeringService.updateSlot(id, slotId, slotData);
      await loadData();
      setIsSlotModalOpen(false);
    } catch (err) {
      console.error('Failed to update slot:', err);
      const details = err.response?.data?.details;
      const message = err.response?.data?.message || err.message || 'Failed to update slot.';
      const fullMsg = Array.isArray(details) && details.length > 0
        ? `${message}\n• ${details.join('\n• ')}`
        : message;
      setActionError(fullMsg);
      throw new Error(fullMsg);
    }
  };

  const handleDeleteSlot = async (slotId) => {
    try {
      await offeringService.deleteSlot(id, slotId);
      await loadData();
    } catch (err) {
      console.error('Failed to delete slot:', err);
      const details = err.response?.data?.details;
      const message = err.response?.data?.message || err.message || 'Could not delete slot.';
      const fullMsg = Array.isArray(details) && details.length > 0
        ? `${message}\n• ${details.join('\n• ')}`
        : message;
      setActionError(fullMsg);
    }
  };

  const requestConfirmation = (type, slotId) => {
    setActionError('');
    setConfirmation({ type, slotId });
  };

  const handleConfirmAction = async () => {
    const action = confirmation;
    setConfirmation(null);
    setActionError('');
    if (!action) return;

    if (action.type === 'status') {
      await handleToggleStatus();
    } else if (action.type === 'delete-offering') {
      await handleDeleteOffering();
    } else if (action.type === 'delete-slot') {
      await handleDeleteSlot(action.slotId);
    }
  };

  const slotColumns = [
    {
      title: 'Slot Type',
      key: 'type',
      render: (val) => {
        const typeStr = String(val || '').toLowerCase();
        return (
          <span className={`admin-offerings__slot-type is-${typeStr}`}>
            {typeStr}
          </span>
        );
      }
    },
    {
      title: 'Group',
      key: 'groupNumber',
      render: (val, row) => `Group ${val !== undefined ? val : (row.group || 'N/A')}`
    },
    { title: 'Day', key: 'day' },
    {
      title: 'Time',
      key: 'startTime',
      render: (val, row) => `${val} - ${row.endTime}`
    },
    { title: 'Room', key: 'room' },
    {
      title: 'Capacity',
      key: 'maxCapacity',
      render: (val, row) => {
        const max = val !== undefined ? val : (row.capacity || 0);
        return `${row.assignedCount || 0} / ${max}`;
      }
    },
    {
      title: 'Actions',
      key: 'actions',
      render: (_, row) => (
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button
            type="button"
            onClick={() => {
              setActionError('');
              setSlotEditingData(row);
              setIsSlotModalOpen(true);
            }}
            className="admin-offerings__small-button"
          >
            Edit
          </button>
          <button
            type="button"
            onClick={() => requestConfirmation('delete-slot', row._id || row.id)}
            className="admin-offerings__small-button is-danger"
          >
            Delete
          </button>
        </div>
      )
    }
  ];

  // Explicit Loading State
  if (loading) {
    return (
        <div className="admin-offering-details__state">
          <Loading />
          <p>Loading course offering details…</p>
        </div>
    );
  }

  // Explicit Fallback Error State
  if (error || !offering) {
    return (
        <div className="admin-offering-details__fallback">
          <div className="admin-offering-details__fallback-card">
            <div className="admin-offering-details__fallback-icon" aria-hidden="true">!</div>
            <h2>
              Offering Details Error
            </h2>
            <p>
              {error || 'The requested course offering could not be found or loaded.'}
            </p>
            <div className="admin-offering-details__fallback-actions">
              <button
                type="button"
                onClick={loadData}
                className="admin-offerings__secondary"
              >
                Try Again
              </button>
              <button
                type="button"
                onClick={() => navigate('/admin/offerings')}
                className="admin-offerings__primary"
              >
                Back to Course Offerings
              </button>
            </div>
          </div>
        </div>
    );
  }

  const courseCode = offering.course?.courseCode || offering.course?.code || 'Course Code';
  const courseName = offering.course?.courseName || offering.course?.name || 'Course Name';
  const termName = offering.term?.name || 'Term';

  return (
    <div className="admin-offering-details">
        <header className="admin-offering-details__header">
          <div className="admin-offering-details__identity">
            <p className="admin-offering-details__eyebrow">Course Offering</p>
            <div className="admin-offering-details__title-row">
              <h1>{courseCode} <span aria-hidden="true">/</span> {courseName}</h1>
              <StatusBadge status={offering.publicationStatus} />
            </div>
            <p className="admin-offering-details__description">
              Offering details and scheduled course slots.
            </p>
          </div>

          <div className="admin-offering-details__actions">
            <button
              type="button"
              onClick={() => {
                setActionError('');
                setIsOfferingModalOpen(true);
              }}
              className="admin-offerings__secondary"
            >
              Edit Offering
            </button>
            <button
              type="button"
              onClick={() => requestConfirmation('status')}
              className="admin-offerings__primary"
            >
              {offering.publicationStatus === 'draft' ? 'Publish Offering' : 'Unpublish Offering'}
            </button>
            <button
              type="button"
              onClick={() => requestConfirmation('delete-offering')}
              className="admin-offerings__danger"
            >
              Delete Offering
            </button>
          </div>
        </header>

        <section className="admin-offering-details__summary">
          <dl className="admin-offering-details__summary-grid">
            <div><dt>Academic Term</dt><dd>{termName}</dd></div>
            <div><dt>Instructors</dt><dd>{offering.instructors?.join(', ') || 'None assigned'}</dd></div>
            <div>
              <dt>Eligible Groups</dt>
              <dd>{offering.eligibleGroups?.map(g => `${g.major} (Semester ${g.semester})`).join(', ') || 'All groups'}</dd>
            </div>
          </dl>
        </section>

        {actionError && <div className="admin-offerings__error" role="alert">{actionError}</div>}

        <section className="admin-offering-details__slots">
          <div className="admin-offering-details__section-heading">
            <div>
              <p className="admin-offerings__eyebrow">Scheduling</p>
              <h2>Course Slots &amp; Timetable</h2>
              <span>Manage lecture, tutorial, and lab groups, rooms, and student capacity.</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setActionError('');
                setSlotEditingData({});
                setIsSlotModalOpen(true);
              }}
              className="admin-offerings__primary"
            >
              Add Slot
            </button>
          </div>

          <Table columns={slotColumns} data={slots} keyField="_id" className="admin-offerings__slots-table" />
        </section>

        {/* Edit Offering Form */}
        <OfferingFormModal
          isOpen={isOfferingModalOpen}
          onClose={() => setIsOfferingModalOpen(false)}
          onSubmit={handleUpdateOffering}
          initialData={offering}
          courses={courses}
          terms={terms}
        />

        {/* Add / Edit Slot Modal */}
        <SlotFormModal
          isOpen={isSlotModalOpen}
          onClose={() => setIsSlotModalOpen(false)}
          onSubmit={slotEditingData._id || slotEditingData.id ? handleUpdateSlot : handleAddSlot}
          initialData={slotEditingData}
        />

        {confirmation && (
          <div
            className="admin-offering-confirm__backdrop"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setConfirmation(null);
            }}
          >
            <section
              className="admin-offering-confirm"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="offering-confirm-title"
              aria-describedby="offering-confirm-description"
            >
              <div className="admin-offering-confirm__icon" aria-hidden="true">!</div>
              <p className="admin-offering-confirm__eyebrow">
                {confirmation.type.startsWith('delete') ? 'Course Offering' : 'Publication Status'}
              </p>
              <h2 id="offering-confirm-title">
                {confirmation.type === 'delete-offering'
                  ? 'Delete this course offering?'
                  : confirmation.type === 'delete-slot'
                    ? 'Delete this course slot?'
                    : `${offering.publicationStatus === 'draft' ? 'Publish' : 'Unpublish'} this offering?`}
              </h2>
              <p id="offering-confirm-description">
                {confirmation.type === 'delete-offering'
                  ? 'This course offering will be permanently removed. This action cannot be undone.'
                  : confirmation.type === 'delete-slot'
                    ? 'Slots with assigned students cannot be deleted.'
                    : `This will change the offering status to ${offering.publicationStatus === 'draft' ? 'Published' : 'Draft'}.`}
              </p>
              {actionError && <p className="admin-offering-confirm__error" role="alert">{actionError}</p>}
              <div className="admin-offering-confirm__actions">
                <button
                  type="button"
                  className="admin-offerings__secondary"
                  onClick={() => setConfirmation(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={confirmation.type.startsWith('delete') ? 'admin-offerings__danger' : 'admin-offerings__primary'}
                  onClick={handleConfirmAction}
                >
                  {confirmation.type.startsWith('delete') ? 'Delete' : 'Confirm'}
                </button>
              </div>
            </section>
          </div>
        )}
    </div>
  );
}
