import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { offeringService } from '../../services/offeringService';
import adminService from '../../services/adminService';
import Loading from '../../components/common/Loading/Loading';
import SlotFormModal from '../../components/administrator/SlotFormModal';
import OfferingFormModal from '../../components/administrator/OfferingFormModal';
import CourseSlotSchedule from '../../components/administrator/CourseSlotSchedule';
import '../../components/common/ProfileView/ProfileView.css';
import './adminOfferings.css';

function formatCourseTypeSubtitle(courseType, creditHours) {
  let typeStr = 'Course';
  if (courseType) {
    const lower = String(courseType).toLowerCase();
    if (lower === 'huma') {
      typeStr = 'Humanities course';
    } else if (lower === 'core') {
      typeStr = 'Core course';
    } else if (lower === 'elective') {
      typeStr = 'Elective course';
    } else {
      typeStr = `${lower.charAt(0).toUpperCase() + lower.slice(1)} course`;
    }
  }

  const hours = Number(creditHours);
  const hoursStr = !isNaN(hours) && hours > 0
    ? `${hours} credit ${hours === 1 ? 'hour' : 'hours'}`
    : (creditHours ? `${creditHours} credit hours` : '');

  if (typeStr && hoursStr) {
    return `${typeStr} · ${hoursStr}`;
  }
  return typeStr || hoursStr;
}

function getGroupedTargetList(groups) {
  if (!Array.isArray(groups) || groups.length === 0) return ['All students'];

  const map = {};
  groups.forEach((g) => {
    const major = String(g.major || 'All').trim().toUpperCase();
    const sem = Number(g.semester);
    if (!map[major]) map[major] = [];
    if (sem && !map[major].includes(sem)) {
      map[major].push(sem);
    }
  });

  return Object.entries(map).map(([major, sems]) => {
    sems.sort((a, b) => a - b);
    if (sems.length === 0) return major;
    if (sems.length === 1) return `${major} (Semester ${sems[0]})`;

    const isConsecutive = sems.every((v, i) => i === 0 || v === sems[i - 1] + 1);
    if (isConsecutive && sems.length > 2) {
      return `${major} (Semesters ${sems[0]}–${sems[sems.length - 1]})`;
    }
    return `${major} (Semesters ${sems.join(', ')})`;
  });
}

