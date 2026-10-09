import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { templateService } from '../../services/templateService';

const EMPTY = { major: 'CS', semester: 1, studyGroup: 'G1', term: '', slots: [] };

const YELLOW = '#F5C518';
const YELLOW_LIGHT = '#FFF7DB';
const YELLOW_DARK = '#8B6914';
const CARD_SHADOW = '0 4px 20px rgba(0,0,0,0.06)';
const BORDER = '#E7E5DC';
//fix for start <end
const toMin = (t) => {
  if (!t || typeof t !== 'string') return NaN;
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

const invalidSlots = (slots = []) =>
  slots.filter((s) => {
    const a = toMin(s.startTime);
    const b = toMin(s.endTime);
    return !Number.isNaN(a) && !Number.isNaN(b) && a >= b;
  });
  //fix ends
export default function ScheduleTemplate() {
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [templates, setTemplates] = useState([]);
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

  useEffect(() => { load(); }, []);

  const addSlot = () => setForm(f => ({
    ...f,
    slots: [...f.slots, {
      courseCode: '', componentType: 'lecture', groupNumber: '',
      day: 'Sunday', startTime: '08:15', endTime: '10:00', room: '',
    }],
  }));

  const updateSlot = (i, k, v) => setForm(f => {
    const s = [...f.slots]; s[i] = { ...s[i], [k]: v };
    return { ...f, slots: s };
  });

  const removeSlot = i => setForm(f => ({ ...f, slots: f.slots.filter((_, j) => j !== i) }));

  const submit = async (e) => {
    e.preventDefault();
    //fix starts here — refuse to submit invalid slots even if the button guard fails
    if (invalidSlots(form.slots).length > 0) {
      setError('Fix all slots where start time is not before end time.');
      return;
    }
    //fix ends here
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

  const edit = (t) => {
    setEditingId(t._id);
    setForm({
      major: t.major, semester: t.semester, studyGroup: t.studyGroup,
      term: t.term, slots: t.slots || [],
    });
  };

  const cancelEdit = () => { setForm(EMPTY); setEditingId(null); };

  const assignStudent = (template) => {
    const params = new URLSearchParams({
      major: template.major,
      semester: String(template.semester),
      studyGroup: template.studyGroup,
      term: template.term,
    });
    navigate(`/coordinator/assign-group?${params.toString()}`);
  };

  const inputStyle = {
    padding: '10px 12px',
    border: `1px solid ${BORDER}`,
    borderRadius: 10,
    fontSize: 14,
    outline: 'none',
    background: '#fff',
    fontFamily: 'inherit',
  };

  
  //fix starts here — computed guards used by the warning banner + submit button
  const badSlots = invalidSlots(form.slots);
  const hasInvalidSlots = badSlots.length > 0;
  //fix ends here
  return (
    <div style={{ padding: '2rem', maxWidth: 1400, margin: '0 auto' }}>
      <h1 style={{ margin: '0 0 1.5rem', fontSize: 28, fontWeight: 700 }}>
        {editingId ? 'Edit' : 'Create'} Standard Schedule Template
      </h1>

      {error && (
        <div style={{
          padding: '12px 16px',
          background: '#FEE2E2',
          color: '#991B1B',
          borderRadius: 12,
          marginBottom: 16,
          fontSize: 14,
        }}>
          {error}
        </div>
      )}
      {success && (
        <div style={{
          padding: '12px 16px',
          background: '#DCFCE7',
          color: '#166534',
          borderRadius: 12,
          marginBottom: 16,
          fontSize: 14,
        }}>
          {success}
        </div>
      )}

      <form onSubmit={submit} style={{
        background: '#fff',
        padding: '1.5rem',
        borderRadius: 20,
        boxShadow: CARD_SHADOW,
        border: `1px solid ${BORDER}`,
        marginBottom: 24,
      }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 20 }}>
          <select
            value={form.major}
            onChange={e => setForm({ ...form, major: e.target.value })}
            style={inputStyle}
          >
            <option value="CS">CS</option>
            <option value="DMET">DMET</option>
          </select>
          <input
            type="number" min="1" max="10" placeholder="Semester"
            value={form.semester}
            onChange={e => setForm({ ...form, semester: +e.target.value })}
            style={inputStyle}
          />
          <input
            placeholder="Study Group (G1)"
            value={form.studyGroup}
            onChange={e => setForm({ ...form, studyGroup: e.target.value })}
            style={inputStyle}
          />
          <input
            placeholder="Term (2025-Winter)"
            value={form.term}
            onChange={e => setForm({ ...form, term: e.target.value })}
            style={inputStyle}
          />
        </div>

        <button
          type="button"
          onClick={addSlot}
          style={{
            background: YELLOW,
            color: '#1A1A1A',
            border: 'none',
            padding: '10px 22px',
            borderRadius: 999,
            fontWeight: 600,
            cursor: 'pointer',
            fontSize: 14,
            marginBottom: 16,
            boxShadow: '0 2px 6px rgba(245,197,24,0.4)',
          }}
        >
          + Add Slot
        </button>

        {form.slots.length > 0 && (
          <div style={{ marginBottom: 16 }}>
            {form.slots.map((s, i) => (
              <div key={i} style={{
                display: 'grid',
                gridTemplateColumns: '1.2fr 1fr 0.8fr 1fr 0.8fr 0.8fr 1fr 40px',
                gap: 8,
                marginBottom: 8,
                alignItems: 'center',
              }}>
                <input
                  placeholder="Course Code"
                  value={s.courseCode}
                  onChange={e => updateSlot(i, 'courseCode', e.target.value)}
                  style={{ ...inputStyle, padding: '8px 10px', fontSize: 13 }}
                />
                <select
                  value={s.componentType}
                  onChange={e => updateSlot(i, 'componentType', e.target.value)}
                  style={{ ...inputStyle, padding: '8px 10px', fontSize: 13 }}
                >
                  <option value="lecture">lecture</option>
                  <option value="tutorial">tutorial</option>
                  <option value="lab">lab</option>
                </select>
                <input
                  placeholder="Group #"
                  value={s.groupNumber}
                  onChange={e => updateSlot(i, 'groupNumber', e.target.value)}
                  style={{ ...inputStyle, padding: '8px 10px', fontSize: 13 }}
                />
                <select
                  value={s.day}
                  onChange={e => updateSlot(i, 'day', e.target.value)}
                  style={{ ...inputStyle, padding: '8px 10px', fontSize: 13 }}
                >
                  {['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Saturday'].map(d => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
                <input
                  type="time"
                  value={s.startTime}
                  onChange={e => updateSlot(i, 'startTime', e.target.value)}
                  style={{ ...inputStyle, padding: '8px 10px', fontSize: 13 }}
                />
                <input
                  type="time"
                  value={s.endTime}
                  onChange={e => updateSlot(i, 'endTime', e.target.value)}
                  style={{ ...inputStyle, padding: '8px 10px', fontSize: 13 }}
                />
                <input
                  placeholder="Room"
                  value={s.room}
                  onChange={e => updateSlot(i, 'room', e.target.value)}
                  style={{ ...inputStyle, padding: '8px 10px', fontSize: 13 }}
                />
                <button
                  type="button"
                  onClick={() => removeSlot(i)}
                  style={{
                    background: '#FEE2E2',
                    color: '#991B1B',
                    border: 'none',
                    borderRadius: 10,
                    width: 36,
                    height: 36,
                    fontSize: 16,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}

           {/* //fix starts here — warning banner listing the invalid slots */}
        {hasInvalidSlots && (
          <div style={{
            padding: '10px 14px',
            background: '#FEF3C7',
            color: '#92400E',
            borderRadius: 10,
            marginBottom: 12,
            fontSize: 13,
          }}>
            ⚠️ {badSlots.length} slot{badSlots.length > 1 ? 's have' : ' has'} a start time ≥ end time. Fix before saving:
            <ul style={{ margin: '6px 0 0 18px', padding: 0 }}>
              {badSlots.map((s, i) => (
                <li key={i}>
                  {s.courseCode || '(no code)'} · {s.componentType} · {s.day} · {s.startTime}–{s.endTime}
                </li>
              ))}
            </ul>
          </div>
        )}
        {/* //fix ends here */}

        <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
          {/* //fix starts here — disable submit when a slot is invalid */}
          <button
            type="submit"
            disabled={loading || hasInvalidSlots}
            style={{
              background: YELLOW,
              color: '#1A1A1A',
              border: 'none',
              padding: '12px 28px',
              borderRadius: 999,
              fontWeight: 700,
              cursor: (loading || hasInvalidSlots) ? 'not-allowed' : 'pointer',
              fontSize: 15,
              boxShadow: '0 4px 12px rgba(245,197,24,0.45)',
              opacity: (loading || hasInvalidSlots) ? 0.7 : 1,
            }}
          >
            {loading ? 'Saving...' : (editingId ? 'Update Template' : 'Create Template')}
          </button>
          {/* //fix ends here */}
          {editingId && (
            <button
              type="button"
              onClick={cancelEdit}
              style={{
                background: 'transparent',
                color: '#6B7280',
                border: `1px solid ${BORDER}`,
                padding: '12px 28px',
                borderRadius: 999,
                fontWeight: 600,
                cursor: 'pointer',
                fontSize: 15,
              }}
            >
              Cancel
            </button>
          )}
        </div>
      </form>

      <h3 style={{ margin: '0 0 1rem', fontSize: 20, fontWeight: 700 }}>Existing Templates</h3>

      <div style={{
        background: '#fff',
        borderRadius: 20,
        boxShadow: CARD_SHADOW,
        border: `1px solid ${BORDER}`,
        overflow: 'hidden',
      }}>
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
                <td style={{ padding: '14px 16px' }}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <button
                      type="button"
                      onClick={() => edit(t)}
                      style={{
                        background: YELLOW,
                        color: '#1A1A1A',
                        border: 'none',
                        padding: '6px 14px',
                        borderRadius: 999,
                        fontWeight: 600,
                        fontSize: 13,
                        cursor: 'pointer',
                      }}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => assignStudent(t)}
                      style={{
                        background: '#1A1A1A',
                        color: '#FFFFFF',
                        border: 'none',
                        padding: '6px 14px',
                        borderRadius: 999,
                        fontWeight: 600,
                        fontSize: 13,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      Assign a student
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {templates.length === 0 && (
              <tr>
                <td colSpan="6" style={{ padding: 32, textAlign: 'center', color: '#9CA3AF', fontSize: 14 }}>
                  No templates yet
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}