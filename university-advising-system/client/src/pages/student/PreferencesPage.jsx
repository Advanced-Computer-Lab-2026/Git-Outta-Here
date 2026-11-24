import React, { useEffect, useMemo, useRef, useState } from 'react';
import Dropdown from '../../components/common/Dropdown/Dropdown';
import api from '../../services/api';
import { scheduleService } from '../../services/scheduleService';
import { useAuth } from '../../hooks/useAuth';
import { formatPreferredSlotLabel, GUC_TIME_SLOTS } from '../../utils/formatUtils';
import { useToast } from '../../context/ToastContext';
import ConfirmDialog from '../../components/common/ConfirmDialog/ConfirmDialog';
import { TrashIcon } from '../../components/common/Icons/Icons';
import '../../components/common/SlotChangeRequests/slotChangeRequestAccount.css';
import '../administrator/adminStudents.css';
import styles from './PreferencesPage.module.css';

import './PreferencesPage.css';
const DAYS = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];
const PRIORITY_CHOICES = [
  'Ideal Days Off',
  'Preferred Days to Attend',
  'Avoided Days',
  'Preferred Time Slots',
  'Avoided Time Slots',
  'Preferred Groups',
];

/*
 * Time-slot preferences are per day AND slot (e.g. First Slot on Wednesday only).
 * They are kept in a map: "<Day>|<Slot>" -> 'prefer' | 'avoid'.
 *
 * Storage stays the two existing string lists (preferredTimeSlots /
 * avoidedTimeRanges): a slot chosen on every day is saved as the plain slot
 * name ("First Slot", the original format); otherwise each day is saved as
 * "<Day> - <Slot>" ("Wednesday - First Slot").
 */
const cellKey = (day, slot) => `${day}|${slot}`;

function addSlotEntries(map, entries, state) {
  (entries || []).forEach((entry) => {
    const raw = String(entry || '').trim();
    if (!raw) return;
    const dayMatch = DAYS.find((day) => raw.toLowerCase().startsWith(`${day.toLowerCase()} - `));
    if (dayMatch) {
      const slot = formatPreferredSlotLabel(raw.slice(dayMatch.length + 3));
      if (GUC_TIME_SLOTS.includes(slot)) map[cellKey(dayMatch, slot)] = state;
      return;
    }
    // Plain slot name (original format): applies to every day.
    const slot = formatPreferredSlotLabel(raw);
    if (GUC_TIME_SLOTS.includes(slot)) DAYS.forEach((day) => { map[cellKey(day, slot)] = state; });
  });
}

function slotMapFromLists(preferred, avoided) {
  const map = {};
  addSlotEntries(map, preferred, 'prefer');
  addSlotEntries(map, avoided, 'avoid');
  return map;
}

