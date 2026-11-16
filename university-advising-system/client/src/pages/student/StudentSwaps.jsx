import React, { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { scheduleService } from '../../services/scheduleService';
import { useToast } from '../../context/ToastContext';

const DAYS = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];
const SLOTS = [
  { start: '08:15', end: '09:45' }, { start: '10:00', end: '11:30' },
  { start: '11:45', end: '13:15' }, { start: '13:45', end: '15:15' },
  { start: '15:45', end: '17:15' },
];

const UI = {
  ink: '#171717', muted: '#737373', border: '#e8e6e0', paper: '#ffffff',
  canvas: '#f7f7f4', yellow: '#f4e7a1', yellowStrong: '#e5ce63', yellowDark: '#7b6823',
  cardShadow: '0 8px 28px rgba(24, 24, 24, 0.045)', modalShadow: '0 24px 70px rgba(0, 0, 0, 0.2)',
  font: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
};

const YELLOW_DARK = UI.yellowDark;
const YELLOW_LIGHT = '#fbf5d9';
const BORDER = UI.border;
const CARD_SHADOW = UI.cardShadow;

const buttonPrimary = { background: UI.yellow, color: UI.ink, border: 'none', padding: '10px 20px', borderRadius: 10, fontWeight: 650, cursor: 'pointer', fontSize: 14, fontFamily: UI.font };
const buttonGhost = { background: '#fff', color: '#393939', border: `1px solid #e1dfd8`, padding: '10px 20px', borderRadius: 10, fontWeight: 600, cursor: 'pointer', fontSize: 14, fontFamily: UI.font };

