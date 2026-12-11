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
  MEETING_STATUS, RESULT_LABEL, categoryLabel, formatDate, meetingTime, modeLabel, errorMessage,
} from '../../services/advisorFeedbackService';
import '../../components/common/ProfileView/AccountProfileView.css';
import '../../styles/components/advisor-feedback.css';

const fmt = (v) => (v === null || v === undefined ? '—' : Number(v).toFixed(1));

const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';

const TABS = [
  // The automatic Needs attention flag (req. 164)
  { key: 'FLAG', label: 'Needs Attention' },
  // Req. 163 workload measures per term, beside the all-advisor average
  { key: 'WORKLOAD', label: 'Workload' },
  { key: 'REPORT', label: 'Reports' },
  { key: 'MEETING', label: 'Meetings' },
  { key: 'COMMENT', label: 'Comments' },
];

// Workload cells: all values shown; red when the value reaches 1.5 times the all-advisor average,
// the same rule the server uses for the workload flags (ABOVE_AVERAGE in advisorFeedbackService)
const ABOVE_AVERAGE = 1.5;
const round1 = (v) => Math.round(v * 10) / 10;
const measureCell = (key) => (_, e) => {
  const value = e.measures?.[key];
  const average = e.allAdvisor?.[key];
  if (value === null || value === undefined) return <span className="af-muted">—</span>;
  const limit = average ? round1(ABOVE_AVERAGE * average) : null;
  return (
    <span className={limit !== null && value >= limit ? 'af-low' : undefined}
      title={`All-advisor average: ${fmt(average)}. Flagged at ${fmt(limit)}`}>{fmt(value)}</span>
  );
};
// Ratings use the same fixed limits as the flags (LOW_OVERALL below 3, LOW_<criterion> below 2.5),
// so a red value is exactly a reason the advisor was flagged
const RATING_LIMIT = { overall: 3, criterion: 2.5 };
const ratingCell = (key) => (_, e) => {
  if (!e.ratings?.enough) return <span className="af-muted" title="Fewer than 3 ratings, so not averaged">—</span>;
  const value = key === 'overall' ? e.ratings.overall : e.ratings.criteria?.[key];
  if (value === null || value === undefined) return <span className="af-muted">—</span>;
  const limit = key === 'overall' ? RATING_LIMIT.overall : RATING_LIMIT.criterion;
  return <span className={value < limit ? 'af-low' : undefined} title={`Flagged below ${fmt(limit)}`}>{fmt(value)}</span>;
};
const ratingColumns = [
  { key: 'term', width: '20%', title: 'Term', nowrap: true },
  { key: 'overall', width: '16%', title: 'Overall', nowrap: true, render: ratingCell('overall') },
  { key: 'responsiveness', width: '16%', title: 'Response', nowrap: true, render: ratingCell('responsiveness') },
  { key: 'helpfulness', width: '16%', title: 'Helpfulness', nowrap: true, render: ratingCell('helpfulness') },
  { key: 'clarity', width: '16%', title: 'Clarity', nowrap: true, render: ratingCell('clarity') },
  { key: 'attitude', width: '16%', title: 'Attitude', nowrap: true, render: ratingCell('attitude') },
];
const workloadColumns = [
  { key: 'term', width: '20%', title: 'Term', nowrap: true },
  { key: 'students', width: '14%', title: 'Students', nowrap: true, render: (_, e) => e.measures?.assignedStudents ?? '—' },
  { key: 'days', width: '22%', title: 'Days to Send', nowrap: true, render: measureCell('avgDaysToReview') },
  { key: 'changes', width: '22%', title: 'Slot Changes', nowrap: true, render: measureCell('slotChangesPerStudent') },
  { key: 'reopened', width: '22%', title: 'Reopened', nowrap: true, render: measureCell('reopenedPerStudent') },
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
const SHORT_REASON = { LOW_OVERALL: 'Overall', LOW_RESPONSIVENESS: 'Response', LOW_HELPFULNESS: 'Helpfulness', LOW_CLARITY: 'Clarity', LOW_ATTITUDE: 'Attitude', SLOW_SCHEDULES: 'Days to send', MANY_REPORTS: 'Reports', MANY_SLOT_CHANGES: 'Slot changes', MANY_REOPENED: 'Reopened' };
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
  // Only meetings with this advisor: a meeting with a student is not about the advisor's flags and has no result.
  { key: 'date', width: '20%', title: 'Date and time', nowrap: true, render: (_, m) => meetingTime(m) },
  { key: 'term', width: '14%', title: 'Term', nowrap: true, render: (v) => v || '—' },
  { key: 'mode', width: '14%', title: 'Mode', nowrap: true, render: (v) => modeLabel(v) },
  { key: 'status', width: '18%', title: 'Status', nowrap: true, render: (v) => (
    <StatusText tone={MEETING_STATUS[v]?.tone || 'muted'}>{MEETING_STATUS[v]?.label || v}</StatusText>
  ) },
  { key: 'result', width: '34%', title: 'Result per reason', nowrap: true, render: (_, e) => meetingResult(e) },
];