function slotListFromMap(map, state) {
  const list = [];
  GUC_TIME_SLOTS.forEach((slot) => {
    const days = DAYS.filter((day) => map[cellKey(day, slot)] === state);
    if (days.length === DAYS.length) list.push(slot);
    else days.forEach((day) => list.push(`${day} - ${slot}`));
  });
  return list;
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
      const slotState = prefs.slotPrefs[cellKey(day, GUC_TIME_SLOTS[idx])];
      if (slotState === 'prefer') score += cell ? 1 : -1;
      if (slotState === 'avoid') score += cell ? -2 : 1;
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
  // "<Day>|<Slot>" -> 'prefer' | 'avoid'
  const [slotPrefs, setSlotPrefs] = useState({});
  const [preferredGroups, setPreferredGroups] = useState([]);
  const [notes, setNotes] = useState('');
  const [priorityOrder, setPriorityOrder] = useState(['', '', '', '', '', '']);
  // One choice for the whole page: Prefer, Avoid or Day Off. A day takes it as a preferred, avoided or off day; a slot takes Prefer or Avoid.
  const [mode, setMode] = useState('prefer');
  const [groups, setGroups] = useState([]);
  const [groupsError, setGroupsError] = useState(false);
  const [groupsTouched, setGroupsTouched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [rankOpen, setRankOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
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
          // null marks a failed request, so the page can say so instead of "No group schedules available."
          scheduleService.getAvailableGroups().catch(() => null),
          api.get('/auth/me').then((r) => r.data?.data?.user || null).catch(() => null),
        ]);
        if (!alive) return;
        setGroupsError(groupsRes === null);
        const list = Array.isArray(groupsRes) ? groupsRes : (groupsRes?.data || groupsRes?.groups || []);
        const major = me?.major || user?.major;
        const sem = me?.currentSemester || user?.currentSemester;
        // The student's own major and semester first; if there is no schedule for it, the major's groups, then all.
        const inMajor = list.filter((g) => !major || !g.major || g.major === major);
        const inSemester = inMajor.filter((g) => !sem || !g.semester || Number(g.semester) === Number(sem));
        const pool = inSemester.length ? inSemester : (inMajor.length ? inMajor : list);
        // A group is saved by its name, so each name is listed once.
        const seen = new Set();
        setGroups(pool.filter((g) => {
          const name = groupLabel(g);
          if (seen.has(name)) return false;
          seen.add(name);
          return true;
        }));

        // Advising deadline: disable preference submission after deadline
        const studentId = me?.studentId || user?.studentId;
        if (studentId) {
          try {
            const schedRes = await scheduleService.getWeeklySchedule(studentId);
            const sched = schedRes?.data || schedRes;
            if (sched?.advisingDeadline) {
              setDeadlinePassed(new Date() >= new Date(sched.advisingDeadline));
            }
          } catch (_) { /* ignore - deadline unknown */ }
        }

        // Start with all days/slots/groups unselected unless seeded
        if (data) {
          setPreferredDaysOff(data.preferredDaysOff || []);
          setPreferredDaysToAttend(data.preferredDaysToAttend || []);
          setAvoidedDays(data.avoidedDays || []);
          setSlotPrefs(slotMapFromLists(data.preferredTimeSlots, data.avoidedTimeRanges));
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
          setSlotPrefs({}); setPreferredGroups([]);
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
    preferredDaysOff, preferredDaysToAttend, avoidedDays, slotPrefs,
  }), [preferredDaysOff, preferredDaysToAttend, avoidedDays, slotPrefs]);

  const hasSlotPrefs = Object.keys(slotPrefs).length > 0;

  const suggestedGroups = useMemo(() => {
    if (!groups.length) return [];
    const hasAnyPref =
      preferredDaysOff.length || preferredDaysToAttend.length || avoidedDays.length || hasSlotPrefs;
    if (!hasAnyPref) return [];
    const scored = groups
      .map((g) => ({ name: groupLabel(g), score: scoreGroup(g, prefState) }))
      .sort((a, b) => b.score - a.score);
    const best = scored[0]?.score ?? 0;
    const picks = scored.filter((s) => s.score >= best - 1 && s.score > -999).map((s) => s.name);
    return picks.length ? picks : (scored[0] ? [scored[0].name] : []);
  }, [groups, prefState, preferredDaysOff, preferredDaysToAttend, avoidedDays, hasSlotPrefs]);

  useEffect(() => {
    if (!hydrated.current) return;
    if (!groupsTouched) setPreferredGroups(suggestedGroups);
  }, [suggestedGroups, groupsTouched]);

  const setDayState = (day, state) => {
    if (deadlinePassed) return;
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
    const next = mode === 'off' ? 'off' : mode === 'avoid' ? 'avoid' : 'attend';
    setDayState(day, cur === next ? 'none' : next);
  };

  const slotStateOf = (day, slotName) => slotPrefs[cellKey(day, slotName)] || 'none';

  // One day + slot at a time: clicking a cell applies the selected mode to that
  // cell only; clicking it again with the same mode clears it.
  const toggleSlotState = (day, slotName) => {
    setGroupsTouched(false);
    const key = cellKey(day, slotName);
    if (mode === 'off' || deadlinePassed) return;
    const want = mode === 'avoid' ? 'avoid' : 'prefer';
    setSlotPrefs((prev) => {
      const next = { ...prev };
      if (next[key] === want) delete next[key];
      else next[key] = want;
      return next;
    });
  };

  const toggleGroup = (name) => {
    if (deadlinePassed) return;
    setGroupsTouched(true);
    setPreferredGroups((prev) => prev.includes(name) ? prev.filter((g) => g !== name) : [...prev, name]);
  };

  const openRankModal = () => {
    if (deadlinePassed) return;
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
  const handleRankApply = () => {
    if (deadlinePassed) return; setPriorityOrder([...rankDraft]); setRankOpen(false); };

  // Clears every choice on the page: day and slot preferences, the ranking,
  // the chosen groups and the note. Nothing is saved until Save Preferences.
  const handleClearAll = () => {
    if (deadlinePassed) { setClearOpen(false); return; }
    setClearOpen(false);
    setPreferredDaysOff([]);
    setPreferredDaysToAttend([]);
    setAvoidedDays([]);
    setSlotPrefs({});
    setPreferredGroups([]);
    setGroupsTouched(false);
    setPriorityOrder(['', '', '', '', '', '']);
    setRankDraft(['', '', '', '', '', '']);
    setNotes('');
    setErrorMessage('');
  };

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
      preferredTimeSlots: slotListFromMap(slotPrefs, 'prefer'),
      avoidedTimeRanges: slotListFromMap(slotPrefs, 'avoid'),
      preferredGroups,
      notes,
      priorityOrder: priorityOrder.filter((p) => p !== ''),
    };
    try {
      const response = await api.post('/preferences/submit', payload);
      showSuccess('Your advisor sees them when building your draft schedule. You can change them until the schedule is processed.', 'Preferences saved');
    } catch (err) {
      setErrorMessage(err.response?.data?.message || 'Failed to save preferences.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="admin-students">
      <div className={styles.topBar}>
        <div className={styles.modes} role="group" aria-label="What a click sets">
          {[['prefer', 'Prefer'], ['avoid', 'Avoid'], ['off', 'Day Off']].map(([key, label]) => (
            <button key={key} type="button" className={`chip${mode === key ? ' is-active' : ''}`} aria-pressed={mode === key} onClick={() => setMode(key)} disabled={deadlinePassed}>{label}</button>
          ))}
        </div>
        <div className={styles.topActions}>
          <button type="button" className={`slot-request__btn ${styles.darkBtn}`} onClick={openRankModal} disabled={deadlinePassed}>Rank Preferences</button>
          <button type="button" className={`slot-request__btn slot-request__btn--outline ${styles.clearBtn}`} onClick={() => setClearOpen(true)} disabled={fetching || deadlinePassed} aria-label="Clear all preferences" title="Clear all">
            <TrashIcon />
          </button>
        </div>
      </div>

      <div className="content-section-box preferences-page__div-3">
        {fetching ? (
          <div className="admin-students__loading">Loading preferences...</div>
        ) : (
          <form onSubmit={handleSubmit} className={styles.form}>
            {deadlinePassed ? <p className={styles.notice} role="status">The advising deadline has passed. Your saved preferences stay as they are and can no longer be changed.</p> : null}
            <section className={styles.section}>
              <h3 className={styles.sectionTitle}>Weekly Preferences</h3>
              <p className={styles.hint}>Choose Prefer, Avoid or Day Off above, then click a day name to mark the whole day, or a time slot to mark only that slot. Click it again to clear it.</p>
              <div className={styles.tableScroll}>
                <table className={styles.prefTable}>
                  <thead>
                    <tr>
                      <th className={styles.corner}>Day \ Slot</th>
                      {GUC_TIME_SLOTS.map((s) => (
                        <th key={s}>{s}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {DAYS.map((day) => {
                      const ds = dayStateOf(day);
                      return (
                        <tr key={day}>
                          <th className={styles.dayHead}>
                            <button type="button" className={`${styles.dayBtn} ${ds === 'attend' ? styles.dayAttend : ds === 'off' ? styles.dayOff : ds === 'avoid' ? styles.dayAvoid : ''}`} onClick={() => onDayHeaderClick(day)} disabled={deadlinePassed}>
                              {day}
                              <span className={styles.daySub}>{ds === 'attend' ? 'Preferred' : ds === 'off' ? 'Day off' : ds === 'avoid' ? 'Avoided' : '—'}</span>
                            </button>
                          </th>
                          {GUC_TIME_SLOTS.map((s) => {
                            const ss = slotStateOf(day, s);
                            const cellCls = ds === 'off' ? styles.cellOff : ds === 'avoid' ? styles.cellAvoidDay : ds === 'attend' ? styles.cellAttend : '';
                            return (
                              <td key={s} className={`${styles.cell} ${cellCls} ${ss === 'prefer' ? styles.cellPreferSlot : ss === 'avoid' ? styles.cellAvoidSlot : ''}`}>
                                <button
                                  type="button"
                                  className={`${styles.cellBtn} ${ss === 'prefer' ? styles.cellBtnPrefer : ss === 'avoid' ? styles.cellBtnAvoid : ''}`}
                                  onClick={() => toggleSlotState(day, s)}
                                  disabled={mode === 'off' || deadlinePassed}
                                  aria-pressed={ss !== 'none'}
                                  aria-label={`${day} ${s}${ss === 'prefer' ? ', preferred' : ss === 'avoid' ? ', avoided' : ''}`}
                                >
                                  {ss === 'prefer' ? 'Prefer' : ss === 'avoid' ? 'Avoid' : ''}
                                </button>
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
                <div className={styles.empty}>
                  {groupsError
                    ? 'Could not load group schedules. Reload the page to try again.'
                    : 'No group schedules available.'}
                </div>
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
                          <input type="checkbox" className={styles.checkboxInput} checked={selected} onChange={() => toggleGroup(name)} disabled={deadlinePassed}/>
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
              <textarea className={styles.textArea} placeholder="e.g., I live very far away and commute..." value={notes} onChange={(e) => setNotes(e.target.value)} disabled={deadlinePassed}/>
            </section>

            {errorMessage ? <div className="admin-students__error" role="alert">{errorMessage}</div> : null}

            <div className={styles.actions}>
              <button type="submit" className="slot-request__btn slot-request__btn--primary" disabled={loading || deadlinePassed}>{loading ? 'Saving...' : 'Save Preferences'}</button>
            </div>
          </form>
        )}
      </div>

      {rankOpen && (
        <ConfirmDialog
          idPrefix="rank-preferences"
          title="Rank Preferences"
          description="Put what matters most to you first. Your advisor uses the order when preferences conflict."
          tone="primary"
          confirmLabel="Apply"
          showClose
          onCancel={() => setRankOpen(false)}
          onConfirm={handleRankApply}
        >
          <div className={styles.priorityList}>
            {[1, 2, 3, 4, 5].map((num, index) => (
              <div key={`priority-${num}`} className={styles.priorityRow}>
                <span className={styles.priorityNum}>{num}.</span>
                <Dropdown
                  className={styles.select}
                  ariaLabel={`Preference ${num}`}
                  options={PRIORITY_CHOICES.map((choice) => ({ value: choice, label: choice }))}
                  value={rankDraft[index] || ''}
                  placeholder="Select a preference"
                  noun="preferences"
                  onChange={(next) => handleRankDraftChange(index, next)}
                />
              </div>
            ))}
          </div>
        </ConfirmDialog>
      )}

      {clearOpen && (
        <ConfirmDialog
          idPrefix="clear-preferences"
          title="Clear all preferences?"
          description="Your day, time slot and group choices, the ranking and your note are cleared. Nothing is saved until you press Save Preferences."
          tone="danger"
          confirmLabel="Clear All"
          onCancel={() => setClearOpen(false)}
          onConfirm={handleClearAll}
        />
      )}
    </div>
  );
}
