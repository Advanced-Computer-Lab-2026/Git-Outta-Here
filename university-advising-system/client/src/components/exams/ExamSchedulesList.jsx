import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Table from '../common/Table/Table';
import StatusText from '../common/StatusText/StatusText';
import Dropdown from '../common/Dropdown/Dropdown';
import DatePicker from '../common/DatePicker/DatePicker';
import ConfirmDialog from '../common/ConfirmDialog/ConfirmDialog';
import { CreateIcon } from '../common/Icons/Icons';
import { examScheduleService } from '../../services/examScheduleService';
import { termService } from '../../services/termService';
import { useToast } from '../../context/ToastContext';
import { useSessionState } from '../../hooks/useSessionState';
import {
  TYPE_LABELS, STATE_LABELS, STATE_TONES, VOTING_SHORT_LABELS, VOTING_TONES, formatPeriod, examDays, shortPeriodWarning,
} from '../../utils/examFormat';
import '../common/SlotChangeRequests/slotChangeRequestAccount.css';
import './exams.css';

/**
 * Reqs. 167, 177 — the exam schedules of the term. The Coordinator creates them and opens one; the Administrator sees the
 * same list and opens the same details, read only. `basePath` is where a row opens ('/coordinator/exam-schedules').
 */
export default function ExamSchedulesList({ basePath, canCreate = false }) {
  const navigate = useNavigate();
  const { showSuccess, showError } = useToast();
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [term, setTerm] = useState(null);
  const [allTerms, setAllTerms] = useState([]);
  const [form, setForm] = useState({ type: '', startDate: '', endDate: '' });
  const [minimumDays, setMinimumDays] = useState(null); // the fewest exam days of each type, for the warning
  const [busy, setBusy] = useState(false);
  const [typeFilter, setTypeFilter] = useSessionState(`${basePath}:type`, '');
  const [termFilter, setTermFilter] = useSessionState(`${basePath}:term`, '');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setSchedules(await examScheduleService.list());
    } catch (err) {
      setError(err.response?.data?.message || 'The exam schedules could not be loaded. Try again in a moment.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // The Term filter offers every academic term, newest first, so the schedules of past terms can be found.
  useEffect(() => {
    termService.getAll()
      .then((response) => setAllTerms([...(response?.data || [])].sort((a, b) => new Date(b.termStart) - new Date(a.termStart))))
      .catch(() => setAllTerms([]));
  }, []);

  const openCreate = async () => {
    setForm({ type: '', startDate: '', endDate: '' });
    setCreating(true);
    // The warning is only a help, so the dialog works without it.
    examScheduleService.minimumDays().then(setMinimumDays).catch(() => setMinimumDays(null));
    try {
      const response = await termService.getActive();
      setTerm(response?.data || null);
    } catch (err) {
      setTerm(null);
    }
  };

  const taken = useMemo(() => new Set(schedules.filter((s) => !term || s.termName === term.name).map((s) => s.type)), [schedules, term]);
  const minDate = term?.termStart ? String(term.termStart).slice(0, 10) : undefined;
  const maxDate = term?.termEnd ? String(term.termEnd).slice(0, 10) : undefined;

  const dayCount = form.startDate && form.endDate >= form.startDate ? examDays(form.startDate, form.endDate).length : 0;
  const warning = shortPeriodWarning(dayCount, minimumDays?.[form.type]);

  const create = async () => {
    setBusy(true);
    try {
      const created = await examScheduleService.create(form);
      setCreating(false);
      showSuccess(`The ${TYPE_LABELS[created.type]} exam schedule of ${created.termName} was created. Place the exams of its courses next.`, 'Exam schedule created');
      navigate(`${basePath}/${created._id}`);
    } catch (err) {
      showError(err.response?.data?.message || 'The exam schedule could not be created. Try again in a moment.', 'Could not create');
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    { key: 'type', title: 'Exam', nowrap: true, width: '16%', render: (value) => TYPE_LABELS[value] },
    { key: 'termName', title: 'Term', nowrap: true, width: '16%' },
    { key: 'period', title: 'Exam Period', width: '36%', render: (_, row) => formatPeriod(row) },
    { key: 'state', title: 'Version', nowrap: true, width: '17%', render: (value) => <StatusText tone={STATE_TONES[value]}>{STATE_LABELS[value]}</StatusText> },
    { key: 'voting', title: 'Voting', nowrap: true, width: '15%', render: (value) => <StatusText tone={VOTING_TONES[value]}>{VOTING_SHORT_LABELS[value]}</StatusText> },
  ];

  const termNames = [...new Set([...allTerms.map((t) => t.name), ...schedules.map((s) => s.termName), termFilter].filter(Boolean))];
  const shown = schedules.filter((s) => (!typeFilter || s.type === typeFilter) && (!termFilter || s.termName === termFilter));
  const chips = [
    typeFilter && { key: 'type', label: `Exam type: ${TYPE_LABELS[typeFilter]}`, clear: () => setTypeFilter('') },
    termFilter && { key: 'term', label: `Term: ${termFilter}`, clear: () => setTermFilter('') },
  ].filter(Boolean);

  return (
    <div className="exams">
      <section className="slot-requests__filters filter-bar" aria-label="Exam schedule filters">
        <div className="filter-bar__field filter-bar__field--grow">
          <label htmlFor="exam-filter-type">Exam type</label>
          <Dropdown
            id="exam-filter-type"
            ariaLabel="Exam type"
            options={[{ value: '', label: 'All exam types' }, ...Object.entries(TYPE_LABELS).map(([value, label]) => ({ value, label }))]}
            value={typeFilter}
            onChange={setTypeFilter}
          />
        </div>
        <div className="filter-bar__field filter-bar__field--grow">
          <label htmlFor="exam-filter-term">Term</label>
          <Dropdown
            id="exam-filter-term"
            ariaLabel="Term"
            noun="terms"
            options={[{ value: '', label: 'All terms' }, ...termNames.map((name) => ({ value: name, label: name }))]}
            value={termFilter}
            onChange={setTermFilter}
          />
        </div>
        {canCreate && (
          <div className="filter-bar__actions">
            <button
              type="button"
              className="icon-btn icon-btn--lg icon-btn--outlined"
              title="Create exam schedule"
              aria-label="Create an exam schedule"
              onClick={openCreate}
            >
              <CreateIcon />
            </button>
          </div>
        )}
      </section>

      {chips.length > 0 && (
        <div className="active-filters">
          {chips.map((chip) => (
            <span className="active-filters__chip" key={chip.key}>
              {chip.label}
              <button type="button" aria-label={`Remove ${chip.key} filter`} onClick={chip.clear}>×</button>
            </span>
          ))}
          <button type="button" className="active-filters__clear" onClick={() => { setTypeFilter(''); setTermFilter(''); }}>Clear All</button>
        </div>
      )}

      {error && (
        <div className="slot-request__state" role="alert">
          <p>{error}</p>
          <button type="button" className="slot-request__btn slot-request__btn--primary" onClick={load}>Try Again</button>
        </div>
      )}

      {!error && (
        loading ? <div className="exams__empty">Loading exam schedules…</div> : (
          <Table
            columns={columns}
            minWidth={720}
            data={shown.map((s) => ({ ...s, period: formatPeriod(s) }))}
            keyField="_id"
            onRowClick={(row) => navigate(`${basePath}/${row._id}`)}
            emptyMessage={chips.length ? 'No exam schedules match these filters.' : (canCreate ? 'No exam schedule yet. Use the create icon to make the Midterms or Finals schedule of this term.' : 'No exam schedule has been created yet.')}
          />
        )
      )}

      {creating && (
        <ConfirmDialog
          idPrefix="create-exam-schedule"
          title="Create exam schedule"
          tone="primary"
          confirmLabel={busy ? 'Creating…' : 'Create'}
          confirmDisabled={busy || !form.type || !form.startDate || !form.endDate}
          showClose
          busy={busy}
          onCancel={() => setCreating(false)}
          onConfirm={create}
        >
          <div className="confirm-dialog__group">
            <span className="confirm-dialog__label">Exam</span>
            <Dropdown
              ariaLabel="Exam"
              placeholder="Choose Midterms or Finals"
              options={[
                { value: 'MIDTERM', label: taken.has('MIDTERM') ? 'Midterms (already created)' : 'Midterms', disabled: taken.has('MIDTERM') },
                { value: 'FINAL', label: taken.has('FINAL') ? 'Finals (already created)' : 'Finals', disabled: taken.has('FINAL') },
              ]}
              value={form.type}
              onChange={(type) => setForm((prev) => ({ ...prev, type }))}
            />
          </div>
          <div className="exams__dates">
            <div className="confirm-dialog__group">
              <span className="confirm-dialog__label">First exam date</span>
              <DatePicker closeOnClick ariaLabel="First exam date" value={form.startDate} min={minDate} max={maxDate} clearable={false} onChange={(startDate) => setForm((prev) => ({ ...prev, startDate }))} />
            </div>
            <div className="confirm-dialog__group">
              <span className="confirm-dialog__label">Last exam date</span>
              <DatePicker closeOnClick ariaLabel="Last exam date" value={form.endDate} min={form.startDate || minDate} max={maxDate} clearable={false} onChange={(endDate) => setForm((prev) => ({ ...prev, endDate }))} />
            </div>
          </div>
          {dayCount > 0 && <p className="exams__period-note">{dayCount} exam day{dayCount === 1 ? '' : 's'}</p>}
          {warning && <p className="exams__period-note exams__period-note--warning" role="status">{warning}</p>}
        </ConfirmDialog>
      )}
    </div>
  );
}
