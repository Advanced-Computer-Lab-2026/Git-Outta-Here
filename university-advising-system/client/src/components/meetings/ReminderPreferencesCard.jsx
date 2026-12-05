// Requirements: 152, 153 — when to be reminded of upcoming meetings

import React, { useState } from 'react';
import Dropdown from '../common/Dropdown/Dropdown';
import { useToast } from '../../context/ToastContext';
import { meetingService } from '../../services/meetingService';
import { errorMessage } from '../../services/summerService';
import { reminderLabel } from '../../utils/meetingFormat';
import { LoadState, useLoad } from './LoadState';
import './meetings.css';

const PRESETS = [1440, 60];
const UNITS = [{ value: 1, label: 'minutes' }, { value: 60, label: 'hours' }, { value: 1440, label: 'days' }];
const sorted = (list) => [...list].sort((a, b) => b - a);

function Form({ saved, limits, onSaved }) {
  const { showSuccess, showError } = useToast();
  const [chosen, setChosen] = useState(saved);
  const [amount, setAmount] = useState('');
  const [unit, setUnit] = useState(60);
  const [busy, setBusy] = useState(false);
  const custom = Number(amount) * Number(unit);
  const full = chosen.length >= limits.count;
  const valid = Number.isInteger(custom) && custom >= limits.min && custom <= limits.max;
  const changed = JSON.stringify(sorted(chosen)) !== JSON.stringify(sorted(saved));
  const options = sorted([...new Set([...PRESETS, ...chosen])]);

  const toggle = (value) => setChosen((list) => (list.includes(value) ? list.filter((x) => x !== value) : [...list, value]));
  const add = () => {
    if (!chosen.includes(custom)) setChosen((list) => [...list, custom]);
    setAmount('');
  };

  const save = async () => {
    setBusy(true);
    try {
      const result = await meetingService.saveReminderPreferences(chosen);
      showSuccess(result.minutes.length ? 'Your reminder times were saved.' : 'Meeting reminders are turned off.', 'Saved');
      onSaved(result);
    } catch (err) {
      showError(errorMessage(err, 'Your reminder times could not be saved.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="meetings-form">
      {options.map((value) => (
        <label key={value} className="meetings-form__check">
          <input type="checkbox" checked={chosen.includes(value)} disabled={full && !chosen.includes(value)} onChange={() => toggle(value)} />
          {reminderLabel(value)} before
        </label>
      ))}
      <div className="meetings-form__row">
        <label className="meetings-field">
          Custom time before
          <input type="number" min="1" step="1" value={amount} placeholder="e.g. 3" onChange={(event) => setAmount(event.target.value)} />
        </label>
        <div className="meetings-field">
          <label htmlFor="reminder-unit">Unit</label>
          <Dropdown id="reminder-unit" options={UNITS} value={unit} onChange={(value) => setUnit(Number(value))} />
        </div>
        <button type="button" className="btn btn--outline" disabled={!valid || full} onClick={add}>Add</button>
      </div>
      <p className="meetings__note">Up to {limits.count} reminders, from 5 minutes to 7 days before. Untick all of them to turn reminders off.</p>
      <div className="meetings__buttons">
        <button type="button" className="btn btn--primary" disabled={!changed || busy} onClick={save}>{busy ? 'Saving…' : 'Save Reminders'}</button>
      </div>
    </div>
  );
}

export default function ReminderPreferencesCard() {
  const { data, setData, error, reload } = useLoad(meetingService.getReminderPreferences, 'Your reminder times could not be loaded.');
  return (
    <section className="acct-card meetings__card" aria-label="Meeting reminders">
      <h3 className="meetings__title">Meeting reminders</h3>
      <p className="meetings__note">Sent by email and in the app, and used for the reminders of your connected calendar and calendar files.</p>
      {data
        ? <Form key={data.minutes.join()} saved={data.minutes} limits={data.limits} onSaved={setData} />
        : <LoadState error={error} reload={reload} label="reminders" />}
    </section>
  );
}