export default function StudentSwaps() {
  const { user } = useAuth() || {};
  const studentId = user?.studentId;
  const { showToast } = useToast();

  const [eligibleGroups, setEligibleGroups] = useState([]);
  const [eligibleSwaps, setEligibleSwaps] = useState([]);
  const [mySwaps, setMySwaps] = useState([]);
  const [loading, setLoading] = useState(true);
  
  const [deadlinePassed, setDeadlinePassed] = useState(false);
  const [swapModalOpen, setSwapModalOpen] = useState(false);
  const [selectedDesiredGroup, setSelectedDesiredGroup] = useState('');
  const [confirmModal, setConfirmModal] = useState(null);

   useEffect(() => {
    if (!studentId) return;
    
    Promise.all([
      scheduleService.getWeeklySchedule(studentId).catch(() => null), // 👈 Fetch schedule to get deadline
      scheduleService.getSwapEligibleGroups(studentId).catch(() => []),
      scheduleService.getEligibleOpenSwaps().catch(() => []),
      scheduleService.getMySwapRequests().catch(() => [])
    ]).then(([scheduleRes, groupsRes, swapsRes, mySwapsRes]) => {
      const scheduleData = scheduleRes?.data || scheduleRes;
      
      // 👇 Check if the deadline from the backend has passed
      if (scheduleData?.scheduleSwapDeadline) {
        if (new Date() > new Date(scheduleData.scheduleSwapDeadline)) {
          setDeadlinePassed(true);
        }
      }

      setEligibleGroups(groupsRes?.data || groupsRes || []);
      setEligibleSwaps(swapsRes?.data || swapsRes || []);
      setMySwaps(mySwapsRes?.data || mySwapsRes || []);
      setLoading(false);
    });
  }, [studentId]);
  if (loading) return <div style={{ padding: '2rem', color: UI.muted }}>Loading swaps...</div>;
  
  // GRACEFUL EXIT: Only show this if the backend explicitly rejects a request due to deadline
  if (deadlinePassed) {
    return (
      <div style={{ fontFamily: UI.font, color: UI.ink }}>
        <div style={{ marginBottom: 24 }}>
          <p style={{ margin: '0 0 4px', fontSize: 13, fontWeight: 600, color: UI.muted, textTransform: 'uppercase' }}>Academic</p>
          <h1 style={{ margin: 0, fontSize: 32, fontWeight: 700 }}>Swap Center</h1>
        </div>
        
        <div style={{ background: UI.paper, padding: '60px 40px', borderRadius: 20, textAlign: 'center', border: `1px solid ${BORDER}`, boxShadow: CARD_SHADOW }}>
         
          <h2 style={{ fontSize: 24, fontWeight: 650, color: UI.ink, marginBottom: 12 }}>Swap Deadline Has Passed</h2>
          <p style={{ color: UI.muted, fontSize: 16, maxWidth: 400, margin: '0 auto', lineHeight: 1.6 }}>
            The deadline to request a whole-schedule swap for this term has passed. You can no longer view or request swaps.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div style={{ fontFamily: UI.font, color: UI.ink, paddingBottom: '2rem' }}>
      <div style={{ marginBottom: 24 }}>
        <p style={{ margin: '0 0 4px', fontSize: 13, fontWeight: 600, color: UI.muted, textTransform: 'uppercase' }}>Manage Requests</p>
        <h1 style={{ margin: 0, fontSize: 32, fontWeight: 700 }}>Schedule Swap Requests</h1>
      </div>

      {/* Req 34: Eligible Groups */}
      {eligibleGroups.length > 0 && (
        <div style={{ background: UI.paper, borderRadius: 20, boxShadow: CARD_SHADOW, border: `1px solid ${BORDER}`, padding: '24px', marginBottom: 24 }}>
          <h3 style={{ margin: '0 0 16px', fontSize: 18, fontWeight: 650 }}>Eligible Groups for Whole-Schedule Swap</h3>
          {eligibleGroups.map(g => (
            <div key={g.groupNumber} style={{ padding: 16, marginBottom: 16, border: `1px solid ${BORDER}`, borderRadius: 16, background: '#fff' }}>
              <div style={{ fontWeight: 650, marginBottom: 12 }}>Group {g.groupNumber}</div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr>
                    <th style={{ padding: '8px 12px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, fontSize: 11 }}>Day</th>
                    {SLOTS.map((row, idx) => <th key={idx} style={{ padding: '8px 12px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, fontSize: 11 }}>{row.start} – {row.end}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {DAYS.map(d => (
                    <tr key={d}>
                      <td style={{ padding: '8px 12px', borderBottom: `1px solid ${BORDER}`, fontWeight: 650 }}>{d}</td>
                      {SLOTS.map((row, idx) => {
                        const slot = (g.schedule || []).find(s => s.day === d && s.startTime === row.start && s.endTime === row.end);
                        return (
                          <td key={idx} style={{ padding: '8px 12px', borderBottom: `1px solid ${BORDER}`, borderLeft: `1px solid ${BORDER}`, background: slot ? YELLOW_LIGHT : '#fff' }}>
                            {slot && <><div style={{ fontWeight: 650, fontSize: 11 }}>{slot.courseCode}</div><div style={{ textTransform: 'capitalize', color: UI.muted, fontSize: 10 }}>{slot.componentType}</div></>}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}

      {/* Req 36: View Eligible Open Swaps */}
      {eligibleSwaps.length > 0 && (
        <div style={{ background: UI.paper, borderRadius: 20, boxShadow: CARD_SHADOW, border: `1px solid ${BORDER}`, padding: '24px', marginBottom: 24 }}>
          <h3 style={{ margin: '0 0 16px', fontSize: 18, fontWeight: 650 }}>Eligible Swaps for You</h3>
          <p style={{ margin: '0 0 16px', color: UI.muted, fontSize: 14 }}>These students want to swap into your group. Identities are hidden for privacy.</p>
          <div style={{ display: 'grid', gap: 16 }}>
            {eligibleSwaps.map(req => (
              <div key={req._id} style={{ display: 'flex', flexDirection: 'column', gap: 16, padding: '20px', border: `1px solid ${BORDER}`, borderRadius: 16, background: UI.canvas }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <div style={{ fontWeight: 650, fontSize: 16 }}>Requester's Group: {req.requesterGroup}</div>
                    <div style={{ fontSize: 14, color: UI.muted, marginTop: 4 }}>Wants to move to: <strong>{req.desiredGroups.join(', ')}</strong></div>
                  </div>
                  <button onClick={() => setConfirmModal({ title: 'Complete Swap', message: 'Are you sure you want to complete this swap? This will instantly move you to their group.', onConfirm: async () => { try { await scheduleService.completeSwapRequest(req._id); window.location.reload(); } catch (err) { showToast('error', err.response?.data?.message || 'Error'); } } })} style={{ ...buttonPrimary, background: '#171717', color: '#fff' }}>Complete Swap</button>
                </div>
                
                {/* Visual display of the requester's schedule */}
                <div style={{ background: '#fff', borderRadius: 12, border: `1px solid ${BORDER}`, padding: 12, overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
                    <thead>
                      <tr>
                        <th style={{ padding: '8px 12px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, fontSize: 10 }}>Day</th>
                        {SLOTS.map((row, idx) => (
                          <th key={idx} style={{ padding: '8px 12px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, fontSize: 10 }}>{row.start} – {row.end}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {DAYS.map(d => (
                        <tr key={d}>
                          <td style={{ padding: '8px 12px', borderBottom: `1px solid ${BORDER}`, fontWeight: 650, whiteSpace: 'nowrap' }}>{d}</td>
                          {SLOTS.map((row, idx) => {
                            const slot = (req.requesterSchedule || []).find(s => s.day === d && s.startTime === row.start && s.endTime === row.end);
                            return (
                              <td key={idx} style={{ padding: '8px 12px', borderBottom: `1px solid ${BORDER}`, borderLeft: `1px solid ${BORDER}`, background: slot ? YELLOW_LIGHT : '#fff' }}>
                                {slot && (
                                  <>
                                    <div style={{ fontWeight: 650 }}>{slot.courseCode}</div>
                                    <div style={{ textTransform: 'capitalize', color: UI.muted, fontSize: 10 }}>{slot.componentType}</div>
                                    <div style={{ color: UI.muted, fontSize: 10 }}>{slot.room}</div>
                                  </>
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
            ))}
          </div>
        </div>
      )}

      {/* Req 38: My Swap Requests (With Button in Header) */}
      <div style={{ background: UI.paper, borderRadius: 20, boxShadow: CARD_SHADOW, border: `1px solid ${BORDER}`, padding: '24px', marginBottom: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 650 }}>My Swap Requests</h3>
          
          <button 
            onClick={() => { setSelectedDesiredGroup(''); setSwapModalOpen(true); }} 
            disabled={mySwaps.some(s => s.status === 'Open')}
            style={{
              ...buttonPrimary,
              opacity: mySwaps.some(s => s.status === 'Open') ? 0.5 : 1,
              cursor: mySwaps.some(s => s.status === 'Open') ? 'not-allowed' : 'pointer'
            }}
          >
            + Request Whole-Schedule Swap
          </button>
        </div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead>
            <tr>
              <th style={{ padding: '12px 16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, fontSize: 11 }}>Desired Groups</th>
              <th style={{ padding: '12px 16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, fontSize: 11 }}>Date</th>
              <th style={{ padding: '12px 16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, fontSize: 11 }}>Status</th>
              <th style={{ padding: '12px 16px', background: UI.canvas, color: UI.muted, borderBottom: `1px solid ${BORDER}`, textAlign: 'left', fontWeight: 650, fontSize: 11 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {mySwaps.map(req => (
              <tr key={req._id}>
                <td style={{ padding: '16px', borderBottom: `1px solid ${BORDER}` }}>{req.desiredGroups.join(', ')}</td>
                <td style={{ padding: '16px', borderBottom: `1px solid ${BORDER}` }}>{new Date(req.createdAt).toLocaleDateString()}</td>
                <td style={{ padding: '16px', borderBottom: `1px solid ${BORDER}` }}>
                  <span style={{ padding: '4px 10px', borderRadius: 99, fontSize: 12, fontWeight: 650, background: req.status === 'Completed' ? '#DCFCE7' : req.status === 'Open' ? '#fbf5d9' : '#f3f2ee', color: req.status === 'Completed' ? '#166534' : req.status === 'Open' ? YELLOW_DARK : '#4d4d4d' }}>{req.status}</span>
                </td>
                <td style={{ padding: '16px', borderBottom: `1px solid ${BORDER}` }}>
                  {req.status === 'Open' && (
                    <button onClick={() => setConfirmModal({ title: 'Withdraw Request', message: 'Are you sure you want to withdraw this swap request?', onConfirm: async () => { try { await scheduleService.withdrawSwapRequest(req._id); window.location.reload(); } catch (err) { showToast('error', 'Error'); } } })} style={{ color: '#991B1B', background: 'transparent', border: 'none', cursor: 'pointer', textDecoration: 'underline', fontWeight: 600, fontSize: 13 }}>Withdraw</button>
                  )}
                </td>
              </tr>
            ))}
            {mySwaps.length === 0 && <tr><td colSpan="4" style={{ padding: 24, textAlign: 'center', color: UI.muted }}>No swap requests</td></tr>}
          </tbody>
        </table>
      </div>

      {/* ===== Req. 35: Create Swap Modal ===== */}
      {swapModalOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(23,23,23,0.48)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1200, padding: 20 }}>
          <div style={{ background: UI.paper, padding: 32, borderRadius: 20, width: 450, maxWidth: '100%', boxShadow: UI.modalShadow, border: `1px solid ${BORDER}`, fontFamily: UI.font }}>
            <h3 style={{ marginTop: 0, fontSize: 22, fontWeight: 650 }}>Request a Swap</h3>
            <p style={{ fontSize: 14, color: UI.muted, marginBottom: 20 }}>Select the group(s) you want to swap into. You can only have one active request at a time.</p>
            
            <label style={{ fontSize: 14, fontWeight: 650, display: 'block', marginBottom: 8 }}>Select Desired Group</label>
            <select
              value={selectedDesiredGroup}
              onChange={(e) => setSelectedDesiredGroup(e.target.value)}
              style={{ width: '100%', padding: 12, border: `1px solid ${BORDER}`, borderRadius: 12, fontSize: 14, marginBottom: 24, background: '#fff' }}
            >
              <option value="">-- Choose an eligible group --</option>
              {eligibleGroups.map(g => (
                <option key={g.groupNumber} value={g.groupNumber}>
                  Group {g.groupNumber}
                </option>
              ))}
            </select>

            <div style={{ display: 'flex', gap: 12 }}>
              <button onClick={() => setSwapModalOpen(false)} style={{ ...buttonGhost, flex: 1, padding: '12px 0' }}>Cancel</button>
              <button 
                onClick={async () => {
                  try {
                    if (!selectedDesiredGroup) return showToast('error', 'Please select a group');
                    await scheduleService.createSwapRequest({ desiredGroups: [selectedDesiredGroup] });
                    setSwapModalOpen(false);
                    window.location.reload();
                  } catch (err) {
                    const errorMsg = err.response?.data?.message || 'Error creating swap request';
                    if (errorMsg.toLowerCase().includes('deadline')) {
                      setSwapModalOpen(false);
                      setDeadlinePassed(true);
                    } else {
                      showToast('error', errorMsg);
                    }
                  }
                }} 
                style={{ ...buttonPrimary, flex: 1, padding: '12px 0' }}
              >
                Submit Request
              </button>
            </div>
          </div>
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