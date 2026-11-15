import React, { useEffect, useMemo, useRef, useState } from 'react';
import api from '../../services/api';
import { scheduleService } from '../../services/scheduleService';
import { useAuth } from '../../hooks/useAuth';
import { formatPreferredSlotLabel, GUC_TIME_SLOTS } from '../../utils/formatUtils';
import { useToast } from '../../context/ToastContext';
import Modal from '../../components/common/Modal/Modal';
import '../administrator/adminStudents.css';
import styles from './PreferencesPage.module.css';

const DAYS = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];
const PRIORITY_CHOICES = [
  'Ideal Days Off',
  'Preferred Days to Attend',
  'Avoided Days',
  'Preferred Time Slots',
  'Avoided Time Slots',
  'Preferred Groups',
];

function slotIndex(slot) {
  const label = formatPreferredSlotLabel(slot);
  const i = GUC_TIME_SLOTS.indexOf(label);
  return i >= 0 ? i : -1;
}

function groupLabel(g) {
  return g.studyGroup != null ? `Group ${g.studyGroup}` : String(g.label || g._id || 'Group');
}

function buildGroupGrid(slots = []) {
  const grid = {};
  DAYS.forEach((d) => { grid[d] = Array(5).fill(null); });
  slots.forEach((s) => {
    if (!s || !s.day || !grid[s.day]) return;
    let idx = -1;
    if (s.startTime) {
      const mins = ((parseInt(String(s.startTime).split(':')[0], 10) || 0) * 60) + (parseInt(String(s.startTime).split(':')[1], 10) || 0);
      if (mins < 600) idx = 0; else if (mins < 700) idx = 1; else if (mins < 810) idx = 2; else if (mins < 930) idx = 3; else idx = 4;
    } else if (s.slotNumber) idx = Math.max(0, Math.min(4, Number(s.slotNumber) - 1));
    if (idx >= 0) grid[s.day][idx] = s;
  });
  return grid;
}

function scoreGroup(group, prefs) {
  const grid = buildGroupGrid(group.slots || []);
  let score = 0;
  DAYS.forEach((day) => {
    const hasClass = grid[day].some(Boolean);
    if (prefs.preferredDaysOff.includes(day)) score += hasClass ? -3 : 3;
    if (prefs.avoidedDays.includes(day)) score += hasClass ? -3 : 2;
    if (prefs.preferredDaysToAttend.includes(day)) score += hasClass ? 2 : -1;
    grid[day].forEach((cell, idx) => {
      const slotName = GUC_TIME_SLOTS[idx];
      if (prefs.preferredTimeSlots.includes(slotName)) score += cell ? 1 : -1;
      if (prefs.avoidedTimeRanges.includes(slotName)) score += cell ? -2 : 1;
    });
  });
  return score;
}