export default function OfferingDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [offering, setOffering] = useState(null);
  const [slots, setSlots] = useState([]);
  const [courses, setCourses] = useState([]);
  const [terms, setTerms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [isSlotModalOpen, setIsSlotModalOpen] = useState(false);
  const [slotEditingData, setSlotEditingData] = useState({});
  const [isEditOfferingModalOpen, setIsEditOfferingModalOpen] = useState(false);
  const [actionError, setActionError] = useState('');
  const [confirmation, setConfirmation] = useState(null);

  useEffect(() => {
    if (id) {
      loadData();
    }
  }, [id]);

  useEffect(() => {
    if (offering?.course) {
      const code = offering.course?.courseCode || offering.course?.code || '';
      document.title = code ? `${code} — Course Offering & Slots` : 'Course Offering & Slots';
    }
  }, [offering]);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);

      // Fetch offering details (which includes slots and summary) plus terms/courses for editing
      const [res, termsData, coursesData] = await Promise.all([
        offeringService.getById(id),
        adminService.getTerms().catch(() => []),
        adminService.getCourses().catch(() => [])
      ]);

      const offeringData = res?.data || res;

      if (!offeringData || (!offeringData._id && !offeringData.id)) {
        throw new Error('Course offering not found.');
      }

      setOffering(offeringData);
      setSlots(Array.isArray(offeringData.slots) ? offeringData.slots : []);
      setTerms(Array.isArray(termsData) ? termsData : []);
      setCourses(Array.isArray(coursesData) ? coursesData : []);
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

  const handleUpdateOffering = async (formData) => {
    try {
      const payload = {
        instructors: (formData.instructors || []).map((name) => String(name).trim()).filter(Boolean),
        eligibleGroups: (formData.eligibleGroups || []).map((group) => ({
          major: String(group.major || 'CS').trim().toUpperCase(),
          semester: Number(group.semester) || 1,
        })),
        publicationStatus: formData.publicationStatus || offering?.publicationStatus || 'draft',
      };
      await offeringService.update(id, payload);
      setIsEditOfferingModalOpen(false);
      await loadData();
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

  const handleDeleteOffering = async () => {
    try {
      await offeringService.delete(id);
      navigate(offering?.term?._id ? `/admin/offerings?termId=${offering.term._id}` : '/admin/offerings');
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
    } else if (action.type === 'delete-offering') {
      await handleDeleteOffering();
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
          <h2>Offering Details Error</h2>
          <p>{error || 'The requested course offering could not be found or loaded.'}</p>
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
  const creditHours = offering.course?.creditHours;
  const courseType = offering.course?.courseType;
  const faculty = offering.course?.faculty || 'MET';
  const instructors = Array.isArray(offering.instructors) ? offering.instructors : [];
  const eligibleGroups = Array.isArray(offering.eligibleGroups) ? offering.eligibleGroups : [];

  return (
    <div className="profile-page admin-offering-details">
      <header className="admin-offerings__heading">
        <p className="admin-offerings__eyebrow">Academic</p>
        <div className="admin-offerings__title-row">
          <h2>Course Offering &amp; Slots</h2>

          <div className="admin-offerings__heading-actions">
            <button
              type="button"
              className="admin-offerings__secondary"
              onClick={() => navigate(`/admin/offerings/${id}/edit`)}
            >
              Edit Offering Info
            </button>

            <button
              type="button"
              className={offering.publicationStatus === 'published' ? 'admin-offerings__secondary' : 'admin-offerings__primary'}
              onClick={() => requestConfirmation('status')}
            >
              {offering.publicationStatus === 'published' ? 'Unpublish' : 'Publish'}
            </button>

            <button
              type="button"
              className="admin-offerings__danger"
              onClick={() => requestConfirmation('delete-offering')}
            >
              Delete Offering
            </button>
          </div>
        </div>
      </header>

      {/* Course Offering Dossier Card */}
      <article className="profile-dossier admin-offering-dossier">
        <div className="profile-dossier__stripe" aria-hidden="true" />

        <div className="profile-dossier__header">
          <div className="profile-dossier__identity-copy">
            <h1 className="profile-dossier__name">{courseCode} &mdash; {courseName}</h1>
            <p className="profile-dossier__email admin-offering-dossier__subtitle">
              {formatCourseTypeSubtitle(courseType, creditHours)}
            </p>
          </div>

          <div className="profile-dossier__chips">
            <span className="profile-chip">
              {termName}
            </span>
            <span className={`profile-chip ${offering.publicationStatus === 'published' ? 'profile-chip--accent' : ''}`}>
              <span className="admin-offerings__status-dot" aria-hidden="true" />
              {offering.publicationStatus === 'published' ? 'Published' : 'Draft'}
            </span>
          </div>
        </div>

        <div className="profile-dossier__section admin-offering-dossier__section">
          <h2 className="profile-dossier__section-title">Academic Information</h2>

          <div className="profile-dossier__grid profile-dossier__grid--cols-2 admin-offering-dossier__split">
            <div className="profile-dossier__field admin-offering-dossier__column">
              <span className="profile-dossier__label">Instructors</span>
              <div className="profile-dossier__value">
                {instructors.length > 0 ? (
                  instructors.length === 1 ? (
                    instructors[0]
                  ) : (
                    <div className="admin-offering-dossier__lines">
                      {instructors.map((name, idx) => (
                        <div key={idx} className="admin-offering-dossier__line-item">
                          {name}
                        </div>
                      ))}
                    </div>
                  )
                ) : (
                  <span className="admin-offering-dossier__empty">None assigned</span>
                )}
              </div>
            </div>

            <div className="profile-dossier__field admin-offering-dossier__column">
              <span className="profile-dossier__label">Target Students</span>
              <div className="profile-dossier__value">
                {(() => {
                  const targetList = getGroupedTargetList(eligibleGroups);
                  if (targetList.length === 1) return targetList[0];
                  return (
                    <div className="admin-offering-dossier__lines">
                      {targetList.map((item, idx) => (
                        <div key={idx} className="admin-offering-dossier__line-item">
                          {item}
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      </article>

      {actionError && <div className="admin-offerings__error" role="alert">{actionError}</div>}

      {/* 3. Schedule & Timetable (Kept as is) */}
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

      {/* Add / Edit Slot Modal (Kept as is) */}
      <SlotFormModal
        isOpen={isSlotModalOpen}
        onClose={() => setIsSlotModalOpen(false)}
        onSubmit={slotEditingData._id || slotEditingData.id ? handleUpdateSlot : handleAddSlot}
        initialData={slotEditingData}
      />

      {/* Edit Offering Info Modal (Unified Modal for Instructors & Groups) */}
      {isEditOfferingModalOpen && (
        <OfferingFormModal
          isOpen={isEditOfferingModalOpen}
          presentation="modal"
          isEditing={true}
          onClose={() => setIsEditOfferingModalOpen(false)}
          onSubmit={handleUpdateOffering}
          courses={courses}
          terms={terms}
          currentTerm={offering.term}
          initialData={offering}
        />
      )}

      {/* Confirmation Dialog */}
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
              {confirmation.type === 'delete-offering'
                ? 'Course Offering'
                : confirmation.type === 'delete-slot'
                ? 'Course Slot'
                : 'Publication Status'}
            </p>
            <h2 id="offering-confirm-title">
              {confirmation.type === 'delete-offering'
                ? 'Delete this entire course offering?'
                : confirmation.type === 'delete-slot'
                ? 'Delete this course slot?'
                : `${offering.publicationStatus === 'draft' ? 'Publish' : 'Unpublish'} this offering?`}
            </h2>
            <p id="offering-confirm-description">
              {confirmation.type === 'delete-offering'
                ? 'All associated timetable slots will also be removed. Offerings with enrolled students cannot be deleted.'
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
