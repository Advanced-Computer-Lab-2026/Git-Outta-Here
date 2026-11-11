import React, { useEffect, useState } from 'react';
import { templateService } from '../../services/templateService';

const EMPTY = { major: 'CS', semester: '', studyGroup: '', term: 'Winter 2026', slots: [] };

const UI = {
  ink: '#171717',
  muted: '#737373',
  border: '#e8e6e0',
  paper: '#ffffff',
  canvas: '#f7f7f4',
  yellow: '#f4e7a1',
  yellowStrong: '#e5ce63',
  yellowDark: '#7b6823',
  cardShadow: '0 8px 28px rgba(24, 24, 24, 0.045)',
  modalShadow: '0 24px 70px rgba(0, 0, 0, 0.2)',
  font: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
};

const YELLOW = UI.yellowStrong;
const YELLOW_LIGHT = '#fbf5d9';
const YELLOW_DARK = UI.yellowDark;
const BORDER = UI.border;

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Saturday'];
const SLOTS = [
  { start: '08:15', end: '09:45' },
  { start: '10:00', end: '11:30' },
  { start: '11:45', end: '13:15' },
  { start: '13:45', end: '15:15' },
  { start: '15:45', end: '17:15' },
];

const inputStyle = {
  padding: '10px 12px',
  border: `1px solid ${BORDER}`,
  borderRadius: 10,
  fontSize: 14,
  background: '#fff',
  fontFamily: UI.font,
  color: UI.ink,
  outline: 'none',
};

const buttonPrimary = {
  background: UI.yellow,
  color: UI.ink,
  border: 'none',
  padding: '10px 24px',
  borderRadius: 10,
  fontWeight: 650,
  cursor: 'pointer',
  fontSize: 14,
  fontFamily: UI.font,
};

const buttonGhost = {
  background: 'transparent',
  color: UI.muted,
  border: `1px solid ${BORDER}`,
  padding: '10px 24px',
  borderRadius: 10,
  fontWeight: 600,
  cursor: 'pointer',
  fontSize: 14,
  fontFamily: UI.font,
};

