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
import {
  TYPE_LABELS, STATE_LABELS, STATE_TONES, VOTING_LABELS, VOTING_TONES, formatPeriod, formatDateTime,
} from '../../utils/examFormat';
import '../common/SlotChangeRequests/slotChangeRequestAccount.css';
import './exams.css';

/**
 * Reqs. 156, 164 — the exam schedules of the term. The Coordinator creates them and opens one; the Administrator sees the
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
  const [form, setForm] = useState({ type: '', startDate: '', endDate: '' });
  const [busy, setBusy] = useState(false);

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

  const openCreate = async () => {
    setForm({ type: '', startDate: '', endDate: '' });
    setCreating(true);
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

  const dueText = (schedule) => {
    const parts = [];
    if (schedule.deadlines?.draft) parts.push(`Draft by ${formatDateTime(schedule.deadlines.draft).split(',').slice(0, 2).join(',')}`);
    if (schedule.deadlines?.final) parts.push(`Final by ${formatDateTime(schedule.deadlines.final).split(',').slice(0, 2).join(',')}`);
    return parts.length ? parts.join(' · ') : '—';
  };

  const columns = [
    { key: 'type', title: 'Exam', nowrap: true, width: '11%', render: (value) => TYPE_LABELS[value] },
    { key: 'termName', title: 'Term', nowrap: true, width: '13%' },
    { key: 'period', title: 'Exam Period', width: '24%', render: (_, row) => formatPeriod(row) },
    { key: 'placedCourses', title: 'Courses Placed', nowrap: true, width: '12%' },
    { key: 'state', title: 'Version', nowrap: true, width: '14%', render: (value) => <StatusText tone={STATE_TONES[value]}>{STATE_LABELS[value]}</StatusText> },
    { key: 'voting', title: 'Voting', nowrap: true, width: '14%', render: (value) => <StatusText tone={VOTING_TONES[value]}>{VOTING_LABELS[value]}</StatusText> },
    { key: 'due', title: 'Submission Dates', render: (_, row) => dueText(row) },
  ];

  return (
    <div className="exams">
      {canCreate && (
        <div className="exams__toolbar">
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
            minWidth={980}
            data={schedules.map((s) => ({ ...s, period: formatPeriod(s), due: dueText(s) }))}
            keyField="_id"
            onRowClick={(row) => navigate(`${basePath}/${row._id}`)}
            emptyMessage={canCreate ? 'No exam schedule yet. Use the create icon to make the Midterms or Finals schedule of this term.' : 'No exam schedule has been created yet.'}
          />
        )
      )}

      {creating && (
        <ConfirmDialog
          idPrefix="create-exam-schedule"
          title="Create exam schedule"
          description={`One Midterms and one Finals schedule per term${term ? ` (${term.name})` : ''}. Exam dates fall Saturday to Thursday inside the term.`}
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
          <div className="confirm-dialog__group">
            <span className="confirm-dialog__label">First exam date</span>
            <DatePicker ariaLabel="First exam date" value={form.startDate} min={minDate} max={maxDate} clearable={false} onChange={(startDate) => setForm((prev) => ({ ...prev, startDate }))} />
          </div>
          <div className="confirm-dialog__group">
            <span className="confirm-dialog__label">Last exam date</span>
            <DatePicker ariaLabel="Last exam date" value={form.endDate} min={form.startDate || minDate} max={maxDate} clearable={false} onChange={(endDate) => setForm((prev) => ({ ...prev, endDate }))} />
          </div>
        </ConfirmDialog>
      )}
    </div>
  );
}
