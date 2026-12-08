// Requirement 160: an advisor's flags, feedback, meetings and outcomes, newest first, with the result per flag reason.
// Layout: identity card (avatar, name, email, Schedule meeting), then Flags / Reports / Feedback / Meetings tabs with one table each.
import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Table from '../../components/common/Table/Table';
import { goColumn } from '../../components/coordinator/goColumn';
import StatusText from '../../components/common/StatusText/StatusText';
import ScheduleMeetingDialog from '../../components/coordinator/ScheduleMeetingDialog';
import { useToast } from '../../context/ToastContext';
import { useSessionState } from '../../hooks/useSessionState';
import advisorFeedbackService, {
  MEETING_STATUS, RESULT_LABEL, categoryLabel, formatDate, formatDateTime, modeLabel, errorMessage,
} from '../../services/advisorFeedbackService';
import '../../components/common/ProfileView/AccountProfileView.css';
import '../../styles/components/advisor-feedback.css';

const fmt = (v) => (v === null || v === undefined ? '—' : Number(v).toFixed(1));

const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';

const TABS = [
  // Named after the automatic Needs attention flag (req. 164), so it is not confused with flagging a piece of feedback (req. 160).
  { key: 'FLAG', label: 'Needs attention' },
  { key: 'REPORT', label: 'Reports' },
  { key: 'FEEDBACK', label: 'Feedback' },
  { key: 'MEETING', label: 'Meetings' },
];

// One column per rating criterion: the value that caused the flag, or a dash when that criterion was fine.
// Reasons that are not ratings (slow schedules, reports not reviewed) go in Other.
const RATING_CODES = ['LOW_OVERALL', 'LOW_RESPONSIVENESS', 'LOW_HELPFULNESS', 'LOW_CLARITY', 'LOW_ATTITUDE'];
// Limit each rating must stay at or above; a value under it is what flagged the advisor.
const LIMIT = { LOW_OVERALL: 3, LOW_RESPONSIVENESS: 2.5, LOW_HELPFULNESS: 2.5, LOW_CLARITY: 2.5, LOW_ATTITUDE: 2.5 };
const reasonValue = (code) => (v) => {
  const r = (v || []).find((x) => x.code === code);
  return r
    ? <span title={`Flagged: ${fmt(r.value)} is below the limit of ${LIMIT[code]}`}><span className="af-low">{fmt(r.value)}</span></span>
    : <span className="af-muted">—</span>;
};
// Each cell: the low value in red; the limit is in the hover text.
const flagColumns = [
  { key: 'term', width: '11%', title: 'Term', nowrap: true },
  { key: 'date', width: '11%', title: 'Date', nowrap: true, render: (v) => formatDate(v) },
  { key: 'reasons', width: '12%', title: 'Overall', render: reasonValue('LOW_OVERALL') },
  { key: 'r1', width: '12%', title: 'Response', render: (_, e) => reasonValue('LOW_RESPONSIVENESS')(e.reasons) },
  { key: 'r2', width: '12%', title: 'Helpfulness', render: (_, e) => reasonValue('LOW_HELPFULNESS')(e.reasons) },
  { key: 'r3', width: '12%', title: 'Clarity', render: (_, e) => reasonValue('LOW_CLARITY')(e.reasons) },
  { key: 'r4', width: '12%', title: 'Attitude', render: (_, e) => reasonValue('LOW_ATTITUDE')(e.reasons) },
  { key: 'r5', width: '18%', title: 'Other', render: (_, e) => {
    const other = (e.reasons || []).filter((x) => !RATING_CODES.includes(x.code));
    return other.length ? other.map((x) => `${x.label} (${fmt(x.value)})`).join(', ') : <span className="af-muted">—</span>;
  } },
];

const baseFeedback = [
  { key: 'date', width: '20%', title: 'Date', nowrap: true, render: (v) => formatDate(v) },
  { key: 'term', width: '18%', title: 'Term', nowrap: true, render: (v) => v || '—' },
  { key: 'student', width: '32%', title: 'Student', nowrap: true, render: (v) => <span title={v?.studentId}>{v?.name || '—'}</span> },
  { key: 'reviewed', width: '30%', title: 'Status', nowrap: true, render: (v, e) => (
    <>
      {v ? <StatusText tone="muted">Reviewed</StatusText> : <StatusText tone="pending">Not reviewed</StatusText>}
      {e.flagged && <StatusText tone="danger"> Flagged</StatusText>}
    </>
  ) },
];

// Reports add a Problem column; plain feedback has none. Message takes the space.
const reportColumns = [
  { ...baseFeedback[0], width: '16%' },
  { ...baseFeedback[1], width: '16%' },
  { key: 'category', width: '22%', title: 'Problem', nowrap: true, render: (v) => <span className="af-type af-type--problem">{categoryLabel(v)}</span> },
  { ...baseFeedback[2], width: '26%' },
  { ...baseFeedback[3], width: '20%' },
];
const feedbackColumns = baseFeedback;