export default function ScheduleTemplate() {
  const [form, setForm] = useState(EMPTY);
  const [templates, setTemplates] = useState([]);
  const [availableSlots, setAvailableSlots] = useState([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(false);
    const [toast, setToast] = useState(null);
  const [confirmModal, setConfirmModal] = useState(null);

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

   const load = async () => {
    try {
      const res = await templateService.getAll();
      console.log("TEMPLATES RESPONSE:", res); // 👈 Add this so we can see what the backend sent
      
      // 👇 Safely extract the array regardless of how the backend wrapped it
      let templateArray = [];
      if (Array.isArray(res)) {
        templateArray = res;
      } else if (res && Array.isArray(res.data)) {
        templateArray = res.data;
      } else if (res && res.data && Array.isArray(res.data.data)) {
        templateArray = res.data.data;
      }

      setTemplates(templateArray);
      setError('');
    } catch (e) {
      console.error("TEMPLATE FETCH ERROR:", e);
      setError(e.response?.data?.message || e.message);
    }
  };

  useEffect(() => {
    load(); // 👈 ADD THIS LINE so it fetches templates on page load
  }, []);

  useEffect(() => {
    if (form.term) {
      import('../../services/api').then(({ default: api }) => {
        Promise.all([api.get('/offerings'), api.get('/courses')]).then(([offeringsRes, coursesRes]) => {
          const offerings = offeringsRes.data.data || offeringsRes.data;
          const courses = coursesRes.data.data || coursesRes.data;
          const allSlots = [];
          offerings.forEach(o => {
            const isMatchingMajor = o.eligibleGroups?.some(eg => eg.major === form.major);
            const isMatchingSemester = o.eligibleGroups?.some(eg => eg.semester === Number(form.semester));
            if (form.semester && (!isMatchingMajor || !isMatchingSemester)) return;
            if (o.slots && o.slots.length > 0) {
              let finalCode = "Unknown";
              if (o.course && o.course.courseCode) finalCode = o.course.courseCode;
              else if (o.courseCode) finalCode = o.courseCode;
              else if (o.course) {
                const matchedCourse = courses.find(c => c._id === o.course);
                if (matchedCourse) finalCode = matchedCourse.courseCode;
              }
              o.slots.forEach(s => allSlots.push({ ...s, courseCode: finalCode }));
            }
          });
          setAvailableSlots(allSlots);
        }).catch(console.error);
      });
    }
  }, [form.term, form.major, form.semester]);

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setSuccess(''); setLoading(true);
    try {
      if (editingId) {
        await templateService.update(editingId, form);
        setSuccess('Template updated');
      } else {
        await templateService.create(form);
        setSuccess('Template created');
      }
      setForm(EMPTY); setEditingId(null); load();
    } catch (e) {
      setError(e.response?.data?.message || e.message);
    } finally { setLoading(false); }
  };

     const handleDelete = (id) => {
    setConfirmModal({
      title: 'Delete Template',
      message: 'Are you sure you want to delete this template? This action cannot be undone.',
      onConfirm: async () => {
        try {
          await templateService.delete(id);
          load(); 
          setSuccess('Template deleted');
        } catch (e) {
          setError(e.response?.data?.message || e.message);
        }
      }
    });
  };

  const handleDragStart = (e, slot) => e.dataTransfer.setData("slot", JSON.stringify(slot));
  const handleDrop = (e, day, timeStart, timeEnd, directSlot = null) => {
    if (e) e.preventDefault();
    let slotData = directSlot ? directSlot : JSON.parse(e.dataTransfer.getData("slot"));
    setForm(prev => ({ ...prev, slots: [...prev.slots, { ...slotData, slotId: slotData._id, groupNumber: form.studyGroup }] }));
  };
  const removeSlot = (slotId) => setForm(prev => ({ ...prev, slots: prev.slots.filter(s => s.slotId !== slotId) }));

  return (
    <div style={{ fontFamily: UI.font, color: UI.ink, paddingBottom: '2rem' }}>
      
      <div style={{ marginBottom: 24 }}>
        <p style={{ margin: '0 0 4px', fontSize: 13, fontWeight: 600, color: UI.muted, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          Academic
        </p>
        <h1 style={{ margin: 0, fontSize: 'var(--page-title-size, clamp(24px, 2.5vw, 30px))', fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 1.15 }}>
          {editingId ? 'Edit' : 'Create'} Standard Schedule Template
        </h1>
      </div>

      {error && <div style={{ padding: '16px', background: '#FEE2E2', color: '#991B1B', borderRadius: 12, marginBottom: 24, fontSize: 14, border: '1px solid #FECACA' }}>{error}</div>}
      {success && <div style={{ padding: '16px', background: '#DCFCE7', color: '#166534', borderRadius: 12, marginBottom: 24, fontSize: 14, border: '1px solid #BBF7D0' }}>{success}</div>}

      {/* Form Card */}
      <form onSubmit={submit} style={{ background: UI.paper, padding: '24px', borderRadius: 20, boxShadow: UI.cardShadow, border: `1px solid ${BORDER}`, marginBottom: 24 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16, marginBottom: 24 }}>
          <select value={form.major} onChange={e => setForm({ ...form, major: e.target.value })} style={inputStyle}>
            <option value="CS">CS</option>
            <option value="DMET">DMET</option>
          </select>
          <input type="number" min="1" max="10" placeholder="Semester number" value={form.semester} onChange={e => setForm({ ...form, semester: +e.target.value })} style={inputStyle} />
          <input placeholder="Study Group Number" value={form.studyGroup} onChange={e => setForm({ ...form, studyGroup: e.target.value })} style={inputStyle} />
          <input placeholder="Term (e.g. Winter 2026)" value={form.term} onChange={e => setForm({ ...form, term: e.target.value })} style={inputStyle} />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, marginBottom: 24 }}>
          {/* Available Slots Pane */}
          <div style={{ background: UI.canvas, padding: 20, borderRadius: 16, border: `1px solid ${BORDER}`, overflowX: 'auto' }}>
            <h4 style={{ margin: '0 0 8px 0', fontSize: 16, fontWeight: 650 }}>Available Slots</h4>
            <p style={{ fontSize: 13, color: UI.muted, marginBottom: 16 }}>Drag or Click a slot to add it to the right →</p>

            {availableSlots.length === 0 ? (
              <div style={{ color: UI.muted, fontSize: 14, fontStyle: 'italic' }}>No slots available for {form.term}.</div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
                <thead>
                  <tr>
                    <th style={{ padding: 6, background: UI.yellow, color: YELLOW_DARK, border: `1px solid ${BORDER}`, fontWeight: 650, fontSize: 12 }}>Day</th>
                    {SLOTS.map((s, i) => <th key={i} style={{ padding: 6, background: UI.yellow, color: YELLOW_DARK, border: `1px solid ${BORDER}`, fontWeight: 650, fontSize: 11 }}>{s.start}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {DAYS.map(d => (
                    <tr key={d}>
                      <td style={{ padding: 6, border: `1px solid ${BORDER}`, fontWeight: 650, background: '#fff', fontSize: 11 }}>{d.slice(0, 3)}</td>
                      {SLOTS.map((row, idx) => {
                        const matchingSlots = availableSlots.filter(s => s.day === d && s.startTime && String(s.startTime).trim().slice(0,5).padStart(5, '0') === row.start);
                        return (
                          <td key={idx} style={{ padding: 4, border: `1px solid ${BORDER}`, background: matchingSlots.length > 0 ? YELLOW_LIGHT : '#fff', verticalAlign: 'top', minWidth: 70 }}>
                            {matchingSlots.map((slot, i) => (
                              <div key={i} draggable onDragStart={(e) => handleDragStart(e, slot)} onClick={() => setForm(prev => ({ ...prev, slots: [...prev.slots, { ...slot, slotId: slot._id, groupNumber: form.studyGroup }] }))} style={{ cursor: 'pointer', fontWeight: 650, marginBottom: 4, padding: 4, borderRadius: 6, background: '#fff', border: `1px solid ${BORDER}`, fontSize: 11, fontFamily: UI.font }} title={`${slot.courseCode} (${slot.componentType})`}>
                                {slot.courseCode} ({slot.componentType})
                              </div>
                            ))}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Selected Template Pane */}
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr>
                  <th style={{ padding: 12, background: UI.yellow, color: YELLOW_DARK, border: `1px solid ${BORDER}`, fontWeight: 650, fontSize: 12 }}>Day</th>
                  {SLOTS.map((s, i) => <th key={i} style={{ padding: 12, background: UI.yellow, color: YELLOW_DARK, border: `1px solid ${BORDER}`, fontWeight: 650, fontSize: 12 }}>{s.start} - {s.end}</th>)}
                </tr>
              </thead>
              <tbody>
                {DAYS.map(day => (
                  <tr key={day}>
                    <td style={{ padding: 12, border: `1px solid ${BORDER}`, fontWeight: 650, background: UI.canvas, fontSize: 13 }}>{day}</td>
                    {SLOTS.map((s, i) => {
                      const placedSlot = form.slots.find(sl => sl.day === day && sl.startTime === s.start);
                      return (
                        <td key={i} onDragOver={(e) => e.preventDefault()} onDrop={(e) => handleDrop(e, day, s.start, s.end)} style={{ padding: 8, border: `1px solid ${BORDER}`, minWidth: 110, height: 70, background: placedSlot ? YELLOW_LIGHT : '#fff', verticalAlign: 'top' }}>
                          {placedSlot && (
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                              <div style={{ fontSize: 12, fontWeight: 650 }}>
                                {placedSlot.courseCode}
                                <br />
                                <span style={{ fontWeight: 'normal', color: UI.muted, textTransform: 'capitalize' }}>{placedSlot.componentType}</span>
                              </div>
                              <button type="button" onClick={() => removeSlot(placedSlot.slotId)} style={{ background: 'none', border: 'none', color: 'red', cursor: 'pointer', fontSize: 16, padding: 0 }}>×</button>
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 12 }}>
          <button type="submit" disabled={loading} style={{ ...buttonPrimary, cursor: loading ? 'not-allowed' : 'pointer', opacity: loading ? 0.7 : 1 }}>
            {loading ? 'Saving...' : (editingId ? 'Update Template' : 'Save Template')}
          </button>
          {editingId && <button type="button" onClick={() => { setForm(EMPTY); setEditingId(null); }} style={buttonGhost}>Cancel</button>}
        </div>
      </form>

      {/* Existing Templates Table Card */}
      <div style={{ background: UI.paper, borderRadius: 20, boxShadow: UI.cardShadow, border: `1px solid ${BORDER}`, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead>
            <tr>
              <th style={{ padding: '16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: 11 }}>Major</th>
              <th style={{ padding: '16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: 11 }}>Semester</th>
              <th style={{ padding: '16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: 11 }}>Group</th>
              <th style={{ padding: '16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: 11 }}>Term</th>
              <th style={{ padding: '16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: 11 }}>Slots</th>
              <th style={{ padding: '16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'right', fontWeight: 650, textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: 11 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {templates.map(t => (
              <tr key={t._id}>
                <td style={{ padding: '16px', borderBottom: `1px solid ${BORDER}` }}>{t.major}</td>
                <td style={{ padding: '16px', borderBottom: `1px solid ${BORDER}` }}>{t.semester}</td>
                <td style={{ padding: '16px', borderBottom: `1px solid ${BORDER}` }}>{t.studyGroup}</td>
                <td style={{ padding: '16px', borderBottom: `1px solid ${BORDER}` }}>{t.term}</td>
                <td style={{ padding: '16px', borderBottom: `1px solid ${BORDER}` }}>{(t.slots || []).length}</td>
                <td style={{ padding: '16px', borderBottom: `1px solid ${BORDER}`, display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
                  <button onClick={() => { setEditingId(t._id); setForm({ major: t.major, semester: t.semester, studyGroup: t.studyGroup, term: t.term, slots: t.slots || [] }); }} style={{ background: '#fff', border: `1px solid ${BORDER}`, color: UI.ink, padding: '6px 14px', borderRadius: 10, fontWeight: 600, fontSize: 13, cursor: 'pointer', fontFamily: UI.font }}>
                    Edit
                  </button>
                  <button onClick={() => handleDelete(t._id)} style={{ background: '#FEE2E2', color: '#991B1B', border: 'none', padding: '6px 14px', borderRadius: 10, fontWeight: 600, fontSize: 13, cursor: 'pointer', fontFamily: UI.font }}>
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* ===== CUSTOM TOAST NOTIFICATION ===== */}
      {toast && (
        <div style={{
          position: 'fixed', bottom: 24, right: 24, zIndex: 2000,
          background: toast.type === 'error' ? '#FEE2E2' : '#DCFCE7',
          color: toast.type === 'error' ? '#991B1B' : '#166534',
          padding: '16px 24px', borderRadius: 12, boxShadow: UI.modalShadow,
          border: `1px solid ${toast.type === 'error' ? '#FECACA' : '#BBF7D0'}`,
          fontWeight: 600, fontFamily: UI.font, display: 'flex', alignItems: 'center', gap: 12
        }}>
          {toast.type === 'error' ? '⚠️' : '✅'} {toast.message}
          <button onClick={() => setToast(null)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'inherit', marginLeft: 8, fontSize: 16 }}>×</button>
        </div>
      )}

      {/* ===== CUSTOM CONFIRM MODAL ===== */}
      {confirmModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(23,23,23,0.48)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, padding: 20 }}>
          <div style={{ background: UI.paper, padding: 32, borderRadius: 20, width: 400, maxWidth: '100%', boxShadow: UI.modalShadow, border: `1px solid ${BORDER}`, fontFamily: UI.font }}>
            <h3 style={{ marginTop: 0, fontSize: 20, fontWeight: 650 }}>{confirmModal.title}</h3>
            <p style={{ color: '#62615c', fontSize: 14, marginBottom: 24, lineHeight: 1.6 }}>{confirmModal.message}</p>
            <div style={{ display: 'flex', gap: 12 }}>
              <button onClick={() => setConfirmModal(null)} style={{ ...buttonGhost, flex: 1, padding: '12px 0' }}>Cancel</button>
              <button 
                onClick={() => {
                  confirmModal.onConfirm();
                  setConfirmModal(null);
                }} 
                style={{ flex: 1, padding: '12px 0', background: '#991B1B', color: '#fff', border: 'none', borderRadius: 10, fontWeight: 650, cursor: 'pointer', fontFamily: UI.font }}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}