// Anonymous: only the term, the date and the text, never the student.
const commentColumns = [
  { key: 'term', width: '16%', title: 'Term', nowrap: true },
  { key: 'comment', width: '68%', title: 'Comment', render: (v) => <span className="af-comment-text">{v}</span> },
  { key: 'createdAt', width: '16%', title: 'Submitted', nowrap: true, render: (v) => formatDate(v) },
];

const COLUMNS = { FLAG: ratingColumns, WORKLOAD: workloadColumns, REPORT: reportColumns, MEETING: meetingColumns, COMMENT: commentColumns };
const EMPTY = {
  FLAG: 'This advisor has no ratings in any term yet.',
  WORKLOAD: 'This advisor has had no assigned students in any term yet.',
  REPORT: 'No problem reports for this advisor.',
  MEETING: 'No meetings yet. Use Schedule Meeting to ask for one.',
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
  // Workload per term, newest first: this advisor's measures and the all-advisor averages
  const [workload, setWorkload] = useState(null);
  const [ratingRows, setRatingRows] = useState(null);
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
      .then((first) => Promise.all((first.terms || []).map((t) => service.getDashboard({ advisor: advisorId, term: t.name }))))
      .then((pages) => {
        if (!live) return;
        setComments(pages.flatMap((d) => d.comments || []).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)));
        // Only terms that have started and where the advisor had students
        setWorkload(pages
          .map((d) => ({ d, row: (d.advisors || [])[0] }))
          .filter(({ d, row }) => d.term && new Date(d.term.termStart) <= new Date() && row?.measures?.assignedStudents > 0)
          .sort((a, b) => new Date(b.d.term.termStart) - new Date(a.d.term.termStart))
          .map(({ d, row }) => ({ id: d.term.id, term: d.term.name, measures: row.measures, allAdvisor: d.allAdvisor || {} })));
        // Ratings per term (Needs Attention), newest first: terms where the advisor has any rating
        setRatingRows(pages
          .map((d) => ({ d, row: (d.advisors || [])[0] }))
          .filter(({ d, row }) => d.term && row?.ratings?.count > 0)
          .sort((a, b) => new Date(b.d.term.termStart) - new Date(a.d.term.termStart))
          .map(({ d, row }) => ({ id: d.term.id, term: d.term.name, ratings: row.ratings, allAdvisor: d.allAdvisor || {} })));
      })
      .catch(() => { if (live) { setComments([]); setWorkload([]); setRatingRows([]); } });
    return () => { live = false; };
  }, [service, advisorId]);

  if (error) return <section className="acct-page"><p className="af-error" role="alert">{error}</p></section>;
  if (!data) return <section className="acct-page"><p className="af-empty">Loading…</p></section>;

  // Reports come from the server as FEEDBACK events (the stored model is still called AdvisorFeedback)
  const byType = (t) => (t === 'COMMENT' ? (comments || []) : t === 'WORKLOAD' ? (workload || []) : t === 'FLAG' ? (ratingRows || []) : data.events.filter((e) => e.type === (t === 'REPORT' ? 'FEEDBACK' : t) && !(t === 'MEETING' && e.participantRole === 'STUDENT')));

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
          emptyMessage={(tab === 'COMMENT' && comments === null) || (tab === 'WORKLOAD' && workload === null) || (tab === 'FLAG' && ratingRows === null) ? 'Loading…' : EMPTY[tab]}
        />
      </div>


      {scheduling && (
        <ScheduleMeetingDialog
          advisor={data.advisor}
          service={service}
          onClose={() => setScheduling(false)}
          onScheduled={(m) => { setScheduling(false); showSuccess(m?.openTimes ? `Meeting scheduled. ${m.personName} will pick one of your open times.` : 'Meeting scheduled. Publish open times on Office Hours so they can pick one.'); load(); }}
        />
      )}
    </section>
  );
}
