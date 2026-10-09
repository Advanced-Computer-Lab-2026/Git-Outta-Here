import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { scheduleService } from '../../services/scheduleService';

const YELLOW = '#F5C518';
const BORDER = '#E7E5DC';
const CARD_SHADOW = '0 4px 20px rgba(0,0,0,0.06)';

export default function ScheduleGroup() {
  const [searchParams] = useSearchParams();
  const selectedTemplate = {
    major: searchParams.get('major') || '',
    semester: searchParams.get('semester') || '',
    studyGroup: searchParams.get('studyGroup') || '',
    term: searchParams.get('term') || '',
  };
  const [form, setForm] = useState({
    studentId: '',
    studyGroup: selectedTemplate.studyGroup,
    term: selectedTemplate.term,
  });
  const [msg, setMsg] = useState(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setMsg(null); setLoading(true);
    try {
      await scheduleService.assignGroup(form);
      setMsg({ ok: true, text: `Assigned ${form.studentId} to group ${form.studyGroup}` });
      setForm({ studentId: '', studyGroup: '', term: '' });
    } catch (e) {
      setMsg({ ok: false, text: e.response?.data?.message || e.message });
    } finally { setLoading(false); }
  };

  const inputStyle = {
    width: '100%',
    padding: '12px 14px',
    border: `1px solid ${BORDER}`,
    borderRadius: 10,
    fontSize: 14,
    outline: 'none',
    background: '#fff',
    fontFamily: 'inherit',
  };

  const labelStyle = {
    display: 'block',
    fontSize: 13,
    fontWeight: 600,
    color: '#4B5563',
    marginBottom: 6,
  };

  return (
    <div style={{ padding: '2rem', maxWidth: 640, margin: '0 auto' }}>
      <h1 style={{ margin: '0 0 0.5rem', fontSize: 28, fontWeight: 700 }}>
        Assign Student to Standard Group
      </h1>
      <p style={{ color: '#6B7280', marginBottom: 24, fontSize: 14 }}>
        A student's processed schedule is created from the assigned group's published template.
      </p>

      {selectedTemplate.major && selectedTemplate.semester && (
        <p style={{ color: '#4B5563', marginBottom: 16, fontSize: 14 }}>
          Selected template: {selectedTemplate.major} · Semester {selectedTemplate.semester} · Group {selectedTemplate.studyGroup} · {selectedTemplate.term}
        </p>
      )}

      {msg && (
        <div style={{
          padding: '12px 16px',
          marginBottom: 16,
          borderRadius: 12,
          background: msg.ok ? '#DCFCE7' : '#FEE2E2',
          color: msg.ok ? '#166534' : '#991B1B',
          fontSize: 14,
        }}>
          {msg.text}
        </div>
      )}

      <form
        onSubmit={submit}
        style={{
          background: '#fff',
          padding: '1.75rem',
          borderRadius: 20,
          border: `1px solid ${BORDER}`,
          boxShadow: CARD_SHADOW,
        }}
      >
        <div style={{ marginBottom: 16 }}>
          <label style={labelStyle}>Student ID</label>
          <input
            placeholder="e.g. 64-10001"
            value={form.studentId}
            onChange={e => setForm({ ...form, studentId: e.target.value })}
            style={inputStyle}
          />
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={labelStyle}>Study Group</label>
          <input
            placeholder="e.g. G1"
            value={form.studyGroup}
            onChange={e => setForm({ ...form, studyGroup: e.target.value })}
            style={inputStyle}
          />
        </div>

        <div style={{ marginBottom: 24 }}>
          <label style={labelStyle}>Term</label>
          <input
            placeholder="e.g. Winter 2027"
            value={form.term}
            onChange={e => setForm({ ...form, term: e.target.value })}
            style={inputStyle}
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          style={{
            width: '100%',
            background: YELLOW,
            color: '#1A1A1A',
            border: 'none',
            padding: '14px 24px',
            borderRadius: 999,
            fontWeight: 700,
            fontSize: 15,
            cursor: loading ? 'not-allowed' : 'pointer',
            boxShadow: '0 4px 12px rgba(245,197,24,0.45)',
            opacity: loading ? 0.7 : 1,
          }}
        >
          {loading ? 'Assigning...' : 'Assign Student to Group'}
        </button>
      </form>
    </div>
  );
}