// Short meeting table: Result is one word. A row opens the meeting details page with the outcome and every result.
const RESULT_CLASS = { IMPROVED: 'af-res af-res--up', NO_CHANGE: 'af-res', WORSE: 'af-res af-res--down' };
// Requirement 165: Improved, No change or Worse for each flag reason, one short line per reason
// (before and after values on hover and on the meeting page).
const SHORT_REASON = { LOW_OVERALL: 'Overall', LOW_RESPONSIVENESS: 'Response', LOW_HELPFULNESS: 'Helpfulness', LOW_CLARITY: 'Clarity', LOW_ATTITUDE: 'Attitude', SLOW_SCHEDULES: 'Days to send', UNREVIEWED_PROBLEMS: 'Open reports' };
const meetingResult = (e) => {
  const list = e.status === 'COMPLETED' ? (e.improvement || []) : [];
  if (!list.length) return <span className="af-muted">—</span>;
  return list.map((i) => (
    <div key={i.code} title={i.pending ? undefined : `${fmt(i.before)} to ${fmt(i.after)}`}>
      {SHORT_REASON[i.code] || i.label}: {i.pending
        ? <span className="af-muted">pending</span>
        : <span className={RESULT_CLASS[i.result]}>{RESULT_LABEL[i.result]}</span>}
    </div>
  ));
};
const meetingColumns = [
  { key: 'date', width: '18%', title: 'Date and time', nowrap: true, render: (v) => formatDateTime(v) },
  { key: 'term', width: '12%', title: 'Term', nowrap: true, render: (v) => v || '—' },
  // Every meeting is set up by the coordinator; this says who the coordinator met: this advisor, or a student who sent a report.
  { key: 'participant', width: '18%', title: 'Coordinator met with', nowrap: true, render: (v, e) => (e.participantRole === 'STUDENT' ? `${v?.name || 'A student'}` : `${e.advisorName}`) },
  { key: 'mode', width: '10%', title: 'Mode', nowrap: true, render: (v) => modeLabel(v) },
  { key: 'status', width: '16%', title: 'Status', nowrap: true, render: (v) => (
    <StatusText tone={MEETING_STATUS[v]?.tone || 'muted'}>{MEETING_STATUS[v]?.label || v}</StatusText>
  ) },
  { key: 'result', width: '26%', title: 'Result per reason', nowrap: true, render: (_, e) => meetingResult(e) },
];

const COLUMNS = { FLAG: flagColumns, REPORT: [...reportColumns, goColumn()], FEEDBACK: [...feedbackColumns, goColumn()], MEETING: [...meetingColumns, goColumn()] };
const EMPTY = {
  FLAG: 'This advisor has not needed attention in any term.',
  REPORT: 'No problem reports for this advisor.',
  FEEDBACK: 'No feedback for this advisor yet.',
  MEETING: 'No meetings yet. Use Schedule meeting to set one up.',
};

export default function AdvisorFeedbackHistoryPage({ service = advisorFeedbackService }) {
  const { advisorId } = useParams();
  const navigate = useNavigate();
  const { showSuccess } = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [scheduling, setScheduling] = useState(false);
  // ?tab= (from a count on the Advisor History list) picks the tab to open on.
  const [params] = useSearchParams();
  const tabParam = TABS.some((x) => x.key === params.get('tab')) ? params.get('tab') : undefined;
  const [tab, setTab] = useSessionState('/coordinator/advisor-history:tab', 'FEEDBACK', tabParam);
  useEffect(() => { if (tabParam) setTab(tabParam); }, [tabParam]); // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback(() => service.getAdvisorHistory(advisorId)
    .then((res) => { setData(res); setError(''); })
    .catch((err) => setError(errorMessage(err, 'Could not load the advisor history.'))), [service, advisorId]);

  useEffect(() => { load(); }, [load]);

  if (error) return <section className="acct-page"><p className="af-error" role="alert">{error}</p></section>;
  if (!data) return <section className="acct-page"><p className="af-empty">Loading…</p></section>;

  const byType = (t) => (t === 'REPORT' || t === 'FEEDBACK'
    ? data.events.filter((e) => e.type === 'FEEDBACK' && (e.kind === 'PROBLEM') === (t === 'REPORT'))
    : data.events.filter((e) => e.type === t));

  return (
    <section className="acct-page">
      <article className="acct-card">
        <div className="acct-identity acct-identity--in-card af-identity-row">
          <div className="acct-identity__avatar" aria-hidden="true">{initials(data.advisor.name)}</div>
          <div className="acct-identity__copy">
            <h3 className="acct-identity__name">{data.advisor.name}</h3>
            <p className="acct-identity__meta">{data.advisor.email}</p>
          </div>
          <button type="button" className="btn btn--primary af-identity-action" onClick={() => setScheduling(true)}>Schedule meeting</button>
        </div>
      </article>

      <div>
        {/* Same underlined tabs as the profile pages (Account details). */}
        <div className="acct-tabs af-history-tabs" role="tablist" aria-label="History section">
          {TABS.map((x) => (
            <button key={x.key} type="button" role="tab" aria-selected={tab === x.key} tabIndex={tab === x.key ? 0 : -1} className={tab === x.key ? 'acct-tab is-active' : 'acct-tab'} onClick={() => setTab(x.key)}>
              {x.label}
            </button>
          ))}
        </div>
        <Table
          columns={COLUMNS[tab] || feedbackColumns}
          data={byType(tab).map((e) => ({ ...e, advisorName: data.advisor.name }))}
          onRowClick={tab === 'FEEDBACK' || tab === 'REPORT' ? (e) => navigate(`/coordinator/advisor-feedback/${e.id}`)
            : tab === 'MEETING' ? (e) => navigate(`/coordinator/advisor-ratings/${advisorId}/meetings/${e.id}`) : undefined}
          rowTitle={tab === 'REPORT' ? () => 'Open this report' : tab === 'FEEDBACK' ? () => 'Open this feedback'
            : tab === 'MEETING' ? () => 'Open this meeting' : undefined}
          emptyMessage={EMPTY[tab]}
        />
      </div>


      {scheduling && (
        <ScheduleMeetingDialog
          advisor={data.advisor}
          service={service}
          onClose={() => setScheduling(false)}
          onScheduled={(m) => { setScheduling(false); showSuccess(m?.linkWarning || (m?.meetingLink ? 'Meeting scheduled with a Google Meet link.' : 'Meeting scheduled.')); load(); }}
        />
      )}
    </section>
  );
}
