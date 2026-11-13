import React, { useState, useEffect } from 'react';
import { scheduleService } from '../../services/scheduleService';
import { formatAcademicStanding } from '../../utils/formatUtils';
import { useToast } from '../../context/ToastContext';
import './scheduleGroup.css';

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
const BORDER = UI.border;

const inputStyle = {
  padding: '10px 12px',
  border: `1px solid ${BORDER}`,
  borderRadius: 10,
  fontSize: 14,
  fontFamily: UI.font,
  background: '#fff',
  color: UI.ink,
  outline: 'none',
};

const buttonPrimary = {
  background: UI.yellow,
  border: 'none',
  padding: '10px 20px',
  borderRadius: 10,
  fontWeight: 650,
  cursor: 'pointer',
  fontSize: 14,
  fontFamily: UI.font,
  color: UI.ink,
};

export default function ScheduleGroup() {
  const { showSuccess } = useToast();
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);

  const [selectedStudent, setSelectedStudent] = useState(null);
  const [assignForm, setAssignForm] = useState({ studyGroup: '', term: 'Winter 2026' });
  const [availableGroups, setAvailableGroups] = useState([]);
  const [msg, setMsg] = useState({ type: '', text: '' });

  const [bulkForm, setBulkForm] = useState({
    studyGroup: '',
    term: 'Winter 2026',
    limit: 30,
    major: '',
    semester: ''
  });

  const handleBulkAssign = async () => {
       if (!bulkForm.studyGroup) {
      setMsg({ type: 'error', text: 'Please select a group template first.' });
      return;
    }
    setMsg({ type: '', text: '' });
    try {
      const res = await scheduleService.bulkAssignGroup(bulkForm);
      showSuccess(res.message || `Assigned ${bulkForm.limit} students to Group ${bulkForm.studyGroup}`);
      loadStudents();
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.message || 'Error bulk assigning' });
    }
  };

  const loadStudents = () => {
    setLoading(true);
    scheduleService.getNormalStudentsForAssign()
      .then(r => setStudents(r.data || r))
      .catch(err => console.error(err))
      .finally(() => setLoading(false));
  };

  useEffect(() => { loadStudents(); }, []);

  useEffect(() => {
    scheduleService.getAvailableGroups(assignForm.term)
      .then(r => setAvailableGroups(r.data || r))
      .catch(err => console.error(err));
  }, [assignForm.term]);

  const handleAssign = async (e) => {
    e.preventDefault();
    setMsg({ type: '', text: '' });
    try {
      await scheduleService.assignGroup({
        studentId: selectedStudent.studentId,
        studyGroup: assignForm.studyGroup,
        term: assignForm.term
      });
      showSuccess(`Assigned ${selectedStudent.fullName} to Group ${assignForm.studyGroup}`);
      setSelectedStudent(null);
      loadStudents();
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.message || err.message });
    }
  };

  return (
    <div style={{ fontFamily: UI.font, color: UI.ink, paddingBottom: '2rem' }}>
      
      <div style={{ marginBottom: 24 }}>
        <p style={{ margin: '0 0 4px', fontSize: 13, fontWeight: 600, color: UI.muted, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          Academic
        </p>
        <h1 style={{ margin: 0, fontSize: 'var(--page-title-size, clamp(24px, 2.5vw, 30px))', fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 1.15 }}>
          Assign Students to Groups
        </h1>
      </div>

      {/* Top Control Bar */}
      <div style={{ background: UI.paper, borderRadius: 20, boxShadow: UI.cardShadow, border: `1px solid ${BORDER}`, padding: '20px 24px', marginBottom: 24 }}>
        <h3 style={{ margin: '0 0 16px', fontSize: 16, fontWeight: 650, color: UI.ink }}>
          Auto-Assign First N Students
        </h3>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
          <input placeholder="Major (e.g. CS)" value={bulkForm.major} onChange={e => setBulkForm({ ...bulkForm, major: e.target.value })} style={{ ...inputStyle, width: 140 }} />
          <input type="number" placeholder="Semester" value={bulkForm.semester} onChange={e => setBulkForm({ ...bulkForm, semester: e.target.value })} style={{ ...inputStyle, width: 120 }} />
          <input type="number" placeholder="Limit (30)" value={bulkForm.limit} onChange={e => setBulkForm({ ...bulkForm, limit: e.target.value })} style={{ ...inputStyle, width: 120 }} />
          <select value={bulkForm.studyGroup} onChange={e => setBulkForm({ ...bulkForm, studyGroup: e.target.value })} style={{ ...inputStyle, width: 250 }}>
            <option value="">-- Select Group Template --</option>
            {availableGroups.map(g => <option key={g._id} value={g.studyGroup}>{g.label}</option>)}
          </select>
          <button onClick={handleBulkAssign} style={buttonPrimary}>Auto-Assign</button>
        </div>
      </div>

      {msg.text && (
        <div style={{ padding: '16px', marginBottom: 24, borderRadius: 12, fontSize: 14, fontWeight: 500, background: msg.type === 'success' ? '#DCFCE7' : '#FEE2E2', color: msg.type === 'success' ? '#166534' : '#991B1B', border: `1px solid ${msg.type === 'success' ? '#BBF7D0' : '#FECACA'}` }}>
          {msg.text}
        </div>
      )}

      {/* Main Table Card */}
      <div style={{ background: UI.paper, borderRadius: 20, boxShadow: UI.cardShadow, border: `1px solid ${BORDER}`, overflow: 'hidden' }}>
        <table className="schedule-group-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead>
            <tr>
              <th style={{ padding: '16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: 11 }}>Student ID</th>
              <th style={{ padding: '16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: 11 }}>Name</th>
              <th style={{ padding: '16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: 11 }}>Major / Sem</th>
              <th style={{ padding: '16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: 11 }}>GPA</th>
              <th style={{ padding: '16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: 11 }}>Standing</th>
              <th style={{ padding: '16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: 11 }}>Advisor</th>
              <th style={{ padding: '16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: 11 }}>Status</th>
              <th style={{ padding: '16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'right', fontWeight: 650, textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: 11 }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="8" style={{ padding: 32, textAlign: 'center', color: UI.muted }}>Loading...</td></tr>
            ) : students
              .filter(s => {
                const matchesMajor = bulkForm.major ? s.major.toLowerCase().includes(bulkForm.major.toLowerCase()) : true;
                const matchesSem = bulkForm.semester ? String(s.semester) === String(bulkForm.semester) : true;
                return matchesMajor && matchesSem;
              })
              .map(s => (
                <tr key={s.studentId}>
                  <td style={{ padding: '16px', borderBottom: `1px solid ${BORDER}`, fontWeight: 600 }}>{s.studentId}</td>
                  <td style={{ padding: '16px', borderBottom: `1px solid ${BORDER}` }}>{s.fullName}</td>
                  <td style={{ padding: '16px', borderBottom: `1px solid ${BORDER}` }}>{s.major} - Sem {s.semester}</td>
                  <td style={{ padding: '16px', borderBottom: `1px solid ${BORDER}` }}>{s.gpa || '-'}</td>
                  <td style={{ padding: '16px', borderBottom: `1px solid ${BORDER}` }}>
                    <span style={{ color: s.standing === 'PROBATION' ? '#991B1B' : 'inherit' }}>
                      {s.standing ? formatAcademicStanding(s.standing) : '-'}
                    </span>
                  </td>
                  <td style={{ padding: '16px', borderBottom: `1px solid ${BORDER}` }}>{s.advisor || '-'}</td>
                  <td style={{ padding: '16px', borderBottom: `1px solid ${BORDER}` }}>
                    {s.isAssigned ? (
                      <span style={{ padding: '4px 10px', background: '#DCFCE7', color: '#166534', borderRadius: 99, fontSize: 12, fontWeight: 650 }}>Group {s.studyGroup}</span>
                    ) : (
                      <span style={{ padding: '4px 10px', background: '#f3f2ee', color: '#4d4d4d', borderRadius: 99, fontSize: 12, fontWeight: 650 }}>Not Assigned</span>
                    )}
                  </td>
                  <td style={{ padding: '16px', borderBottom: `1px solid ${BORDER}`, textAlign: 'right' }}>
                    <button
                      onClick={() => { setSelectedStudent(s); setAssignForm({ studyGroup: '', term: 'Winter 2026' }); }}
                      style={{ background: '#fff', border: `1px solid ${BORDER}`, padding: '6px 14px', borderRadius: 10, fontWeight: 600, fontSize: 13, cursor: 'pointer', fontFamily: UI.font, color: UI.ink }}
                    >
                      {s.isAssigned ? 'Reassign' : 'Assign'}
                    </button>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      {/* Modal */}
      {selectedStudent && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(23,23,23,0.48)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1200, padding: 20 }}>
          <div style={{ background: UI.paper, padding: 32, borderRadius: 20, width: 500, maxWidth: '100%', boxShadow: UI.modalShadow, border: `1px solid ${BORDER}`, fontFamily: UI.font }}>
            <h3 style={{ marginTop: 0, fontSize: 22, fontWeight: 650, marginBottom: 24 }}>Assign {selectedStudent.fullName}</h3>

            <label style={{ fontSize: 14, fontWeight: 650, display: 'block', marginBottom: 8 }}>Term</label>
            <input value={assignForm.term} onChange={e => setAssignForm({ ...assignForm, term: e.target.value })} style={{ ...inputStyle, width: '100%', marginBottom: 20 }} />

            <label style={{ fontSize: 14, fontWeight: 650, display: 'block', marginBottom: 8 }}>Select Study Group</label>
            <select value={assignForm.studyGroup} onChange={e => setAssignForm({ ...assignForm, studyGroup: e.target.value })} style={{ ...inputStyle, width: '100%', marginBottom: 24 }}>
              <option value="">-- Choose a group --</option>
              {availableGroups.map(g => <option key={g._id} value={g.studyGroup}>{g.label}</option>)}
            </select>

            <div style={{ display: 'flex', gap: 12 }}>
              <button onClick={() => setSelectedStudent(null)} style={{ flex: 1, padding: '12px 0', background: '#fff', border: `1px solid ${BORDER}`, borderRadius: 10, fontWeight: 600, cursor: 'pointer', fontFamily: UI.font, color: UI.ink }}>Cancel</button>
              <button onClick={handleAssign} style={{ flex: 1, padding: '12px 0', background: UI.ink, color: '#fff', border: `1px solid ${UI.ink}`, borderRadius: 10, fontWeight: 650, cursor: 'pointer', fontFamily: UI.font }}>Confirm</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}