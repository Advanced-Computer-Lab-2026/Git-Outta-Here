// Requirements: 129 — the second card of the term form, shown for a Summer term

import React from 'react';
import DatePicker from '../common/DatePicker/DatePicker';
import TimePicker from '../common/TimePicker/TimePicker';
import { emptySummerSettings } from './summerSettings';

const NUMBERS = [
  ['maxSummerCreditHours', 'Maximum Credit Hours', 'e.g. 9'],
  ['minVotes', 'Minimum Votes per Course', 'e.g. 10'],
  ['seatHoldMinutes', 'Seat Hold Time (minutes)', 'e.g. 15'],
];

const MOMENTS = [
  ['votingStart', 'Voting Start', '09:00'],
  ['votingEnd', 'Voting Deadline', '23:59'],
  ['registrationDeadline', 'Registration Deadline', '23:59'],
];

function DateTimeField({ id, label, value, defaultTime, disabled, onChange }) {
  const [date = '', time = ''] = String(value || '').split('T');
  const combine = (nextDate, nextTime) => onChange(nextDate ? `${nextDate}T${nextTime || defaultTime}` : '');
  return (
    <div className="term-form__field">
      <label className="term-form__label" htmlFor={`${id}-date`}>{label}</label>
      <div className="term-form__moment">
        <DatePicker id={`${id}-date`} ariaLabel={`${label} date`} value={date} disabled={disabled} onChange={(next) => combine(next, time)} />
        <TimePicker ariaLabel={`${label} time`} value={time} clearable={false} disabled={disabled || !date} onChange={(next) => combine(date, next)} />
      </div>
    </div>
  );
}

export default function SummerSettingsCard({ form, onChangeField, errors = [], disabled = false }) {
  const settings = form.summer || emptySummerSettings;
  const setSetting = (key, value) => onChangeField('summer', { ...settings, [key]: value });

  return (
    <section className="term-form__card term-form__summer" aria-labelledby="term-form-summer-title" style={{ border: '0px solid var(--color-border)', marginLeft: '-1rem'}}>
      <h3 id="term-form-summer-title" className="term-form__group-title">Summer Voting and Registration</h3>
      <div className="term-form__summer-grid">
        {NUMBERS.map(([key, label, placeholder]) => (
          <div key={key} className="term-form__field">
            <label className="term-form__label" htmlFor={`term-${key}`}>{label}</label>
            <input
              id={`term-${key}`}
              type="number"
              min="1"
              step="1"
              className="term-form__input"
              placeholder={placeholder}
              disabled={disabled}
              value={(key === 'maxSummerCreditHours' ? form.maxSummerCreditHours : settings[key]) ?? ''}
              onChange={(e) => (key === 'maxSummerCreditHours'
                ? onChangeField(key, e.target.value)
                : setSetting(key, e.target.value))}
            />
          </div>
        ))}
        {MOMENTS.map(([key, label, defaultTime]) => (
          <DateTimeField
            key={key}
            id={`term-${key}`}
            label={label}
            defaultTime={defaultTime}
            value={settings[key]}
            disabled={disabled}
            onChange={(value) => setSetting(key, value)}
          />
        ))}
      </div>
      {errors.length > 0 && (
        <ul className="term-form__errors" role="alert">
          {errors.map((message) => <li key={message}>{message}</li>)}
        </ul>
      )}
      <p className="term-form__hint">
        The courses on the voting list are the offerings you add for this term in Course Offerings, before voting starts.
      </p>
    </section>
  );
}
