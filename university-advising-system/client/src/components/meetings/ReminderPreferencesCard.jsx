// Requirements: 152, 153, 190 — when to be reminded of upcoming meetings and of follow-up actions

import React, { useState } from 'react';
import Dropdown from '../common/Dropdown/Dropdown';
import TimePicker from '../common/TimePicker/TimePicker';
import { PlusIcon } from '../common/Icons/Icons';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../hooks/useAuth';
import { meetingService } from '../../services/meetingService';
import { errorMessage } from '../../services/summerService';
import { reminderLabel } from '../../utils/meetingFormat';
import { LoadState, useLoad } from './LoadState';
import './meetings.css';

const MEETING_PRESETS = [1440, 60];
const FOLLOW_UP_PRESETS = [3, 1];
const UNITS = [{ value: 1, label: 'minutes' }, { value: 60, label: 'hours' }, { value: 1440, label: 'days' }];
const sorted = (list) => [...list].sort((a, b) => b - a);
const same = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
const daysLabel = (days) => `${days} day${days === 1 ? '' : 's'}`;
const FOLLOW_UP_ABOUT = {
  student: 'follow-up actions you still have to do',
  advisor: 'follow-up actions you still have to do and submitted ones waiting for your review',
  coordinator: 'submitted follow-up actions waiting for your review',
};

/** The checkboxes of one kind of reminder, then the custom time. `units` adds the unit choice; without it, days. */
function Times({ chosen, setChosen, presets, limits, label, units, name }) {
  const [amount, setAmount] = useState('');
  const [unit, setUnit] = useState(60);
  const custom = Number(amount) * (units ? Number(unit) : 1);
  const full = chosen.length >= limits.count;
  const valid = Number.isInteger(custom) && custom >= limits.min && custom <= limits.max;
  const options = sorted([...new Set([...presets, ...chosen])]);
  const toggle = (value) => setChosen((list) => (list.includes(value) ? list.filter((x) => x !== value) : [...list, value]));
  const add = () => {
    if (!chosen.includes(custom)) setChosen((list) => [...list, custom]);
    setAmount('');
  };

  return (
    <div className="meetings-reminders">
      {options.map((value) => (
        <label key={value} className="meetings-form__check">
          <input type="checkbox" checked={chosen.includes(value)} disabled={full && !chosen.includes(value)} onChange={() => toggle(value)} />
          {label(value)} before
        </label>
      ))}
      <div className="meetings-reminders__custom">
        <div className="meetings-field">
          <input type="number" min="1" step="1" value={amount} aria-label={`Custom ${name}`} placeholder="e.g. 3" onChange={(event) => setAmount(event.target.value)} />
        </div>
        {units ? (
          <div className="meetings-field">
            <Dropdown id="reminder-unit" options={units} value={unit} onChange={(value) => setUnit(Number(value))} />
          </div>
        ) : <span className="meetings__note">days</span>}
        <button type="button" className="icon-btn" title="Add reminder" aria-label={`Add ${name}`} disabled={!valid || full} onClick={add}><PlusIcon /></button>
      </div>
    </div>
  );
}

function Form({ saved, onSaved }) {
  const { showSuccess, showError } = useToast();
  const { user } = useAuth() || {};
  const [minutes, setMinutes] = useState(saved.minutes);
  const [days, setDays] = useState(saved.followUpDays);
  const [time, setTime] = useState(saved.followUpTime);
  const [busy, setBusy] = useState(false);
  const changed = !same(minutes, saved.minutes) || !same(days, saved.followUpDays) || time !== saved.followUpTime;

  const save = async () => {
    setBusy(true);
    try {
      const result = await meetingService.saveReminderPreferences({ minutes, followUpDays: days, followUpTime: time });
      showSuccess('Your reminder settings were saved.', 'Saved');
      onSaved(result);
    } catch (err) {
      showError(errorMessage(err, 'Your reminder settings could not be saved.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="meetings__head">
        <h3 className="meetings__title">Meeting reminders</h3>
        <button type="button" className="btn btn--sm meetings__primary" disabled={!changed || busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>
      </div>
      <Times chosen={minutes} setChosen={setMinutes} presets={MEETING_PRESETS} limits={saved.limits} label={reminderLabel} units={UNITS} name="meeting reminder" />
      <p className="meetings__note">Sent by email and notification. Up to {saved.limits.count}, from 5 minutes to 7 days before.</p>
      <h3 className="meetings__title meetings-reminders__next">Follow-up reminders</h3>
      <Times chosen={days} setChosen={setDays} presets={FOLLOW_UP_PRESETS} limits={saved.followUpLimits} label={daysLabel} name="follow-up reminder" />
      <div className="meetings-field meetings-reminders__time">
        <label htmlFor="follow-up-time">Send at</label>
        <TimePicker id="follow-up-time" value={time} clearable={false} onChange={setTime} />
      </div>
      <p className="meetings__note">
        Sent by email and notification, for {FOLLOW_UP_ABOUT[String(user?.role || 'student').toLowerCase()]}.
        Up to {saved.followUpLimits.count}, from 1 to {saved.followUpLimits.max} days before the due date.
      </p>
    </>
  );
}

export default function ReminderPreferencesCard() {
  const { data, setData, error, reload } = useLoad(meetingService.getReminderPreferences, 'Your reminder settings could not be loaded.');
  return (
    <section className="acct-card meetings__card" aria-label="Reminders">
      {data
        ? <Form key={`${data.minutes.join()}|${data.followUpDays.join()}|${data.followUpTime}`} saved={data} onSaved={setData} />
        : <LoadState error={error} reload={reload} label="reminders" />}
    </section>
  );
}
