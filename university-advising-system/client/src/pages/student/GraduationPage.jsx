import React, { useCallback, useEffect, useState } from 'react';
import { graduationService } from '../../services/graduationService';
import { formatDate, pluralize } from '../../utils/graduationFormat';
import { sortByCourseCode } from '../../utils/courseOrder';
import Table from '../../components/common/Table/Table';
import StatusText from '../../components/common/StatusText/StatusText';
import '../../components/common/ProfileView/AccountProfileView.css';
import '../../components/common/SlotChangeRequests/slotChangeRequestAccount.css';
import './GraduationPage.css';

const isAborted = (controller, err) => controller.signal.aborted || err?.code === 'ERR_CANCELED';

const TABS = [['details', 'Plan details'], ['roadmap', 'Graduation roadmap'], ['exams', 'Exit exam requests']];
const EXIT_TONES = { PENDING: 'pending', APPROVED: 'active', REJECTED: 'danger' };
const EXIT_LABELS = { PENDING: 'Pending', APPROVED: 'Approved', REJECTED: 'Rejected' };

// Loads one resource with loading / error / retry handling
function useResource(load) {
  const [state, setState] = useState({ data: undefined, loading: true, error: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState((prev) => ({ ...prev, loading: true, error: null }));
    load(controller.signal)
      .then((data) => setState({ data, loading: false, error: null }))
      .catch((err) => {
        if (isAborted(controller, err)) return;
        setState({ data: undefined, loading: false, error: "Couldn't load this right now. Check your connection and try again." });
      });
    return () => controller.abort();
  }, [load, attempt]);

  return [state, () => setAttempt((n) => n + 1)];
}

function Field({ label, value, wide = false }) {
  return (
    <div className={`acct-field${wide ? ' slot-request__wide' : ''}`}>
      <dt className="acct-label">{label}</dt>
      <dd className="acct-value">{value === undefined || value === null || value === '' ? '—' : value}</dd>
    </div>
  );
}

const termCredits = (term) => term.totalCredits || (term.courses || []).reduce((sum, c) => sum + (c.creditHours || 0), 0);

// Same widths in every term table so the columns of the stacked tables line up.
const ROADMAP_COLUMNS = [
  { key: 'courseCode', title: 'Course Code', width: '18%', nowrap: true },
  { key: 'courseName', title: 'Course Name' },
  { key: 'type', title: 'Course Type', width: '18%', nowrap: true },
  { key: 'creditHours', title: 'Credit Hours', width: '16%', nowrap: true },
];

const EXAM_COLUMNS = [
  { key: 'courseCode', title: 'Course Code', width: '16%', nowrap: true },
  { key: 'courseName', title: 'Course Name', width: '24%' },
  { key: 'requested', title: 'Requested', width: '16%', nowrap: true },
  { key: 'status', title: 'Status', width: '14%', nowrap: true, render: (value) => <StatusText tone={EXIT_TONES[value] || 'muted'}>{EXIT_LABELS[value] || value}</StatusText> },
  { key: 'response', title: "Coordinator's Response" },
];

