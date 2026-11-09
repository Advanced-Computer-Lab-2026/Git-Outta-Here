import React, { useState, useEffect } from 'react';
import api from '../../services/api';
import styles from './PreferencesPage.module.css';

const DAYS_OPTIONS = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];
const TIMES_OPTIONS = ['Slot 1', 'Slot 2', 'Slot 3', 'Slot 4', 'Slot 5'];

const normalizeTimeSlotLabel = (val) => {
  const s = String(val || '').trim().toLowerCase();
  if (s === 'early morning' || s === 'first' || s === 'first slot' || s === 'slot 1' || s === '1') return 'Slot 1';
  if (s === 'late morning' || s === 'second' || s === 'second slot' || s === 'slot 2' || s === '2') return 'Slot 2';
  if (s === 'afternoon' || s === 'third' || s === 'third slot' || s === 'slot 3' || s === '3') return 'Slot 3';
  if (s === 'late afternoon' || s === 'fourth' || s === 'fourth slot' || s === 'slot 4' || s === '4') return 'Slot 4';
  if (s === 'evening' || s === 'fifth' || s === 'fifth slot' || s === 'slot 5' || s === '5') return 'Slot 5';
  return val;
};

const GROUP_OPTIONS = ['Group 1', 'Group 2', 'Group 3', 'Group 4', 'Group 5'];
const PRIORITY_CHOICES = [
  'Ideal Days Off',
  'Preferred Days to Attend',
  'Avoided Days',
  'Preferred Time Slots',
  'Avoided Time Slots',
  'Preferred Groups',
];

