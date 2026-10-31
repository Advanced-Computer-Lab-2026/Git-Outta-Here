import React, { useState, useEffect } from 'react';
import { scheduleService } from '../../services/scheduleService';

const YELLOW = '#F5C518';
const YELLOW_LIGHT = '#FFF7DB';
const BORDER = '#E7E5DC';

export default function ScheduleGroup() {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [assignForm, setAssignForm] = useState({ studyGroup: '', term: 'Winter 2027' });
  const [availableGroups, setAvailableGroups] = useState([]);
  const [msg, setMsg] = useState({ type: '', text: '' });

  const loadStudents = () => {
    setLoading(true);
    scheduleService.getNormalStudentsForAssign()
      .then(r => setStudents(r.data || r))
      .catch(err => console.error(err))
      .finally(() => setLoading(false));
  };

  useEffect(() => { loadStudents(); }, []);

  // This fetches the groups when you click "Assign"
  useEffect(() => {
    if (selectedStudent) {
      scheduleService.getAvailableGroups(assignForm.term)
        .then(r => setAvailableGroups(r.data || r))
        .catch(err => console.error(err));
    }
  }, [selectedStudent, assignForm.term]);

  const handleAssign = async (e) => {
    e.preventDefault();
    setMsg({ type: '', text: '' });
    try {
      await scheduleService.assignGroup({ 
        studentId: selectedStudent.studentId, 
        studyGroup: assignForm.studyGroup, 
        term: assignForm.term 
      });
      setMsg({ type: 'success', text: `Assigned ${selectedStudent.fullName} to Group ${assignForm.studyGroup}` });
      setSelectedStudent(null);
      loadStudents(); 
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.message || err.message });
    }
  };

  const inputStyle = { padding: '10px', border: `1px solid ${BORDER}`, borderRadius: 8, width: '100%', marginBottom: 12 };

  return (
    <div style={{ padding: '2rem', maxWidth: 1200, margin: '0 auto' }}>
      <h1 style={{ fontSize: 28, fontWeight: 700, marginBottom: '1.5rem' }}>Assign Students to Groups</h1>

      {msg.text && (
        <div style={{ padding: 12, marginBottom: 16, borderRadius: 8, background: msg.type === 'success' ? '#DCFCE7' : '#FEE2E2', color: msg.type === 'success' ? '#166534' : '#991B1B' }}>
          {msg.text}
        </div>
      )}

      <div style={{ background: '#fff', borderRadius: 16, border: `1px solid ${BORDER}`, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead>
            <tr style={{ background: YELLOW_LIGHT, color: '#8B6914', textAlign: 'left' }}>
              <th style={{ padding: 16 }}>Student ID</th>
              <th style={{ padding: 16 }}>Name</th>
              <th style={{ padding: 16 }}>Major / Sem</th>
              <th style={{ padding: 16 }}>GPA</th>
              <th style={{ padding: 16 }}>Standing</th>
              <th style={{ padding: 16 }}>Advisor</th>
              <th style={{ padding: 16 }}>Status</th>
              <th style={{ padding: 16, textAlign: 'right' }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="8" style={{ padding: 32, textAlign: 'center' }}>Loading...</td></tr>
            ) : students.map(s => (
              <tr key={s.studentId} style={{ borderTop: `1px solid ${BORDER}` }}>
                <td style={{ padding: 16, fontWeight: 600 }}>{s.studentId}</td>
                <td style={{ padding: 16 }}>{s.fullName}</td>
                <td style={{ padding: 16 }}>{s.major} - Sem {s.semester}</td>
                <td style={{ padding: 16 }}>{s.gpa || '-'}</td>
                <td style={{ padding: 16 }}>
                  <span style={{ color: s.standing === 'PROBATION' ? '#991B1B' : 'inherit' }}>
                    {s.standing === 'GOOD_ACADEMIC_STANDING' ? 'Good' : (s.standing || '-')}
                  </span>
                </td>
                <td style={{ padding: 16 }}>{s.advisor || '-'}</td>
                <td style={{ padding: 16 }}>
                  {s.isAssigned ? (
                    <span style={{ padding: '4px 10px', background: '#DCFCE7', color: '#166534', borderRadius: 99, fontSize: 12, fontWeight: 700 }}>
                      Group {s.studyGroup}
                    </span>
                  ) : (
                    <span style={{ padding: '4px 10px', background: '#F3F4F6', color: '#4B5563', borderRadius: 99, fontSize: 12, fontWeight: 700 }}>
                      Not Assigned
                    </span>
                  )}
                </td>
                <td style={{ padding: 16, textAlign: 'right' }}>
                  <button 
                    onClick={() => {
                        setSelectedStudent(s);
                        setAssignForm({ studyGroup: '', term: 'Winter 2027' });
                    }}
                    style={{ background: YELLOW, border: 'none', padding: '8px 16px', borderRadius: 99, fontWeight: 600, cursor: 'pointer' }}
                  >
                    {s.isAssigned ? 'Reassign' : 'Assign'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selectedStudent && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div style={{ background: '#fff', padding: 32, borderRadius: 20, width: 500 }}>
            <h3 style={{ marginTop: 0 }}>Assign {selectedStudent.fullName}</h3>
            
            <label style={{ fontSize: 13, fontWeight: 600 }}>Term</label>
            <input value={assignForm.term} onChange={e => setAssignForm({...assignForm, term: e.target.value})} style={inputStyle} />

            <label style={{ fontSize: 13, fontWeight: 600 }}>Select Study Group</label>
            <select 
              value={assignForm.studyGroup} 
              onChange={e => setAssignForm({...assignForm, studyGroup: e.target.value})} 
              style={inputStyle}
            >
              <option value="">-- Choose a group --</option>
              {availableGroups.map(g => (
                <option key={g._id} value={g.studyGroup}>
                  {g.label}
                </option>
              ))}
            </select>

            <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
              <button onClick={() => setSelectedStudent(null)} style={{ flex: 1, padding: 12, background: '#F3F4F6', border: 'none', borderRadius: 99, fontWeight: 600, cursor: 'pointer' }}>Cancel</button>
              <button onClick={handleAssign} style={{ flex: 1, padding: 12, background: YELLOW, border: 'none', borderRadius: 99, fontWeight: 700, cursor: 'pointer' }}>Confirm</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}