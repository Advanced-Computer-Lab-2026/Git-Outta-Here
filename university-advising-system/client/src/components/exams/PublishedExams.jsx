import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Table from '../common/Table/Table';
import StatusText from '../common/StatusText/StatusText';
import Dropdown from '../common/Dropdown/Dropdown';
import { examScheduleService } from '../../services/examScheduleService';
import advisorService from '../../services/advisorService';
import { useToast } from '../../context/ToastContext';
import { useSessionState } from '../../hooks/useSessionState';
import {
  TYPE_LABELS, VOTING_LABELS, VOTING_TONES, formatExamDate, formatPeriod, slotTime, examsOfCourse, byCode,
} from '../../utils/examFormat';
import '../common/ProfileView/AccountProfileView.css';
import '../common/SlotChangeRequests/slotChangeRequestAccount.css';
import './exams.css';

const VERSION_TONES = { DRAFT: 'pending', FINAL: 'active' };
const VERSION_LABELS = { DRAFT: 'Draft version', FINAL: 'Final version' };

/**
 * Reqs. 162, 163, 168, 169 — the published exam schedule, for a student and for an advisor. Both see only the latest
 * published version. A student sees the exams of their own registered courses and votes while voting is on; an advisor
 * sees every course and can narrow the list to one of their advising students.
 */
