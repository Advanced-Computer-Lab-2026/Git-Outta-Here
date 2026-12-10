// Requirement 165: an advisor's flags, problem reports, meetings and outcomes, newest first, with the result per flag reason.
// Layout: identity card (avatar, name, email, Schedule meeting), then Needs attention / Reports / Meetings / Comments tabs with one table each.
// Comments are the advisor's anonymous rating comments from every term (req. 162), read from the dashboard per term.
import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Table from '../../components/common/Table/Table';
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
  // The automatic Needs attention flag (req. 164)
  { key: 'FLAG', label: 'Needs Attention' },
  { key: 'REPORT', label: 'Reports' },
  { key: 'MEETING', label: 'Meetings' },
  { key: 'COMMENT', label: 'Comments' },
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
  { key: 'term', width: '16%', title: 'Term', nowrap: true },
  { key: 'reasons', width: '12%', title: 'Overall', render: reasonValue('LOW_OVERALL') },
  { key: 'r1', width: '12%', title: 'Response', render: (_, e) => reasonValue('LOW_RESPONSIVENESS')(e.reasons) },
  { key: 'r2', width: '14%', title: 'Helpfulness', render: (_, e) => reasonValue('LOW_HELPFULNESS')(e.reasons) },
  { key: 'r3', width: '12%', title: 'Clarity', render: (_, e) => reasonValue('LOW_CLARITY')(e.reasons) },
  { key: 'r4', width: '12%', title: 'Attitude', render: (_, e) => reasonValue('LOW_ATTITUDE')(e.reasons) },
  { key: 'r5', width: '22%', title: 'Other', render: (_, e) => {
    const other = (e.reasons || []).filter((x) => !RATING_CODES.includes(x.code));
    return other.length ? other.map((x) => `${x.label} (${fmt(x.value)})`).join(', ') : <span className="af-muted">—</span>;
  } },
];

const reportColumns = [
  { key: 'date', width: '16%', title: 'Date', nowrap: true, render: (v) => formatDate(v) },
  { key: 'term', width: '16%', title: 'Term', nowrap: true, render: (v) => v || '—' },
  { key: 'category', width: '22%', title: 'Problem', nowrap: true, render: (v) => <span className="af-type af-type--problem">{categoryLabel(v)}</span> },
  { key: 'student', width: '26%', title: 'Student', nowrap: true, render: (v) => <span title={v?.studentId}>{v?.name || '—'}</span> },
  { key: 'reviewed', width: '20%', title: 'Status', nowrap: true, render: (v) => (v
    ? <StatusText tone="muted">Reviewed</StatusText>
    : <StatusText tone="pending">Not reviewed</StatusText>) },
];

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
  { key: 'participant', width: '22%', title: 'Coordinator met with', nowrap: true, render: (v, e) => (e.participantRole === 'STUDENT' ? `${v?.name || 'A student'}` : `${e.advisorName}`) },
  { key: 'mode', width: '10%', title: 'Mode', nowrap: true, render: (v) => modeLabel(v) },
  { key: 'status', width: '16%', title: 'Status', nowrap: true, render: (v) => (
    <StatusText tone={MEETING_STATUS[v]?.tone || 'muted'}>{MEETING_STATUS[v]?.label || v}</StatusText>
  ) },
  { key: 'result', width: '22%', title: 'Result per reason', nowrap: true, render: (_, e) => meetingResult(e) },
];

// Anonymous: only the term, the date and the text, never the student.
const commentColumns = [
  { key: 'term', width: '16%', title: 'Term', nowrap: true },
  { key: 'comment', width: '68%', title: 'Comment', render: (v) => <span className="af-comment-text">{v}</span> },
  { key: 'createdAt', width: '16%', title: 'Submitted', nowrap: true, render: (v) => formatDate(v) },
];

const COLUMNS = { FLAG: flagColumns, REPORT: reportColumns, MEETING: meetingColumns, COMMENT: commentColumns };
const EMPTY = {
  FLAG: 'This advisor has not needed attention in any term.',
  REPORT: 'No problem reports for this advisor.',
  MEETING: 'No meetings yet. Use Schedule meeting to set one up.',
  COMMENT: 'No students have left a comment for this advisor yet.',
};

export default function AdvisorFeedbackHistoryPage({ service = advisorFeedbackService }) {
  const { advisorId } = useParams();
  const navigate = useNavigate();
  const { showSuccess } = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [scheduling, setScheduling] = useState(false);
  const [comments, setComments] = useState(null);
  // ?tab= (from a count on the Advisor History list) picks the tab to open on.
  const [params] = useSearchParams();
  const tabParam = TABS.some((x) => x.key === params.get('tab')) ? params.get('tab') : undefined;
  const [tab, setTab] = useSessionState('/coordinator/advisor-history:tab', 'REPORT', tabParam);
  useEffect(() => { if (tabParam) setTab(tabParam); }, [tabParam]); // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback(() => service.getAdvisorHistory(advisorId)
    .then((res) => { setData(res); setError(''); })
    .catch((err) => setError(errorMessage(err, 'Could not load the advisor history.'))), [service, advisorId]);

  useEffect(() => { load(); }, [load]);

  // The dashboard gives one term's comments, so ask for each term; newest first.
  useEffect(() => {
    let live = true;
    service.getDashboard({ advisor: advisorId })
      .then((first) => Promise.all((first.terms || []).map((t) => service.getDashboard({ advisor: advisorId, term: t.name }).then((d) => d.comments || []))))
      .then((lists) => { if (live) setComments(lists.flat().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))); })
      .catch(() => { if (live) setComments([]); });
    return () => { live = false; };
  }, [service, advisorId]);

  if (error) return <section className="acct-page"><p className="af-error" role="alert">{error}</p></section>;
  if (!data) return <section className="acct-page"><p className="af-empty">Loading…</p></section>;

  // Reports come from the server as FEEDBACK events (the stored model is still called AdvisorFeedback)
  const byType = (t) => (t === 'COMMENT' ? (comments || []) : data.events.filter((e) => e.type === (t === 'REPORT' ? 'FEEDBACK' : t)));

  return (
    <section className="acct-page">
      <article className="acct-card">
        <div className="acct-identity acct-identity--in-card af-identity-row">
          <div className="acct-identity__avatar" aria-hidden="true">{initials(data.advisor.name)}</div>
          <div className="acct-identity__copy">
            <h3 className="acct-identity__name">{data.advisor.name}</h3>
            <p className="acct-identity__meta">{data.advisor.email}</p>
          </div>
          <button type="button" className="btn af-btn--olive af-identity-action" onClick={() => setScheduling(true)}>Schedule Meeting</button>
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
          className="af-table"
          columns={COLUMNS[tab] || COLUMNS.REPORT}
          data={byType(tab).map((e) => ({ ...e, advisorName: data.advisor.name }))}
          onRowClick={tab === 'REPORT' ? (e) => navigate(`/coordinator/advisor-reports/${e.id}`)
            : tab === 'MEETING' ? (e) => navigate(`/coordinator/advisor-ratings/${advisorId}/meetings/${e.id}`) : undefined}
          rowTitle={tab === 'REPORT' ? () => 'Open this report'
            : tab === 'MEETING' ? () => 'Open this meeting' : undefined}
          emptyMessage={tab === 'COMMENT' && comments === null ? 'Loading…' : EMPTY[tab]}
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
