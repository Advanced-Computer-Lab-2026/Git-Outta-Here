import React, { useState, useEffect } from 'react';
import Modal from '../../components/common/Modal/Modal';
import Button from '../../components/common/Button/Button';

const DAYS = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];
const SLOT_TYPES = [
  { value: 'lecture', label: 'Lecture' },
  { value: 'tutorial', label: 'Tutorial' },
  { value: 'lab', label: 'Lab' }
];

export default function SlotFormModal({ isOpen, onClose, onSubmit, initialData = {} }) {
  const isEditing = Boolean(initialData?._id || initialData?.id);
  const [formError, setFormError] = useState('');
  const [formData, setFormData] = useState({
    type: 'lecture',
    groupNumber: 1,
    day: 'Sunday',
    startTime: '08:00',
    endTime: '10:00',
    room: '',
    maxCapacity: 30
  });

  useEffect(() => {
    if (isOpen) {
      setFormError('');
      if (initialData && (initialData._id || initialData.id)) {
        setFormData({
          type: initialData.type || 'lecture',
          groupNumber: initialData.groupNumber !== undefined ? initialData.groupNumber : (initialData.group || 1),
          day: initialData.day || 'Sunday',
          startTime: initialData.startTime || '08:00',
          endTime: initialData.endTime || '10:00',
          room: initialData.room || '',
          maxCapacity: initialData.maxCapacity !== undefined ? initialData.maxCapacity : (initialData.capacity || 30)
        });
      } else {
        setFormData({
          type: 'lecture',
          groupNumber: 1,
          day: 'Sunday',
          startTime: '08:00',
          endTime: '10:00',
          room: '',
          maxCapacity: 30
        });
      }
    }
  }, [isOpen, initialData?._id, initialData?.id]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormError('');
    setFormData(prev => ({
      ...prev,
      [name]: (name === 'groupNumber' || name === 'maxCapacity') ? (value ? Number(value) : '') : value
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!formData.groupNumber || !formData.day || !formData.startTime || !formData.endTime || !formData.room.trim() || !formData.maxCapacity) {
      setFormError('Complete all required fields before saving this slot.');
      return;
    }
    if (formData.startTime && formData.endTime && formData.startTime >= formData.endTime) {
      setFormError('End time must be later than start time.');
      return;
    }
    if (Number(formData.groupNumber) < 1 || Number(formData.maxCapacity) < 1) {
      setFormError('Group number and maximum capacity must be at least 1.');
      return;
    }

    const payload = {
      type: formData.type || 'lecture',
      groupNumber: Number(formData.groupNumber) || 1,
      day: formData.day || 'Sunday',
      startTime: formData.startTime,
      endTime: formData.endTime,
      room: String(formData.room || '').trim().toUpperCase(),
      maxCapacity: Number(formData.maxCapacity) || 30
    };

    Promise.resolve(onSubmit(payload)).catch((error) => {
      setFormError(error.message || 'Could not save this slot. Please try again.');
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? 'Edit Slot' : 'Add Slot'}
      className="admin-offerings__slot-modal"
    >
      <form className="admin-offerings__slot-form" onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '1rem', padding: '0.5rem 0' }}>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <label style={{ fontSize: '0.85rem', fontWeight: 600, color: '#334155' }}>Slot Type</label>
          <select
            name="type"
            value={formData.type}
            onChange={handleChange}
            required
            style={{ padding: '0.55rem', borderRadius: '6px', border: '1px solid #cbd5e1', outline: 'none' }}
          >
            {SLOT_TYPES.map(t => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <label style={{ fontSize: '0.85rem', fontWeight: 600, color: '#334155' }}>Group Number</label>
          <input
            type="number"
            name="groupNumber"
            min="1"
            value={formData.groupNumber}
            onChange={handleChange}
            required
            style={{ padding: '0.55rem', borderRadius: '6px', border: '1px solid #cbd5e1', outline: 'none' }}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <label style={{ fontSize: '0.85rem', fontWeight: 600, color: '#334155' }}>Day</label>
          <select
            name="day"
            value={formData.day}
            onChange={handleChange}
            required
            style={{ padding: '0.55rem', borderRadius: '6px', border: '1px solid #cbd5e1', outline: 'none' }}
          >
            {DAYS.map(day => (
              <option key={day} value={day}>{day}</option>
            ))}
          </select>
        </div>

        <div className="admin-offerings__slot-time-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <label style={{ fontSize: '0.85rem', fontWeight: 600, color: '#334155' }}>Start Time (HH:mm)</label>
            <input
              type="time"
              name="startTime"
              value={formData.startTime}
              onChange={handleChange}
              required
              style={{ padding: '0.55rem', borderRadius: '6px', border: '1px solid #cbd5e1', outline: 'none' }}
            />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <label style={{ fontSize: '0.85rem', fontWeight: 600, color: '#334155' }}>End Time (HH:mm)</label>
            <input
              type="time"
              name="endTime"
              value={formData.endTime}
              onChange={handleChange}
              required
              style={{ padding: '0.55rem', borderRadius: '6px', border: '1px solid #cbd5e1', outline: 'none' }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <label style={{ fontSize: '0.85rem', fontWeight: 600, color: '#334155' }}>Room</label>
          <input
            type="text"
            name="room"
            placeholder="e.g. C7.02, H14"
            value={formData.room}
            onChange={handleChange}
            required
            style={{ padding: '0.55rem', borderRadius: '6px', border: '1px solid #cbd5e1', outline: 'none' }}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <label style={{ fontSize: '0.85rem', fontWeight: 600, color: '#334155' }}>Max Capacity</label>
          <input
            type="number"
            name="maxCapacity"
            min="1"
            value={formData.maxCapacity}
            onChange={handleChange}
            required
            style={{ padding: '0.55rem', borderRadius: '6px', border: '1px solid #cbd5e1', outline: 'none' }}
          />
        </div>

        {formError && <div className="admin-offerings__form-error" role="alert">{formError}</div>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1rem', borderTop: '1px solid #e2e8f0', paddingTop: '1rem' }}>
          <Button variant="secondary" type="button" onClick={onClose}>Cancel</Button>
          <button
            type="submit"
            style={{
              padding: '0.6rem 1.2rem',
              borderRadius: '6px',
              border: 'none',
              background: '#FFCB05',
              color: '#000000',
              fontWeight: 600,
              cursor: 'pointer',
              boxShadow: '0 2px 4px rgba(251, 191, 36, 0.4)'
            }}
          >
            {isEditing ? 'Save Changes' : 'Create Slot'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