export default function PublishedExams({ role }) {
  const isAdvisor = role === 'advisor';
  const { showSuccess, showError } = useToast();
  const [schedules, setSchedules] = useState(null);
  const [error, setError] = useState('');
  const [type, setType] = useSessionState(`exams:${role}:type`, 'MIDTERM');
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [advisees, setAdvisees] = useState([]);
  const [studentId, setStudentId] = useSessionState('exams:advisor:student', '');
  const [chosen, setChosen] = useState([]);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      setSchedules(await examScheduleService.list());
    } catch (err) {
      setError(err.response?.data?.message || 'The exam schedule could not be loaded. Try again in a moment.');
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!isAdvisor) return;
    advisorService.getAdvisorStudents().then((list) => setAdvisees(Array.isArray(list) ? list : [])).catch(() => setAdvisees([]));
  }, [isAdvisor]);

  const types = useMemo(() => (schedules || []).map((s) => s.type), [schedules]);
  const activeType = types.includes(type) ? type : (types[0] || '');
  const summary = (schedules || []).find((s) => s.type === activeType) || null;

  const loadDetail = useCallback(async () => {
    if (!summary) { setDetail(null); return; }
    setDetailLoading(true);
    try {
      const data = await examScheduleService.get(summary._id, isAdvisor && studentId ? { studentId } : undefined);
      setDetail(data);
      setChosen(data.myVote || []);
    } catch (err) {
      setDetail(null);
      if (isAdvisor && studentId) setStudentId('');
      showError(err.response?.data?.message || 'The exam schedule could not be loaded. Try again in a moment.', 'Could not load');
    } finally {
      setDetailLoading(false);
    }
  }, [summary?._id, summary?.voting, summary?.state, isAdvisor, studentId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadDetail(); }, [loadDetail]);

  const placements = detail?.placements || [];
  const decisions = new Map((detail?.decisions || []).map((d) => [d.courseCode, d.decision]));
  const isFinals = activeType === 'FINAL';
  const rows = useMemo(() => {
    const codes = [...new Set(placements.map((p) => p.courseCode))].sort(byCode);
    return codes.map((courseCode) => {
      const { main, makeup } = examsOfCourse(activeType, placements, courseCode);
      return {
        courseCode,
        courseName: main?.courseName || makeup?.courseName || '',
        date: main ? formatExamDate(main.date) : '—',
        sortDate: main ? `${main.date} ${main.slot}` : '',
        time: main ? slotTime(activeType, main.slot) : '—',
        makeup: makeup ? `${formatExamDate(makeup.date)}, ${slotTime(activeType, makeup.slot)}` : '—',
        changed: detail?.version?.label === 'FINAL' && decisions.get(courseCode) === 'CHANGED',
      };
    }).sort((a, b) => a.sortDate.localeCompare(b.sortDate) || byCode(a.courseCode, b.courseCode));
  }, [placements, activeType, detail]); // eslint-disable-line react-hooks/exhaustive-deps

  const columns = [
    { key: 'courseCode', title: 'Course Code', nowrap: true, width: '13%' },
    { key: 'courseName', title: 'Course Name', width: isFinals ? '25%' : '33%' },
    { key: 'date', title: isFinals ? 'Final Date' : 'Midterm Date', nowrap: true, width: '17%' },
    { key: 'time', title: isFinals ? 'Final Time' : 'Midterm Time', nowrap: true, width: '14%' },
    ...(isFinals ? [{ key: 'makeup', title: 'Second-Chance Midterm', nowrap: true, width: '21%' }] : []),
    { key: 'changed', title: 'Status', nowrap: true, render: (value) => (value ? <StatusText tone="active">Changed</StatusText> : '—') },
  ];

  const original = new Set(detail?.myVote || []);
  const dirty = chosen.length !== original.size || chosen.some((code) => !original.has(code));
  const toggle = (code) => setChosen((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]));

  const saveVote = async () => {
    setSaving(true);
    try {
      await examScheduleService.vote(summary._id, chosen);
      showSuccess(chosen.length ? 'Your vote was saved. You can change it until voting closes.' : 'Your vote was withdrawn.', 'Vote saved');
      await loadDetail();
    } catch (err) {
      showError(err.response?.data?.message || 'Your vote could not be saved. Try again in a moment.', 'Vote not saved');
    } finally {
      setSaving(false);
    }
  };

  const withdraw = async () => {
    setSaving(true);
    try {
      await examScheduleService.withdrawVote(summary._id);
      showSuccess('Your vote was withdrawn.', 'Vote withdrawn');
      await loadDetail();
    } catch (err) {
      showError(err.response?.data?.message || 'Your vote could not be withdrawn. Try again in a moment.', 'Not withdrawn');
    } finally {
      setSaving(false);
    }
  };

  if (error) {
    return (
      <div className="slot-request__state" role="alert">
        <p>{error}</p>
        <button type="button" className="slot-request__btn slot-request__btn--primary" onClick={load}>Try Again</button>
      </div>
    );
  }
  if (!schedules) return <div className="exams__empty">Loading exam schedule…</div>;
  if (!schedules.length) {
    return (
      <section className="acct-page">
        <article className="acct-card"><div className="acct-panel"><p className="exams__empty">No exam schedule has been published yet. It appears here as soon as the Coordinator publishes it.</p></div></article>
      </section>
    );
  }

  const votable = detail?.votableCourses || [];
  const nameOf = (code) => placements.find((p) => p.courseCode === code)?.courseName || '';
  const examOf = (code) => {
    const { main } = examsOfCourse(activeType, placements, code);
    return main ? `${formatExamDate(main.date)}, ${slotTime(activeType, main.slot)}` : '';
  };

  return (
    <section className="acct-page exams">
      <article className="acct-card">
        <div className="acct-tabs" role="tablist" aria-label="Exam schedules">
          {schedules.map((s) => (
            <button
              key={s.type}
              type="button"
              role="tab"
              aria-selected={activeType === s.type}
              tabIndex={activeType === s.type ? 0 : -1}
              className={`acct-tab${activeType === s.type ? ' is-active' : ''}`}
              onClick={() => setType(s.type)}
            >
              {TYPE_LABELS[s.type]}
            </button>
          ))}
        </div>

        <div className="exams__head">
          <div>
            <h3 className="exams__title">{TYPE_LABELS[activeType]} · {summary.termName}</h3>
            <p className="exams__meta">Exam period {formatPeriod(summary)}</p>
          </div>
          {detail?.version && <StatusText tone={VERSION_TONES[detail.version.label]}>{VERSION_LABELS[detail.version.label]}</StatusText>}
        </div>

        <div className="acct-panel exams__panel">
          {isAdvisor && (
            <div className="exams__filters">
              <div className="exams__student">
                <Dropdown
                  ariaLabel="Advising student"
                  placeholder="All courses"
                  noun="students"
                  clearable
                  options={advisees.map((s) => ({ value: s.studentId, label: `${s.user?.fullName || s.fullName || 'Student'} (${s.studentId})` }))}
                  value={studentId}
                  onChange={setStudentId}
                />
              </div>
            </div>
          )}
          {isAdvisor && detail?.student && <p className="exams__summary">Showing the exams of {detail.student.name} ({detail.student.studentId}).</p>}
          {detailLoading && !detail ? <p className="exams__empty">Loading…</p> : (
            <Table
              columns={columns}
              data={rows}
              keyField="courseCode"
              minWidth={isFinals ? 860 : 720}
              emptyMessage={isAdvisor ? 'There are no exams to show.' : 'None of your registered courses has an exam in this schedule.'}
            />
          )}
        </div>
      </article>

      {!isAdvisor && detail && detail.voting !== 'NOT_STARTED' && (
        <article className="acct-card">
          <div className="exams__head">
            <div>
              <h3 className="exams__title">Vote on the {TYPE_LABELS[activeType]} schedule</h3>
              <p className="exams__meta">
                {detail.voting === 'OPEN'
                  ? 'Choose the exams you want moved to another slot. You can change or withdraw your vote until voting closes.'
                  : 'Voting is closed. The Coordinator decides which exams to move and publishes the final version.'}
              </p>
            </div>
            <StatusText tone={VOTING_TONES[detail.voting]}>{VOTING_LABELS[detail.voting]}</StatusText>
          </div>
          <div className="acct-panel exams__panel">
            {detail.voting === 'OPEN' ? (
              votable.length ? (
                <>
                  <ul className="exams__vote-list">
                    {votable.map((code) => (
                      <li key={code}>
                        <label className={`exams__vote-item${chosen.includes(code) ? ' is-chosen' : ''}`}>
                          <input type="checkbox" checked={chosen.includes(code)} onChange={() => toggle(code)} disabled={saving} />
                          <span>
                            <strong>{code}{nameOf(code) ? ` · ${nameOf(code)}` : ''}</strong>
                            <small>{examOf(code)}</small>
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                  <div className="exams__vote-actions">
                    <button type="button" className="slot-request__btn slot-request__btn--outline" disabled={saving || !original.size} onClick={withdraw}>Withdraw Vote</button>
                    <button type="button" className="slot-request__btn slot-request__btn--primary" disabled={saving || !dirty} onClick={saveVote}>Save Vote</button>
                  </div>
                </>
              ) : <p className="exams__empty">None of your registered courses has an exam in this schedule, so there is nothing to vote on.</p>
            ) : (
              <p className="exams__voting-text">
                {(detail.myVote || []).length
                  ? `You asked to move the exams of ${detail.myVote.join(', ')}.`
                  : 'You did not ask for any exam to be moved.'}
              </p>
            )}
          </div>
        </article>
      )}
    </section>
  );
}
