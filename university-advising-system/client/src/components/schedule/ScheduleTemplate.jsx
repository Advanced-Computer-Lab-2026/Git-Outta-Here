import React, { useEffect, useState } from 'react';
import { templateService } from '../../services/templateService';
import { offeringService } from '../../services/offeringService';

const EMPTY = { major: 'CS', semester: '', studyGroup: '', term: 'Winter 2027', slots: [] };

const YELLOW = '#F5C518';
const YELLOW_LIGHT = '#FFF7DB';
const YELLOW_DARK = '#8B6914';
const CARD_SHADOW = '0 4px 20px rgba(0,0,0,0.06)';
const BORDER = '#E7E5DC';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Saturday'];
const SLOTS = [
  { start: '08:15', end: '09:45' },
  { start: '10:00', end: '11:30' },
  { start: '11:45', end: '13:15' },
  { start: '13:45', end: '15:15' },
  { start: '15:45', end: '17:15' },
];

export default function ScheduleTemplate() {
  const [form, setForm] = useState(EMPTY);
  const [templates, setTemplates] = useState([]);
  const [availableSlots, setAvailableSlots] = useState([]); 
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    try {
      const res = await templateService.getAll();
      setTemplates(res.data || res);
      setError('');
    } catch (e) {
      setError(e.response?.data?.message || e.message);
    }
  };

    useEffect(() => {
    if (form.term) {
      const params = {};
      if (form.major) params.major = form.major;
      if (form.semester) params.semester = form.semester;

      offeringService.getAll(params).then(offerings => {
        const allSlots = offerings.flatMap(o => (o.slots || []).map(s => ({
          ...s,
          courseCode: o.course?.courseCode || o.courseCode,
          courseName: o.course?.courseName
        })));
        
        // 👇 THIS IS THE ONLY THING ADDED YOU ARE SIMPLY PANICKING FOR NO READSON 
        console.log("CHECK DMET 502 LAB:", allSlots.find(s => s.courseCode === 'DMET 502' && s.componentType === 'lab'));
        
        setAvailableSlots(allSlots);
      }).catch(console.error);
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

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this template?')) return;
    try {
      if (templateService.delete) await templateService.delete(id);
      else await templateService.remove(id); // Fallback if the service uses `remove`
      load();
      setSuccess('Template deleted');
    } catch (e) {
      setError(e.response?.data?.message || e.message);
    }
  };

  const handleDragStart = (e, slot) => {
    e.dataTransfer.setData("slot", JSON.stringify(slot));
  };

   const handleDrop = (e, day, timeStart, timeEnd, directSlot = null) => {
    if (e) e.preventDefault();
    
    let slotData;
    if (directSlot) {
      slotData = directSlot;
    } else {
      slotData = JSON.parse(e.dataTransfer.getData("slot"));
    }

    const newSlot = {
      ...slotData,
      day,
      startTime: timeStart,
      endTime: timeEnd,
      groupNumber: form.studyGroup
    };
    setForm(prev => ({ ...prev, slots: [...prev.slots, newSlot] }));
  };
  const removeSlot = (day, startTime) => {
    setForm(prev => ({
      ...prev,
      slots: prev.slots.filter(s => !(s.day === day && s.startTime === startTime))
    }));
  };

  const inputStyle = { padding: '10px 12px', border: `1px solid ${BORDER}`, borderRadius: 10, fontSize: 14, background: '#fff' };

  return (
    <div style={{ padding: '2rem', maxWidth: 1400, margin: '0 auto' }}>
      <h1 style={{ margin: '0 0 1.5rem', fontSize: 28, fontWeight: 700 }}>
        {editingId ? 'Edit' : 'Create'} Standard Schedule Template
      </h1>

      {error && <div style={{ padding: '12px 16px', background: '#FEE2E2', color: '#991B1B', borderRadius: 12, marginBottom: 16 }}>{error}</div>}
      {success && <div style={{ padding: '12px 16px', background: '#DCFCE7', color: '#166534', borderRadius: 12, marginBottom: 16 }}>{success}</div>}

      <form onSubmit={submit} style={{ background: '#fff', padding: '1.5rem', borderRadius: 20, boxShadow: CARD_SHADOW, border: `1px solid ${BORDER}`, marginBottom: 24 }}>
        
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 20 }}>
          <select value={form.major} onChange={e => setForm({ ...form, major: e.target.value })} style={inputStyle}>
            <option value="CS">CS</option>
            <option value="DMET">DMET</option>
          </select>
       <input type="number" min="1" max="10" placeholder="Type semester number: " value={form.semester} onChange={e => setForm({ ...form, semester: +e.target.value })} style={inputStyle} />
        <input placeholder="Study Group Number: " value={form.studyGroup} onChange={e => setForm({ ...form, studyGroup: e.target.value })} style={inputStyle} />
          <input placeholder="Term (e.g. Winter 2027)" value={form.term} onChange={e => setForm({ ...form, term: e.target.value })} style={inputStyle} />
        </div>

               <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 20 }}>
          
                   <div style={{ background: '#fafafa', padding: 16, borderRadius: 12, border: `1px solid ${BORDER}`, overflowX: 'auto' }}>
            <h4 style={{ margin: '0 0 12px 0' }}>Available Slots</h4>
            <p style={{ fontSize: 12, color: '#666', marginBottom: 12 }}>Drag or Click a slot to add it to the right →</p>
            
            {availableSlots.length === 0 ? (
              <div style={{ color: '#999', fontSize: 13, fontStyle: 'italic' }}>No slots available for {form.term}.</div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 10 }}>
                <thead>
                  <tr>
                    <th style={{ padding: 4, background: YELLOW_LIGHT, border: `1px solid ${BORDER}` }}>Day</th>
                    {SLOTS.map((s, i) => (
                      <th key={i} style={{ padding: 4, background: YELLOW_LIGHT, border: `1px solid ${BORDER}` }}>{s.start}</th>
                    ))}
                  </tr>
                </thead>
                                                             <tbody>
                  {DAYS.map(d => (
                    <tr key={d}>
                      <td style={{ padding: 4, border: `1px solid ${BORDER}`, fontWeight: 700, background: '#fff' }}>{d.slice(0,3)}</td>
                      {SLOTS.map((row, idx) => {
                        
                        // Find slots that match the day, and snap the time to the closest grid column
                        const matchingSlots = availableSlots.filter(s => {
                          if (s.day !== d || !s.startTime) return false;
                          
                          const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
                          const diff = Math.abs(toMin(s.startTime.slice(0, 5)) - toMin(row.start));
                          
                          return diff <= 45; 
                        });
                        
                        return (
                          <td key={idx} style={{ padding: 2, border: `1px solid ${BORDER}`, background: matchingSlots.length > 0 ? YELLOW_LIGHT : '#fff', verticalAlign: 'top', minWidth: 60 }}>
                            {matchingSlots.map((slot, i) => (
                              <div
                                key={i}
                                draggable
                                onDragStart={(e) => handleDragStart(e, slot)}
                                onClick={() => {
                                  // Create a new slot object with the snapped day/time from the grid
                                  const newSlot = {
                                    ...slot,
                                    day: d,
                                    startTime: row.start,
                                    endTime: row.end,
                                    groupNumber: form.studyGroup
                                  };
                                  setForm(prev => ({ ...prev, slots: [...prev.slots, newSlot] }));
                                }}
                                style={{ cursor: 'pointer', fontWeight: 700, marginBottom: 4, padding: 2, borderRadius: 4, background: '#fff', border: `1px solid ${BORDER}`, fontSize: 10 }}
                                title={`${slot.courseCode} (${slot.componentType})`}
                              >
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
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr>
                  <th style={{ padding: 10, background: YELLOW_LIGHT, color: YELLOW_DARK, border: `1px solid ${BORDER}` }}>Day</th>
                  {SLOTS.map((s, i) => (
                    <th key={i} style={{ padding: 10, background: YELLOW_LIGHT, color: YELLOW_DARK, border: `1px solid ${BORDER}` }}>
                      {s.start} - {s.end}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {DAYS.map(day => (
                  <tr key={day}>
                    <td style={{ padding: 10, border: `1px solid ${BORDER}`, fontWeight: 700, background: '#fafafa' }}>{day}</td>
                    {SLOTS.map((s, i) => {
                      const placedSlot = form.slots.find(sl => sl.day === day && sl.startTime === s.start);
                      return (
                        <td 
                          key={i} 
                          onDragOver={(e) => e.preventDefault()} 
                          onDrop={(e) => handleDrop(e, day, s.start, s.end)}
                          style={{ padding: 4, border: `1px solid ${BORDER}`, minWidth: 100, height: 60, background: placedSlot ? YELLOW_LIGHT : '#fff', verticalAlign: 'top' }}
                        >
                          {placedSlot && (
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                              <div style={{ fontSize: 11, fontWeight: 700 }}>
                                {placedSlot.courseCode}
                                <br/>
                                <span style={{ fontWeight: 'normal', color: '#666', textTransform: 'capitalize' }}>{placedSlot.componentType}</span>
                              </div>
                              <button 
                                type="button" 
                                onClick={() => removeSlot(day, s.start)}
                                style={{ background: 'none', border: 'none', color: 'red', cursor: 'pointer', fontSize: 14, padding: 0 }}
                              >×</button>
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

        <div style={{ display: 'flex', gap: 10 }}>
          <button type="submit" disabled={loading} style={{ background: YELLOW, color: '#1A1A1A', border: 'none', padding: '12px 28px', borderRadius: 999, fontWeight: 700, cursor: loading ? 'not-allowed' : 'pointer', fontSize: 15 }}>
            {loading ? 'Saving...' : (editingId ? 'Update Template' : 'Save Template')}
          </button>
          {editingId && (
            <button type="button" onClick={() => { setForm(EMPTY); setEditingId(null); }} style={{ background: 'transparent', color: '#6B7280', border: `1px solid ${BORDER}`, padding: '12px 28px', borderRadius: 999, fontWeight: 600, cursor: 'pointer', fontSize: 15 }}>
              Cancel
            </button>
          )}
        </div>
      </form>

      <h3 style={{ margin: '0 0 1rem', fontSize: 20, fontWeight: 700 }}>Existing Templates</h3>
      <div style={{ background: '#fff', borderRadius: 20, boxShadow: CARD_SHADOW, border: `1px solid ${BORDER}`, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead style={{ background: YELLOW_LIGHT }}>
            <tr>
              <th style={{ padding: '14px 16px', textAlign: 'left', fontWeight: 700, color: YELLOW_DARK }}>Major</th>
              <th style={{ padding: '14px 16px', textAlign: 'left', fontWeight: 700, color: YELLOW_DARK }}>Semester</th>
              <th style={{ padding: '14px 16px', textAlign: 'left', fontWeight: 700, color: YELLOW_DARK }}>Group</th>
              <th style={{ padding: '14px 16px', textAlign: 'left', fontWeight: 700, color: YELLOW_DARK }}>Term</th>
              <th style={{ padding: '14px 16px', textAlign: 'left', fontWeight: 700, color: YELLOW_DARK }}>Slots</th>
              <th style={{ padding: '14px 16px', textAlign: 'left', fontWeight: 700, color: YELLOW_DARK }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {templates.map(t => (
              <tr key={t._id} style={{ borderTop: `1px solid ${BORDER}` }}>
                <td style={{ padding: '14px 16px' }}>{t.major}</td>
                <td style={{ padding: '14px 16px' }}>{t.semester}</td>
                <td style={{ padding: '14px 16px' }}>{t.studyGroup}</td>
                <td style={{ padding: '14px 16px' }}>{t.term}</td>
                <td style={{ padding: '14px 16px' }}>{(t.slots || []).length}</td>
                <td style={{ padding: '14px 16px', display: 'flex', gap: 8 }}>
                  <button onClick={() => { setEditingId(t._id); setForm({ major: t.major, semester: t.semester, studyGroup: t.studyGroup, term: t.term, slots: t.slots || [] }); }} style={{ background: YELLOW, color: '#1A1A1A', border: 'none', padding: '6px 14px', borderRadius: 999, fontWeight: 600, fontSize: 13, cursor: 'pointer' }}>Edit</button>
                  <button onClick={() => handleDelete(t._id)} style={{ background: '#FEE2E2', color: '#991B1B', border: 'none', padding: '6px 14px', borderRadius: 999, fontWeight: 600, fontSize: 13, cursor: 'pointer' }}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}