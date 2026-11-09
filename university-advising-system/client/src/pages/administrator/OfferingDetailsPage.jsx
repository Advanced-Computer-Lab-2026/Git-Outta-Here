import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { offeringService } from '../../services/offeringService';
import Loading from '../../components/common/Loading/Loading';
import SlotFormModal from '../../components/administrator/SlotFormModal';
import CourseSlotSchedule from '../../components/administrator/CourseSlotSchedule';
import './adminOfferings.css';

export default function OfferingDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [offering, setOffering] = useState(null);
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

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
    } else if (action.type === 'delete-slot') {
      await handleDeleteSlot(action.slotId);
    }
  };

  const handleOpenAddSlot = (day, slotInfo) => {
    setActionError('');
    setSlotEditingData({
      day: day || 'Sunday',
      startTime: slotInfo?.startTime || '08:15',
      endTime: slotInfo?.endTime || '09:45'
    });
    setIsSlotModalOpen(true);
  };

  // Explicit Loading State
  if (loading) {
    return (
        <div className="admin-offering-details__state">
          <Loading message="Loading course offering details…" />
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
  const instructors = Array.isArray(offering.instructors) ? offering.instructors : [];
  const eligibleGroups = Array.isArray(offering.eligibleGroups) ? offering.eligibleGroups : [];
  const groupsForMajor = (major) => eligibleGroups.filter((group) => (
    String(group.major || '').toUpperCase() === major
    || String(group.major || '').toUpperCase() === 'BOTH'
  ));

  return (
    <div className="admin-offering-details">
        <header className="admin-offering-details__header">
          <div className="admin-offering-details__header-main">
            <div className="admin-offering-details__identity">
              <p className="admin-offering-details__eyebrow">{termName}</p>
              <div className="admin-offering-details__title-row">
                <h1>{courseCode} - {courseName}</h1>
              </div>
              <div className="admin-offering-details__instructors" aria-label="Instructors">
                {instructors.length
                  ? instructors.map((instructor) => <span key={instructor}>{instructor}</span>)
                  : <span>None assigned</span>}
              </div>
            </div>

            <div className="admin-offering-details__actions">
              <button
                type="button"
                role="switch"
                aria-checked={offering.publicationStatus === 'published'}
                aria-label={`Publication status: ${offering.publicationStatus === 'published' ? 'Published' : 'Draft'}`}
                onClick={() => requestConfirmation('status')}
                className={`admin-offerings__publication-switch${offering.publicationStatus === 'published' ? ' is-on' : ''}`}
              >
                <span aria-hidden="true" />
                <span>{offering.publicationStatus === 'published' ? 'Published' : 'Draft'}</span>
              </button>
            </div>
          </div>

          <div className="admin-offering-details__eligible-grid">
            {['CS', 'DMET'].map((major) => {
              const groups = groupsForMajor(major);
              return (
                <section key={major} className="admin-offering-details__eligible-column">
                  <h2>{major} Eligible Groups</h2>
                  <div className="admin-offering-details__chips">
                    {groups.length
                      ? groups.map((group) => (
                        <span key={`${group.major}-${group.semester}`}>Semester {group.semester}</span>
                      ))
                      : <span>None</span>}
                  </div>
                </section>
              );
            })}
          </div>
        </header>

        {actionError && <div className="admin-offerings__error" role="alert">{actionError}</div>}

        <section className="admin-offering-details__slots">
          <div className="admin-offering-details__section-heading">
            <div>
              <p className="admin-offerings__eyebrow">Scheduling</p>
              <h2>Course Slots &amp; Timetable</h2>
            </div>
          </div>

          <CourseSlotSchedule
            slots={slots}
            onSlotClick={(slot) => {
              setActionError('');
              setSlotEditingData(slot);
              setIsSlotModalOpen(true);
            }}
            onAddSlot={handleOpenAddSlot}
            onSlotDelete={(slotId) => requestConfirmation('delete-slot', slotId)}
          />
        </section>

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
                {confirmation.type === 'delete-slot' ? 'Course Slot' : 'Publication Status'}
              </p>
              <h2 id="offering-confirm-title">
                {confirmation.type === 'delete-slot'
                  ? 'Delete this course slot?'
                  : `${offering.publicationStatus === 'draft' ? 'Publish' : 'Unpublish'} this offering?`}
              </h2>
              <p id="offering-confirm-description">
                {confirmation.type === 'delete-slot'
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
                  className={confirmation.type === 'delete-slot' ? 'admin-offerings__danger' : 'admin-offerings__primary'}
                  onClick={handleConfirmAction}
                >
                  {confirmation.type === 'delete-slot' ? 'Delete' : 'Confirm'}
                </button>
              </div>
            </section>
          </div>
        )}
    </div>
  );
}