export default function PreferencesPage() {
  const { user } = useAuth() || {};
  const { showSuccess } = useToast();
  const [preferredDaysOff, setPreferredDaysOff] = useState([]);
  const [preferredDaysToAttend, setPreferredDaysToAttend] = useState([]);
  const [avoidedDays, setAvoidedDays] = useState([]);
  const [preferredTimeSlots, setPreferredTimeSlots] = useState([]);
  const [avoidedTimeRanges, setAvoidedTimeRanges] = useState([]);
  const [preferredGroups, setPreferredGroups] = useState([]);
  const [notes, setNotes] = useState('');
  const [priorityOrder, setPriorityOrder] = useState(['', '', '', '', '', '']);
  const [dayMode, setDayMode] = useState('attend');
  const [slotMode, setSlotMode] = useState('prefer');
  const [groups, setGroups] = useState([]);
  const [groupsTouched, setGroupsTouched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [rankOpen, setRankOpen] = useState(false);
  const [rankDraft, setRankDraft] = useState(['', '', '', '', '', '']);
  const [deadlinePassed, setDeadlinePassed] = useState(false);
  const hydrated = useRef(false);

  useEffect(() => {
    let alive = true;
    setFetching(true);
    (async () => {
      try {
        const [data, groupsRes, me] = await Promise.all([
          api.get(`/preferences/my?_t=${new Date().getTime()}`).then((r) => r.data?.data || null).catch(() => null),
          scheduleService.getAvailableGroups().catch(() => []),
          api.get('/auth/me').then((r) => r.data?.data?.user || null).catch(() => null),
        ]);
        if (!alive) return;
        const list = Array.isArray(groupsRes) ? groupsRes : (groupsRes?.data || groupsRes?.groups || []);
        const major = me?.major || user?.major;
        const sem = me?.currentSemester || user?.currentSemester;
        const filtered = list.filter((g) => {
          if (major && g.major && g.major !== major) return false;
          if (sem && g.semester && Number(g.semester) !== Number(sem)) return false;
          return true;
        });
        setGroups(filtered.length ? filtered : list);

        // Advising deadline: disable preference submission after deadline
        const studentId = me?.studentId || user?.studentId;
        if (studentId) {
          try {
            const schedRes = await scheduleService.getWeeklySchedule(studentId);
            const sched = schedRes?.data || schedRes;
            if (sched?.advisingDeadline) {
              setDeadlinePassed(new Date() > new Date(sched.advisingDeadline));
            }
          } catch (_) { /* ignore - deadline unknown */ }
        }

        // Start with all days/slots/groups unselected unless seeded
        if (data) {
          setPreferredDaysOff(data.preferredDaysOff || []);
          setPreferredDaysToAttend(data.preferredDaysToAttend || []);
          setAvoidedDays(data.avoidedDays || []);
          setPreferredTimeSlots([...new Set((data.preferredTimeSlots || []).map(formatPreferredSlotLabel).filter(Boolean))]);
          setAvoidedTimeRanges([...new Set((data.avoidedTimeRanges || []).map(formatPreferredSlotLabel).filter(Boolean))]);
          setPreferredGroups(data.preferredGroups || []);
          setNotes(data.notes || '');
          const newOrder = ['', '', '', '', '', ''];
          if (Array.isArray(data.priorityOrder) && data.priorityOrder.length > 0) {
            data.priorityOrder.forEach((p, i) => { if (i < 6) newOrder[i] = p; });
          }
          setPriorityOrder(newOrder);
          setRankDraft(newOrder);
          const hasSeeded =
            (data.preferredDaysOff && data.preferredDaysOff.length) ||
            (data.preferredDaysToAttend && data.preferredDaysToAttend.length) ||
            (data.avoidedDays && data.avoidedDays.length) ||
            (data.preferredTimeSlots && data.preferredTimeSlots.length) ||
            (data.avoidedTimeRanges && data.avoidedTimeRanges.length) ||
            (data.preferredGroups && data.preferredGroups.length);
          if (hasSeeded) setGroupsTouched(true);
        } else {
          setPreferredDaysOff([]); setPreferredDaysToAttend([]); setAvoidedDays([]);
          setPreferredTimeSlots([]); setAvoidedTimeRanges([]); setPreferredGroups([]);
          setNotes(''); setPriorityOrder(['', '', '', '', '', '']); setRankDraft(['', '', '', '', '', '']);
          setGroupsTouched(false);
        }
        hydrated.current = true;
      } finally {
        if (alive) setFetching(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  const prefState = useMemo(() => ({
    preferredDaysOff, preferredDaysToAttend, avoidedDays, preferredTimeSlots, avoidedTimeRanges,
  }), [preferredDaysOff, preferredDaysToAttend, avoidedDays, preferredTimeSlots, avoidedTimeRanges]);

  const suggestedGroups = useMemo(() => {
    if (!groups.length) return [];
    const hasAnyPref =
      preferredDaysOff.length || preferredDaysToAttend.length || avoidedDays.length ||
      preferredTimeSlots.length || avoidedTimeRanges.length;
    if (!hasAnyPref) return [];
    const scored = groups
      .map((g) => ({ name: groupLabel(g), score: scoreGroup(g, prefState) }))
      .sort((a, b) => b.score - a.score);
    const best = scored[0]?.score ?? 0;
    const picks = scored.filter((s) => s.score >= best - 1 && s.score > -999).map((s) => s.name);
    return picks.length ? picks : (scored[0] ? [scored[0].name] : []);
  }, [groups, prefState, preferredDaysOff, preferredDaysToAttend, avoidedDays, preferredTimeSlots, avoidedTimeRanges]);

  useEffect(() => {
    if (!hydrated.current) return;
    if (!groupsTouched) setPreferredGroups(suggestedGroups);
  }, [suggestedGroups, groupsTouched]);

  const setDayState = (day, state) => {
    setGroupsTouched(false);
    const rm = (arr, d) => arr.filter((x) => x !== d);
    const add = (arr, d) => (arr.includes(d) ? arr : [...arr, d]);
    let off = preferredDaysOff, attend = preferredDaysToAttend, avoid = avoidedDays;
    off = rm(off, day); attend = rm(attend, day); avoid = rm(avoid, day);
    if (state === 'off') off = add(off, day);
    if (state === 'attend') attend = add(attend, day);
    if (state === 'avoid') avoid = add(avoid, day);
    setPreferredDaysOff(off); setPreferredDaysToAttend(attend); setAvoidedDays(avoid);
  };

  const dayStateOf = (day) => {
    if (preferredDaysOff.includes(day)) return 'off';
    if (avoidedDays.includes(day)) return 'avoid';
    if (preferredDaysToAttend.includes(day)) return 'attend';
    return 'none';
  };

  const onDayHeaderClick = (day) => {
    const cur = dayStateOf(day);
    const next = dayMode === 'off' ? 'off' : dayMode === 'avoid' ? 'avoid' : 'attend';
    setDayState(day, cur === next ? 'none' : next);
  };

  const slotStateOf = (slotName) => {
    if (preferredTimeSlots.includes(slotName)) return 'prefer';
    if (avoidedTimeRanges.includes(slotName)) return 'avoid';
    return 'none';
  };

  const toggleSlotState = (slotName) => {
    setGroupsTouched(false);
    const cur = slotStateOf(slotName);
    const want = slotMode === 'avoid' ? 'avoid' : 'prefer';
    let pref = preferredTimeSlots.filter((s) => s !== slotName);
    let avoid = avoidedTimeRanges.filter((s) => s !== slotName);
    if (cur !== want) {
      if (want === 'prefer') pref = [...pref, slotName]; else avoid = [...avoid, slotName];
    }
    setPreferredTimeSlots(pref); setAvoidedTimeRanges(avoid);
  };

  const toggleGroup = (name) => {
    setGroupsTouched(true);
    setPreferredGroups((prev) => prev.includes(name) ? prev.filter((g) => g !== name) : [...prev, name]);
  };

  const openRankModal = () => {
    setRankDraft([...priorityOrder]);
    setRankOpen(true);
  };

  const handleRankDraftChange = (index, value) => {
    setRankDraft((prev) => {
      const next = [...prev];
      // switch preferences: if value is chosen elsewhere, swap with this index
      if (value) {
        const other = next.findIndex((v, i) => i !== index && v === value);
        if (other !== -1) next[other] = next[index];
      }
      next[index] = value;
      return next;
    });
  };

  const handleRankClearAll = () => setRankDraft(['', '', '', '', '', '']);
  const handleRankApply = () => { setPriorityOrder([...rankDraft]); setRankOpen(false); };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (deadlinePassed) return;
    setLoading(true);
    setErrorMessage('');
    const payload = {
      termId: '000000000000000000000000',
      preferredDaysOff,
      preferredDaysToAttend,
      avoidedDays,
      preferredTimeSlots,
      avoidedTimeRanges,
      preferredGroups,
      notes,
      priorityOrder: priorityOrder.filter((p) => p !== ''),
    };
    try {
      const response = await api.post('/preferences/submit', payload);
      showSuccess(response.data.message || 'Preferences saved successfully!');
    } catch (err) {
      setErrorMessage(err.response?.data?.message || 'Failed to save preferences.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="admin-students">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
        <header className="admin-students__heading">
          <p>Academic Advising</p>
          <h2>Scheduling Preferences</h2>
        </header>
        <button type="button" className="btn-secondary" style={{ fontSize: 13, minHeight: 40, padding: '0 16px' }} onClick={openRankModal}>
          Rank Preferences
        </button>
      </div>

      <div className="content-section-box" style={{ marginTop: 0 }}>
        {fetching ? (
          <div className="admin-students__loading">Loading preferences...</div>
        ) : (
          <form onSubmit={handleSubmit} className={styles.form}>
            <section className={styles.section}>
              <h3 className={styles.sectionTitle}>Weekly Preferences</h3>
              <div className={styles.toolbar}>
                <div className={styles.modeGroup}>
                  <span className={styles.modeLabel}>Day:</span>
                  <button type="button" className={`${styles.modeBtn} ${dayMode === 'attend' ? styles.modeBtnActive : ''}`} onClick={() => setDayMode('attend')}>Prefer to attend</button>
                  <button type="button" className={`${styles.modeBtn} ${dayMode === 'off' ? styles.modeBtnActive : ''}`} onClick={() => setDayMode('off')}>Ideal day off</button>
                  <button type="button" className={`${styles.modeBtn} ${dayMode === 'avoid' ? styles.modeBtnActive : ''}`} onClick={() => setDayMode('avoid')}>Avoid day</button>
                </div>
                <div className={styles.modeGroup}>
                  <span className={styles.modeLabel}>Time slot:</span>
                  <button type="button" className={`${styles.modeBtn} ${slotMode === 'prefer' ? styles.modeBtnActive : ''}`} onClick={() => setSlotMode('prefer')}>Prefer</button>
                  <button type="button" className={`${styles.modeBtn} ${slotMode === 'avoid' ? styles.modeBtnActive : ''}`} onClick={() => setSlotMode('avoid')}>Avoid</button>
                </div>
              </div>

              <div className={styles.tableScroll}>
                <table className={styles.prefTable}>
                  <thead>
                    <tr>
                      <th className={styles.corner}>Day \ Slot</th>
                      {GUC_TIME_SLOTS.map((s) => (
                        <th key={s}>
                          <button type="button" className={`${styles.slotHeadBtn} ${slotStateOf(s) === 'prefer' ? styles.slotPrefer : slotStateOf(s) === 'avoid' ? styles.slotAvoid : ''}`} onClick={() => toggleSlotState(s)}>
                            {s}
                            {slotStateOf(s) === 'prefer' ? ' · Prefer' : slotStateOf(s) === 'avoid' ? ' · Avoid' : ''}
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {DAYS.map((day) => {
                      const ds = dayStateOf(day);
                      return (
                        <tr key={day}>
                          <th className={styles.dayHead}>
                            <button type="button" className={`${styles.dayBtn} ${ds === 'attend' ? styles.dayAttend : ds === 'off' ? styles.dayOff : ds === 'avoid' ? styles.dayAvoid : ''}`} onClick={() => onDayHeaderClick(day)}>
                              {day}
                              <span className={styles.daySub}>{ds === 'attend' ? 'Preferred' : ds === 'off' ? 'Day off' : ds === 'avoid' ? 'Avoided' : '—'}</span>
                            </button>
                          </th>
                          {GUC_TIME_SLOTS.map((s, idx) => {
                            const ss = slotStateOf(s);
                            const cellCls = ds === 'off' ? styles.cellOff : ds === 'avoid' ? styles.cellAvoidDay : ds === 'attend' ? styles.cellAttend : '';
                            return (
                              <td key={s} className={`${styles.cell} ${cellCls} ${ss === 'prefer' ? styles.cellPreferSlot : ss === 'avoid' ? styles.cellAvoidSlot : ''}`}>
                                <button type="button" className={styles.cellBtn} onClick={() => toggleSlotState(s)} aria-label={`${day} ${s}`} />
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            <section className={styles.section}>
              <h3 className={styles.sectionTitle}>Preferred Groups</h3>
              {groups.length === 0 ? (
                <div className={styles.empty}>No group schedules available.</div>
              ) : (
                <div className={styles.groupsGrid}>
                  {groups.map((g) => {
                    const name = groupLabel(g);
                    const grid = buildGroupGrid(g.slots || []);
                    const selected = preferredGroups.includes(name);
                    const suggested = suggestedGroups.includes(name);
                    return (
                      <div key={g._id || name} className={`${styles.groupCard} ${selected ? styles.groupCardSelected : ''}`}>
                        <label className={styles.groupHeader}>
                          <input type="checkbox" className={styles.checkboxInput} checked={selected} onChange={() => toggleGroup(name)} />
                          <span className={styles.groupName}>{name}</span>
                          {suggested ? <span className={styles.suggestedBadge}>Suggested</span> : null}
                        </label>
                        <div className={styles.groupMeta}>{g.major ? `${g.major} · Sem ${g.semester}` : ''}{g.term ? ` · ${g.term}` : ''}</div>
                        <div className={styles.miniTableWrap}>
                          <table className={styles.miniTable}>
                            <thead>
                              <tr>
                                <th></th>
                                {GUC_TIME_SLOTS.map((s, i) => <th key={s}>{i + 1}</th>)}
                              </tr>
                            </thead>
                            <tbody>
                              {DAYS.map((day) => (
                                <tr key={day}>
                                  <th>{day.slice(0, 3)}</th>
                                  {grid[day].map((cell, i) => (
                                    <td key={i} className={cell ? styles.miniBusy : ''} title={cell ? `${cell.courseCode || ''} ${cell.componentType || ''}` : ''}>
                                      {cell ? (cell.courseCode || '•') : ''}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className={styles.section}>
              <h3 className={styles.sectionTitle}>Additional Notes for Advisor</h3>
              <textarea className={styles.textArea} placeholder="e.g., I live very far away and commute..." value={notes} onChange={(e) => setNotes(e.target.value)} />
            </section>

            {errorMessage ? <div className="admin-students__error" role="alert">{errorMessage}</div> : null}

            <div className={styles.actions}>
              <button type="submit" className="btn-primary" disabled={loading || deadlinePassed}>{loading ? 'Saving...' : 'Save Preferences'}</button>
            </div>
          </form>
        )}
      </div>

      <Modal isOpen={rankOpen} onClose={() => setRankOpen(false)} title="Rank Preferences" className="admin-students__filter-modal">
        <div className={styles.priorityList} style={{ maxWidth: 'none' }}>
          {[1, 2, 3, 4, 5].map((num, index) => (
            <div key={`priority-${num}`} className={styles.priorityRow}>
              <span className={styles.priorityNum}>{num}.</span>
              <select className={styles.select} value={rankDraft[index] || ''} onChange={(e) => handleRankDraftChange(index, e.target.value)}>
                <option value="">-- Select Priority --</option>
                {PRIORITY_CHOICES.map((choice) => (
                  <option key={choice} value={choice}>{choice}</option>
                ))}
              </select>
            </div>
          ))}
        </div>
        <div className="admin-students__filter-modal-actions">
          <button type="button" className="is-clear" onClick={handleRankClearAll}>Clear All</button>
          <button type="button" className="is-apply" onClick={handleRankApply}>Apply</button>
        </div>
      </Modal>
    </div>
  );
}