export default function PreferencesPage() {
  const [preferredDaysOff, setPreferredDaysOff] = useState([]);
  const [preferredDaysToAttend, setPreferredDaysToAttend] = useState([]);
  const [avoidedDays, setAvoidedDays] = useState([]);
  const [preferredTimeSlots, setPreferredTimeSlots] = useState([]);
  const [avoidedTimeRanges, setAvoidedTimeRanges] = useState([]);
  const [preferredGroups, setPreferredGroups] = useState([]);
  const [notes, setNotes] = useState('');

  const [priorityOrder, setPriorityOrder] = useState(['', '', '', '', '', '']);

  const [loading, setLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    setLoading(true);
    api.get(`/preferences/my?_t=${new Date().getTime()}`)
      .then((res) => {
        const data = res.data.data;
        if (data) {
          setPreferredDaysOff(data.preferredDaysOff || []);
          setPreferredDaysToAttend(data.preferredDaysToAttend || []);
          setAvoidedDays(data.avoidedDays || []);
          setPreferredTimeSlots([...new Set((data.preferredTimeSlots || []).map(normalizeTimeSlotLabel))]);
          setAvoidedTimeRanges([...new Set((data.avoidedTimeRanges || []).map(normalizeTimeSlotLabel))]);
          setPreferredGroups(data.preferredGroups || []);
          setNotes(data.notes || '');
          if (data.priorityOrder && data.priorityOrder.length > 0) {
            const newOrder = ['', '', '', '', '', ''];
            data.priorityOrder.forEach((p, i) => {
              if (i < 6) newOrder[i] = p;
            });
            setPriorityOrder(newOrder);
          }
        }
      })
      .catch((err) => {
        console.error('Error fetching preferences', err);
      })
      .finally(() => setLoading(false));
  }, []);

  const toggleArrayItem = (array, setArray, item) => {
    if (array.includes(item)) {
      setArray(array.filter((i) => i !== item));
    } else {
      setArray([...array, item]);
    }
  };

  const handlePriorityChange = (index, value) => {
    const newOrder = [...priorityOrder];
    newOrder[index] = value;
    setPriorityOrder(newOrder);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setSuccessMessage('');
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
      setSuccessMessage(response.data.message || 'Preferences saved successfully!');
    } catch (err) {
      setErrorMessage(err.response?.data?.message || 'Failed to save preferences.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.container}>
      <h1 className={styles.title}>Scheduling Preferences</h1>

      <div className={styles.card}>
        <p style={{ color: 'var(--gray, #838383)' }}>
          Submit your preferences for the upcoming academic term. Preferences are advisory and cannot override mandatory courses, prerequisites, published offerings, capacity, timetable-clash rules, or credit-hour limits.
        </p>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
          <div className={styles.section}>
            <span className={styles.sectionTitle}>Ideal Days Off</span>
            <p style={{ color: 'var(--gray, #838383)', fontSize: '0.9rem', marginTop: '-0.25rem', marginBottom: '0.5rem' }}>
              (Days you would prefer to keep completely free)
            </p>
            <div className={styles.checkboxGrid}>
              {DAYS_OPTIONS.map((day) => (
                <label key={`pref-day-${day}`} className={styles.checkboxLabel}>
                  <input
                    type="checkbox"
                    className={styles.checkboxInput}
                    checked={preferredDaysOff.includes(day)}
                    onChange={() => toggleArrayItem(preferredDaysOff, setPreferredDaysOff, day)}
                  />
                  {day}
                </label>
              ))}
            </div>
          </div>

          <div className={styles.section}>
            <span className={styles.sectionTitle}>Preferred Days to Attend</span>
            <div className={styles.checkboxGrid}>
              {DAYS_OPTIONS.map((day) => (
                <label key={`attend-day-${day}`} className={styles.checkboxLabel}>
                  <input
                    type="checkbox"
                    className={styles.checkboxInput}
                    checked={preferredDaysToAttend.includes(day)}
                    onChange={() => toggleArrayItem(preferredDaysToAttend, setPreferredDaysToAttend, day)}
                  />
                  {day}
                </label>
              ))}
            </div>
          </div>

          <div className={styles.section}>
            <span className={styles.sectionTitle}>Avoided Days</span>
            <div className={styles.checkboxGrid}>
              {DAYS_OPTIONS.map((day) => (
                <label key={`avoid-day-${day}`} className={styles.checkboxLabel}>
                  <input
                    type="checkbox"
                    className={styles.checkboxInput}
                    checked={avoidedDays.includes(day)}
                    onChange={() => toggleArrayItem(avoidedDays, setAvoidedDays, day)}
                  />
                  {day}
                </label>
              ))}
            </div>
          </div>

          <div className={styles.section}>
            <span className={styles.sectionTitle}>Preferred Time Slots</span>
            <div className={styles.checkboxGrid}>
              {TIMES_OPTIONS.map((time) => (
                <label key={`pref-time-${time}`} className={styles.checkboxLabel}>
                  <input
                    type="checkbox"
                    className={styles.checkboxInput}
                    checked={preferredTimeSlots.includes(time)}
                    onChange={() => toggleArrayItem(preferredTimeSlots, setPreferredTimeSlots, time)}
                  />
                  {time}
                </label>
              ))}
            </div>
          </div>

          <div className={styles.section}>
            <span className={styles.sectionTitle}>Avoided Time Slots</span>
            <div className={styles.checkboxGrid}>
              {TIMES_OPTIONS.map((time) => (
                <label key={`avoid-time-${time}`} className={styles.checkboxLabel}>
                  <input
                    type="checkbox"
                    className={styles.checkboxInput}
                    checked={avoidedTimeRanges.includes(time)}
                    onChange={() => toggleArrayItem(avoidedTimeRanges, setAvoidedTimeRanges, time)}
                  />
                  {time}
                </label>
              ))}
            </div>
          </div>

          <div className={styles.section}>
            <span className={styles.sectionTitle}>Preferred Groups</span>
            <div className={styles.checkboxGrid}>
              {GROUP_OPTIONS.map((group) => (
                <label key={`pref-group-${group}`} className={styles.checkboxLabel}>
                  <input
                    type="checkbox"
                    className={styles.checkboxInput}
                    checked={preferredGroups.includes(group)}
                    onChange={() => toggleArrayItem(preferredGroups, setPreferredGroups, group)}
                  />
                  {group}
                </label>
              ))}
            </div>
          </div>

          <div className={styles.section}>
            <span className={styles.sectionTitle}>Rank Preferences by Priority</span>
            <p style={{ color: 'var(--gray, #838383)', fontSize: '0.9rem', marginTop: '-0.25rem' }}>
              Select what matters most to you in order of importance.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxWidth: '400px' }}>
              {[1, 2, 3, 4, 5, 6].map((num, index) => (
                <div key={`priority-${num}`} style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <span style={{ fontWeight: 'bold', width: '20px' }}>{num}.</span>
                  <select
                    value={priorityOrder[index]}
                    onChange={(e) => handlePriorityChange(index, e.target.value)}
                    style={{
                      flex: 1,
                      padding: '0.5rem',
                      border: '2px solid #000',
                      borderRadius: '4px',
                      fontFamily: 'Kantumruy Pro, sans-serif',
                    }}
                  >
                    <option value="">-- Select Priority --</option>
                    {PRIORITY_CHOICES.map((choice) => (
                      <option
                        key={choice}
                        value={choice}
                        disabled={priorityOrder.includes(choice) && priorityOrder[index] !== choice}
                      >
                        {choice}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>

          <div className={styles.section}>
            <span className={styles.sectionTitle}>Additional Notes for Advisor</span>
            <textarea
              className={styles.textArea}
              placeholder="e.g., I live very far away and commute..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <button type="submit" className={styles.submitButton} disabled={loading}>
            {loading ? 'Saving...' : 'Save Preferences'}
          </button>
        </form>

        {successMessage && <div className={styles.successBox}>{successMessage}</div>}
        {errorMessage && <div className={styles.errorBox}>{errorMessage}</div>}
      </div>
    </div>
  );
}