// Reqs. 114 and 115 for the advising student: the accepted graduation plan (details and roadmap) and the exit-exam requests
// made for them, in one card with tabs. Read only.
export default function GraduationPage() {
  const loadPlan = useCallback((signal) => graduationService.getMyPlan(signal), []);
  const loadExams = useCallback((signal) => graduationService.getMyExitExamRequests(signal), []);
  const [{ data: plan, loading: planLoading, error: planError }, retryPlan] = useResource(loadPlan);
  const [{ data: exams, loading: examsLoading, error: examsError }, retryExams] = useResource(loadExams);
  const [tab, setTab] = useState('details');

  const terms = plan?.plannedTerms || [];

  const examRows = (exams || []).map((req) => ({
    _id: req._id,
    courseCode: req.courseCode,
    courseName: req.course?.courseName || '—',
    requested: formatDate(req.createdAt),
    status: req.status,
    response: req.coordinatorResponse
      || (req.status === 'PENDING' ? 'Waiting for the Coordinator to respond.' : 'No note was left.'),
  }));

  const retry = () => { retryPlan(); retryExams(); };
  const failed = (tab === 'exams' ? examsError : planError);
  const busy = tab === 'exams' ? examsLoading : planLoading;

  const renderDetails = () => {
    if (!plan) {
      return (
        <p className="graduation-page__empty">
          Your graduation plan appears here once your Coordinator accepts it. Your advisor will let you know.
        </p>
      );
    }
    return (
      <dl className="acct-grid">
        <Field label="Advisor" value={plan.advisor?.user?.fullName || 'Your advisor'} />
        <Field label="Remaining credits" value={`${plan.totalRemainingCredits ?? terms.reduce((sum, t) => sum + termCredits(t), 0)} credit hours · ${pluralize(terms.length, 'term')}`} />
        <Field label="Accepted on" value={formatDate(plan.decidedAt || plan.updatedAt)} />
        {plan.coordinatorResponse && (
          <>
            <div className="slot-request__rule" role="separator" />
            <Field label="Coordinator's note" value={plan.coordinatorResponse} wide />
          </>
        )}
      </dl>
    );
  };

  const renderRoadmap = () => {
    if (!plan) {
      return <p className="graduation-page__empty">The roadmap is shown once your graduation plan is accepted.</p>;
    }
    if (!terms.length) return <p className="graduation-page__empty">The plan has no terms.</p>;
    return terms.map((term) => {
      const rows = sortByCourseCode((term.courses || []).map((c) => ({
        id: `${term.termName}-${c.courseCode}`,
        courseCode: c.courseCode,
        courseName: c.course?.courseName || '—',
        type: c.isExitExam ? 'Exit exam' : 'Core',
        creditHours: c.creditHours || 0,
      })));
      return (
        <div key={`${term.termName}-${term.termSeason}`} className="graduation-page__term">
          <div className="graduation-page__term-head">
            <h4>{term.termName}</h4>
            <span>{pluralize(rows.length, 'course')} · {pluralize(termCredits(term), 'credit hour')}</span>
          </div>
          <Table columns={ROADMAP_COLUMNS} data={rows} keyField="id" emptyMessage="No courses in this term." />
        </div>
      );
    });
  };

  // Each request sits under the term of the plan that holds its exit exam (the same term header as the roadmap); the
  // requests that are in no term of the plan are listed after them in one table with no heading.
  const renderExams = () => {
    if (!examRows.length) return <p className="graduation-page__empty">No exit-exam request has been submitted for you.</p>;
    const groups = terms
      .map((term) => ({
        key: `${term.termName}-${term.termSeason}`,
        name: term.termName,
        rows: examRows.filter((row) => (term.courses || []).some((c) => c.isExitExam && c.courseCode === row.courseCode)),
      }))
      .filter((group) => group.rows.length);
    const placed = new Set(groups.flatMap((group) => group.rows.map((row) => row._id)));
    const unplaced = examRows.filter((row) => !placed.has(row._id));
    if (unplaced.length) groups.push({ key: 'unplaced', name: '', rows: unplaced });
    return groups.map((group) => (
      <div key={group.key} className="graduation-page__term">
        {group.name && (
          <div className="graduation-page__term-head">
            <h4>{group.name}</h4>
          </div>
        )}
        <Table columns={EXAM_COLUMNS} data={group.rows} keyField="_id" />
      </div>
    ));
  };

  return (
    <section className="acct-page">
      <article className="acct-card">
        <div className="acct-tabs" role="tablist" aria-label="Graduation plan sections">
          {TABS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              id={`graduation-tab-${key}`}
              aria-selected={tab === key}
              aria-controls="graduation-tabpanel"
              tabIndex={tab === key ? 0 : -1}
              className={`acct-tab${tab === key ? ' is-active' : ''}`}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div id="graduation-tabpanel" role="tabpanel" aria-labelledby={`graduation-tab-${tab}`} className="acct-panel">
          {busy && <div className="acct-skeleton slot-request__skeleton" aria-busy="true" />}
          {!busy && failed && (
            <div className="slot-request__state" role="alert">
              <p>{failed}</p>
              <button type="button" className="slot-request__btn slot-request__btn--primary" onClick={retry}>Try Again</button>
            </div>
          )}
          {!busy && !failed && tab === 'details' && renderDetails()}
          {!busy && !failed && tab === 'roadmap' && renderRoadmap()}
          {!busy && !failed && tab === 'exams' && renderExams()}
        </div>
      </article>
    </section>
  );
}
