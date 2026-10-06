import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { offeringService } from '../../services/offeringService';
import adminService from '../../services/adminService';
import Table from '../../components/common/Table/Table';
import Button from '../../components/common/Button/Button';
import StatusBadge from '../../components/common/StatusBadge/StatusBadge';
import Loading from '../../components/common/Loading/Loading';
import ErrorMessage from '../../components/common/ErrorMessage/ErrorMessage';
import OfferingFormModal from '../../components/administrator/OfferingFormModal';
import SlotFormModal from '../../components/administrator/SlotFormModal';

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
    const confirmMsg = `Change publication status to ${targetStatus === 'published' ? 'Published' : 'Draft'}?`;
    if (!window.confirm(confirmMsg)) return;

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
      alert(fullMsg);
    }
  };

  const handleDeleteOffering = async () => {
    if (!window.confirm('Are you sure you want to delete this course offering? This action cannot be undone.')) return;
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
      alert(fullMsg);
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
      alert(fullMsg);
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
      alert(fullMsg);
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
      alert(fullMsg);
    }
  };

  const handleDeleteSlot = async (slotId) => {
    if (!window.confirm('Delete this slot? Slots with assigned students cannot be deleted.')) return;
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
      alert(fullMsg);
    }
  };

  const slotColumns = [
    {
      title: 'Slot Type',
      key: 'type',
      render: (val) => {
        const typeStr = String(val || '').toLowerCase();
        let bg = '#dbeafe';
        let color = '#1e40af';
        if (typeStr === 'tutorial') {
          bg = '#fef3c7';
          color = '#92400e';
        } else if (typeStr === 'lab') {
          bg = '#f3e8ff';
          color = '#6b21a8';
        }
        return (
          <span style={{
            textTransform: 'uppercase',
            fontWeight: 700,
            fontSize: '0.75rem',
            padding: '0.2rem 0.6rem',
            borderRadius: '4px',
            backgroundColor: bg,
            color: color,
            display: 'inline-block'
          }}>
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
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setSlotEditingData(row);
              setIsSlotModalOpen(true);
            }}
          >
            Edit
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={() => handleDeleteSlot(row._id || row.id)}
          >
            Delete
          </Button>
        </div>
      )
    }
  ];

  // Explicit Loading State
  if (loading) {
    return (
      <div style={{ padding: '4rem 2rem', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '1rem', background: '#ffffff', minHeight: '80vh' }}>
        <Loading />
        <p style={{ color: '#64748b', fontSize: '1rem', fontWeight: 500 }}>Loading course offering details...</p>
      </div>
    );
  }

  // Explicit Fallback Error State
  if (error || !offering) {
    return (
      <div style={{ padding: '3rem 2rem', display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '80vh', background: '#f8fafc' }}>
        <div style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid #fee2e2', padding: '2.5rem', maxWidth: '520px', width: '100%', textAlign: 'center', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)' }}>
          <div style={{ fontSize: '2.5rem', marginBottom: '1rem' }}>⚠️</div>
          <h2 style={{ color: '#dc2626', margin: '0 0 0.5rem 0', fontSize: '1.35rem', fontWeight: 600 }}>
            Offering Details Error
          </h2>
          <p style={{ color: '#64748b', margin: '0 0 1.5rem 0', fontSize: '0.925rem', lineHeight: 1.5 }}>
            {error || 'The requested course offering could not be found or loaded.'}
          </p>
          <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
            <Button variant="outline" onClick={loadData}>
              Try Again
            </Button>
            <Button variant="primary" onClick={() => navigate('/admin/offerings')}>
              Back to Course Offerings
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const courseCode = offering.course?.courseCode || offering.course?.code || 'Course Code';
  const courseName = offering.course?.courseName || offering.course?.name || 'Course Name';
  const termName = offering.term?.name || 'Term';

  return (
    <div style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '2rem', background: '#ffffff', minHeight: '100vh' }}>
      {/* Header section with course code, name, publication status, and management buttons */}
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', borderBottom: '4px solid #FFCB05', paddingBottom: '1.25rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.5rem' }}>
            <h1 style={{ margin: 0, fontSize: '1.85rem', fontWeight: 700, color: '#0f172a' }}>
              {courseCode} - {courseName}
            </h1>
            <StatusBadge status={offering.publicationStatus} />
          </div>
          <p style={{ color: '#64748b', margin: '0 0 0.5rem 0', fontSize: '0.95rem' }}>
            <strong>Term:</strong> {termName} &nbsp;|&nbsp; <strong>Instructor(s):</strong> {offering.instructors?.join(', ') || 'None assigned'}
          </p>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <span style={{ fontSize: '0.85rem', color: '#475569', background: '#f1f5f9', padding: '0.2rem 0.6rem', borderRadius: '4px' }}>
              <strong>Eligible Groups:</strong> {offering.eligibleGroups?.map(g => `${g.major} (Sem ${g.semester})`).join(', ') || 'All'}
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <Button variant="outline" onClick={() => setIsOfferingModalOpen(true)}>
            Edit Offering
          </Button>
          <Button
            variant={offering.publicationStatus === 'draft' ? 'primary' : 'outline'}
            onClick={handleToggleStatus}
          >
            {offering.publicationStatus === 'draft' ? 'Publish Offering' : 'Unpublish Offering'}
          </Button>
          <Button variant="danger" onClick={handleDeleteOffering}>
            Delete Offering
          </Button>
        </div>
      </header>

      {/* Slots Section: Lecture, Tutorial, Lab slot management */}
      <section style={{ background: '#fffbe6', padding: '1.5rem', borderRadius: '12px', border: '1px solid #FFCB05', boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 600, color: '#0f172a' }}>
              Course Slots &amp; Timetable
            </h3>
            <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.85rem', color: '#64748b' }}>
              Manage lecture, tutorial, and lab groups, room allocations, and student quotas.
            </p>
          </div>
          <Button
            variant="primary"
            onClick={() => {
              setSlotEditingData({});
              setIsSlotModalOpen(true);
            }}
          >
            + Add Slot
          </Button>
        </div>

        <div style={{ background: '#ffffff', borderRadius: '8px', overflow: 'hidden', border: '1px solid #e2e8f0' }}>
          <Table columns={slotColumns} data={slots} keyField="_id" />
        </div>
      </section>

      {/* Edit Offering Form */}
      {isOfferingModalOpen && (
        <OfferingFormModal
          isOpen={isOfferingModalOpen}
          onClose={() => setIsOfferingModalOpen(false)}
          onSubmit={handleUpdateOffering}
          initialData={offering}
          courses={courses}
          terms={terms}
        />
      )}

      {/* Add / Edit Slot Modal */}
      <SlotFormModal
        isOpen={isSlotModalOpen}
        onClose={() => setIsSlotModalOpen(false)}
        onSubmit={slotEditingData._id || slotEditingData.id ? handleUpdateSlot : handleAddSlot}
        initialData={slotEditingData}
      />
    </div>
  );
}
